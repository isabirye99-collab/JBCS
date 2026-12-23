"use client";

import FinanceSidebar from "@/components/finance/FinanceSidebar";
import "../finance.css";
import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Search, BookOpen, AlertTriangle, Download } from "lucide-react";

type Account = { id: string; account_code: string; account_name: string; account_type: string; currency: string; is_active: boolean };
type Source = { source_table: string; source_id: string; amount: number; currency: string; date: string; reference: string; details: Record<string, unknown> };
type Mapping = { debit: string; credit: string };

type ReconInvoice = {
  id: string;
  invoice_number?: string | null;
  currency?: string | null;
  amount_paid?: number | string | null;
  total?: number | string | null;
  issue_date?: string | null;
  due_date?: string | null;
  status?: string | null;
  business_contacts?: { name?: string | null } | Array<{ name?: string | null }> | null;
};
type ReconPayment = {
  id?: string;
  invoice_id?: string | null;
  currency?: string | null;
  amount?: number | string | null;
  payment_date?: string | null;
  receipt_number?: string | null;
  payment_reference?: string | null;
};
type CurrencyReconciliation = {
  currency: string;
  invoicePaid: number;
  recordedPayments: number;
  difference: number;
};
type ReconciliationException = {
  key: string;
  issue: string;
  invoiceNumber: string;
  customer: string;
  status: string;
  currency: string;
  invoicePaid: number | null;
  paymentCount: number;
  linkedPaymentTotal: number | null;
  linkedPaymentSummary: string;
  difference: number | null;
  dueDate: string;
  references: string;
};
type ReconciliationSummary = {
  invoiceCount: number;
  paymentCount: number;
  mismatchCount: number;
  paidWithoutPayments: number;
  currencyMismatchCount: number;
  unlinkedPaymentCount: number;
  currencies: CurrencyReconciliation[];
  exceptions: ReconciliationException[];
};

const labels: Record<string,string> = {
  expenses: "Expense", supplier_payments: "Supplier payment", business_loans: "Loan received",
  business_loan_installments: "Loan installment", owner_income_entries: "Owner income",
  owner_commission_payments: "Commission payment", sales_receipts: "Sales receipt",
  business_obligations: "Money owed / obligation", business_obligation_payments: "Obligation payment",
};
const money = (value: number, currency: string) => new Intl.NumberFormat("en-UG", { style: "currency", currency, maximumFractionDigits: 2 }).format(value || 0);

function reconciliationAmount(value: unknown): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "string") {
    const parsed = Number(value.replace(/,/g, "").trim());
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function isPaidStatus(value?: string | null): boolean {
  return ["paid", "completed", "complete"].includes((value || "").trim().toLowerCase().replace(/[_-]+/g, " "));
}

function suggestedMapping(source: Source, accounts: Account[]): Mapping {
  const details = source.details || {};
  const method = String(details.payment_method || "").toLowerCase().replace(/[ _-]+/g, "");
  const cashCode = method.includes("mobile") || method.includes("momo") ? "1020"
    : method.includes("bank") || method.includes("transfer") || method.includes("cheque") ? "1010"
    : method.includes("cash") ? "1000" : "";
  const available = (code: string) => accounts.some(a => a.account_code === code && a.currency.trim().toUpperCase() === source.currency.trim().toUpperCase());
  const debit = (code: string) => available(code) ? code : "";
  const credit = (code: string) => available(code) ? code : "";
  if (source.source_table === "business_loan_installments") {
    // Principal reduces Loans Payable; the database RPC records interest/fees to Operating Expenses.
    return { debit: debit("2100"), credit: "" };
  }
  if (source.source_table === "supplier_payments" && details.expense_id) {
    return { debit: debit("2000"), credit: cashCode ? credit(cashCode) : "" };
  }
  if (source.source_table === "sales_receipts") {
    return { debit: cashCode ? debit(cashCode) : "", credit: credit("4100") };
  }
  // Deliberately leave personal/business expenses, owner income, loan repayments,
  // and obligations for review: their correct classification depends on context.
  return { debit: "", credit: "" };
}

export default function AccountingReviewPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [sources, setSources] = useState<Source[]>([]);
  const [mappings, setMappings] = useState<Record<string, Mapping>>({});
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reconciliationInvoices, setReconciliationInvoices] = useState<ReconInvoice[] | null>(null);
  const [reconciliationPayments, setReconciliationPayments] = useState<ReconPayment[] | null>(null);
  const [reconciliationLoading, setReconciliationLoading] = useState(true);
  const [reconciliationError, setReconciliationError] = useState("");
  const [reconciliationSearch, setReconciliationSearch] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/saas/accounting/source-review", { cache: "no-store" });
      const raw = await response.text();
      let data: { error?: string; accounts?: Account[]; sources?: Source[] } = {};
      try { data = raw ? JSON.parse(raw) as typeof data : {}; } catch { /* report the HTTP failure below */ }
      if (!response.ok) throw new Error(data.error || `Could not load accounting source records (HTTP ${response.status}).`);
      if (!raw) throw new Error("The accounting review API returned an empty response. Please refresh and try again.");
      setAccounts(data.accounts || []);
      setSources(data.sources || []);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load accounting source records."); }
    finally { setLoading(false); }
  }, []);
  const loadReconciliation = useCallback(async () => {
    setReconciliationLoading(true);
    setReconciliationError("");
    try {
      const [invoiceResponse, paymentResponse] = await Promise.all([
        fetch("/api/saas/invoices", { cache: "no-store", credentials: "same-origin" }),
        fetch("/api/saas/payments", { cache: "no-store", credentials: "same-origin" }),
      ]);
      if (!invoiceResponse.ok || !paymentResponse.ok) {
        throw new Error("The invoice or payment register could not be loaded for reconciliation.");
      }

      const [invoiceData, paymentData] = await Promise.all([
        invoiceResponse.json() as Promise<{ invoices?: ReconInvoice[] }>,
        paymentResponse.json() as Promise<{ payments?: ReconPayment[] }>,
      ]);
      if (!Array.isArray(invoiceData.invoices) || !Array.isArray(paymentData.payments)) {
        throw new Error("The invoice or payment register returned an unexpected response.");
      }

      setReconciliationInvoices(invoiceData.invoices);
      setReconciliationPayments(paymentData.payments);
    } catch (e) {
      setReconciliationInvoices(null);
      setReconciliationPayments(null);
      setReconciliationError(e instanceof Error ? e.message : "The read-only reconciliation check could not be completed.");
    } finally {
      setReconciliationLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    void loadReconciliation();
  }, [load, loadReconciliation]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sources.filter(s => (filter === "all" || s.source_table === filter) &&
      (!q || [labels[s.source_table],s.reference,s.date,s.currency,JSON.stringify(s.details)].join(" ").toLowerCase().includes(q)));
  }, [sources, search, filter]);

  const reconciliation = useMemo<ReconciliationSummary | null>(() => {
    if (!reconciliationInvoices || !reconciliationPayments) return null;

    const invoiceById = new Map(reconciliationInvoices.map((invoice) => [invoice.id, invoice]));
    const paymentsByInvoice = new Map<string, ReconPayment[]>();
    let unlinkedPaymentCount = 0;
    const exceptions: ReconciliationException[] = [];

    for (const payment of reconciliationPayments) {
      const invoiceId = payment.invoice_id?.trim();
      if (!invoiceId || !invoiceById.has(invoiceId)) {
        unlinkedPaymentCount += 1;
        const currency = (payment.currency || "UGX").trim().toUpperCase();
        const amount = reconciliationAmount(payment.amount);
        const reference = [payment.receipt_number, payment.payment_reference].filter(Boolean).join(" / ") || payment.id || "No reference";
        exceptions.push({
          key: `unlinked-payment:${payment.id || reference}`,
          issue: "Payment has no matching invoice",
          invoiceNumber: "—",
          customer: "—",
          status: "Unlinked payment",
          currency,
          invoicePaid: null,
          paymentCount: 1,
          linkedPaymentTotal: amount,
          linkedPaymentSummary: money(amount, currency),
          difference: null,
          dueDate: "—",
          references: reference,
        });
        continue;
      }
      const linked = paymentsByInvoice.get(invoiceId) || [];
      linked.push(payment);
      paymentsByInvoice.set(invoiceId, linked);
    }

    const currencyTotals = new Map<string, { currency: string; invoicePaid: number; recordedPayments: number }>();
    const ensureCurrency = (currency: string) => {
      const normalized = currency.trim().toUpperCase() || "UGX";
      const current = currencyTotals.get(normalized) || { currency: normalized, invoicePaid: 0, recordedPayments: 0 };
      currencyTotals.set(normalized, current);
      return current;
    };

    let mismatchCount = 0;
    let paidWithoutPayments = 0;
    let currencyMismatchCount = 0;

    for (const invoice of reconciliationInvoices) {
      const currency = (invoice.currency || "UGX").trim().toUpperCase();
      const linked = paymentsByInvoice.get(invoice.id) || [];
      const isPaid = isPaidStatus(invoice.status);
      if (isPaid && linked.length === 0) paidWithoutPayments += 1;

      const currencyTotalsForInvoice = new Map<string, number>();
      for (const payment of linked) {
        const paymentCurrency = (payment.currency || currency).trim().toUpperCase();
        currencyTotalsForInvoice.set(
          paymentCurrency,
          (currencyTotalsForInvoice.get(paymentCurrency) || 0) + reconciliationAmount(payment.amount),
        );
      }
      const currencyMismatch = Array.from(currencyTotalsForInvoice.keys()).some((value) => value !== currency);
      const sameCurrencyPayments = currencyTotalsForInvoice.get(currency) || 0;
      const invoicePaid = reconciliationAmount(invoice.amount_paid);
      const difference = invoicePaid - sameCurrencyPayments;
      const customerRelation = invoice.business_contacts;
      const customer = Array.isArray(customerRelation)
        ? (customerRelation[0]?.name || "—")
        : (customerRelation?.name || "—");
      const references = linked.map((payment) =>
        [payment.receipt_number, payment.payment_reference].filter(Boolean).join(" / ") || payment.id || "",
      ).filter(Boolean);
      const linkedPaymentSummary = Array.from(currencyTotalsForInvoice.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([paymentCurrency, value]) => money(value, paymentCurrency))
        .join(" + ") || money(0, currency);

      if (currencyMismatch) {
        currencyMismatchCount += 1;
      } else {
        const totals = ensureCurrency(currency);
        totals.invoicePaid += invoicePaid;
        totals.recordedPayments += sameCurrencyPayments;
      }
      if (!currencyMismatch && Math.abs(difference) > 0.01) mismatchCount += 1;

      const hasAmountMismatch = !currencyMismatch && Math.abs(difference) > 0.01;
      const hasNoPaymentRows = linked.length === 0 && isPaid;
      if (currencyMismatch || hasAmountMismatch || hasNoPaymentRows) {
        exceptions.push({
          key: `invoice:${invoice.id}`,
          issue: currencyMismatch
            ? "Payment currency differs from invoice"
            : hasNoPaymentRows
              ? "Invoice marked paid but has no linked payments"
              : "Paid amount differs from linked payments",
          invoiceNumber: invoice.invoice_number || invoice.id,
          customer,
          status: invoice.status || "Unknown",
          currency,
          invoicePaid,
          paymentCount: linked.length,
          linkedPaymentTotal: currencyMismatch ? null : sameCurrencyPayments,
          linkedPaymentSummary,
          difference: currencyMismatch ? null : difference,
          dueDate: invoice.due_date || "—",
          references: references.join(", ") || "No linked payment reference",
        });
      }
    }

    const currencies = Array.from(currencyTotals.values())
      .map((item) => ({ ...item, difference: item.invoicePaid - item.recordedPayments }))
      .sort((a, b) => a.currency.localeCompare(b.currency));

    exceptions.sort((a, b) => {
      const issueRank = (issue: string) => issue === "Payment currency differs from invoice" ? 0
        : issue === "Invoice marked paid but has no linked payments" ? 1
        : issue === "Payment has no matching invoice" ? 2 : 3;
      return issueRank(a.issue) - issueRank(b.issue)
        || Math.abs(b.difference ?? b.linkedPaymentTotal ?? 0) - Math.abs(a.difference ?? a.linkedPaymentTotal ?? 0)
        || a.invoiceNumber.localeCompare(b.invoiceNumber);
    });

    return {
      invoiceCount: reconciliationInvoices.length,
      paymentCount: reconciliationPayments.length,
      mismatchCount,
      paidWithoutPayments,
      currencyMismatchCount,
      unlinkedPaymentCount,
      currencies,
      exceptions,
    };
  }, [reconciliationInvoices, reconciliationPayments]);

  const filteredReconciliationExceptions = useMemo(() => {
    const query = reconciliationSearch.trim().toLowerCase();
    if (!reconciliation) return [];
    if (!query) return reconciliation.exceptions;
    return reconciliation.exceptions.filter((row) =>
      [
        row.issue, row.invoiceNumber, row.customer, row.status, row.currency,
        row.dueDate, row.references, row.linkedPaymentSummary,
      ].join(" ").toLowerCase().includes(query),
    );
  }, [reconciliation, reconciliationSearch]);

  function exportReconciliationCsv() {
    if (!reconciliation || reconciliation.exceptions.length === 0) return;
    const columns = [
      ["Issue", "issue"],
      ["Invoice number", "invoiceNumber"],
      ["Customer", "customer"],
      ["Invoice status", "status"],
      ["Invoice currency", "currency"],
      ["Invoice amount paid", "invoicePaid"],
      ["Payment row count", "paymentCount"],
      ["Linked payment total (same currency)", "linkedPaymentTotal"],
      ["Linked payment amounts by currency", "linkedPaymentSummary"],
      ["Difference (invoice paid less linked payments)", "difference"],
      ["Invoice due date", "dueDate"],
      ["Receipt / payment reference", "references"],
    ] as const;
    const escapeCsv = (value: unknown) => {
      const text = value === null || value === undefined ? "" : String(value);
      return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const rows = [
      columns.map(([label]) => label),
      ...reconciliation.exceptions.map((exception) =>
        columns.map(([, key]) => exception[key]),
      ),
    ];
    const csv = "\uFEFF" + rows.map((row) => row.map(escapeCsv).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `jbcs-invoice-payment-reconciliation-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  function setMapping(id: string, key: "debit" | "credit", value: string, source: Source) {
    const suggested = suggestedMapping(source, accounts.filter(a => a.currency.trim().toUpperCase() === source.currency.trim().toUpperCase()));
    setMappings(current => {
      const existing = current[id] || suggested;
      return { ...current, [id]: { ...existing, [key]: value } };
    });
  }

  async function post(source: Source) {
    const mappingKey = `${source.source_table}:${source.source_id}`;
    const mapping = mappings[mappingKey] || suggestedMapping(source, accounts.filter(a => a.currency.trim().toUpperCase() === source.currency.trim().toUpperCase()));
    if (!mapping?.debit || !mapping?.credit) { setError("Choose both debit and credit accounts before posting."); return; }
    if (mapping.debit === mapping.credit) { setError("Debit and credit accounts must be different."); return; }
    if (!window.confirm(`Post ${labels[source.source_table] || source.source_table} ${source.reference || ""} for ${money(source.amount, source.currency)} to the general ledger? Review the classification first. This will not change the source record.`)) return;
    setBusyId(mappingKey); setError(""); setNotice("");
    try {
      const response = await fetch("/api/saas/accounting/post-source", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source_type: source.source_table, source_id: source.source_id, debit_account_code: mapping.debit, credit_account_code: mapping.credit }),
      });
      const raw = await response.text();
      let data: { error?: string; result?: { already_posted?: boolean } } = {};
      try { data = raw ? JSON.parse(raw) as typeof data : {}; } catch { /* report the HTTP failure below */ }
      if (!response.ok) throw new Error(data.error || `The source transaction could not be posted (HTTP ${response.status}).`);
      if (!raw) throw new Error("The posting API returned an empty response. Refresh the list before trying again.");
      setSources(current => current.filter(s => !(s.source_table === source.source_table && s.source_id === source.source_id)));
      setNotice(data.result?.already_posted ? "This source was already posted; the review list has been refreshed." : `${labels[source.source_table] || "Transaction"} posted successfully.`);
    } catch (e) { setError(e instanceof Error ? e.message : "The source transaction could not be posted."); }
    finally { setBusyId(""); }
  }

  const typeOptions = Array.from(new Set(sources.map(s => s.source_table))).sort();
  return <div className="min-h-screen bg-slate-50 text-slate-900">
    <FinanceSidebar activeHref="/workspace/finance/accounting-review" />
    <main className="min-w-0 md:pl-[264px] jbcs-finance-consistent-main">
      <div className="mx-auto max-w-[1600px] px-3 py-4 sm:px-5 lg:px-7">
        <div className="jbcs-page-header-banner mb-4 flex flex-wrap items-start justify-between gap-3">
          <div><p className="text-xs font-bold uppercase tracking-[.16em] text-[#F3192D]">Accounting</p><h1 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">Accounting source review</h1><p className="mt-1 max-w-3xl text-sm text-slate-600">Debit and credit are suggested automatically for records with a clear mapping. Ambiguous transactions are left for review; nothing is posted without your confirmation.</p></div>
          <button type="button" onClick={() => { void load(); void loadReconciliation(); }} disabled={loading || reconciliationLoading} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold hover:border-rose-200 disabled:opacity-50"><RefreshCw size={15} className={loading || reconciliationLoading ? "animate-spin" : ""}/> Refresh</button>
        </div>
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-900"><AlertTriangle size={16} className="mt-0.5 shrink-0"/><p><strong>Review before posting.</strong> Safe suggestions are prefilled for supplier payments linked to expenses and sales receipts when the payment method identifies the cash account. For loan installments, confirm Loans Payable (2100) as debit and the actual cash/bank/mobile-money account as credit; interest and fees are posted to Operating Expenses (5000) only when the source components reconcile. Personal/business expenses, owner income and obligations stay unclassified until reviewed. Supplier payments must not duplicate expenses. Nothing is posted automatically.</p></div>
        <section aria-labelledby="invoice-payment-reconciliation" className="mb-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="invoice-payment-reconciliation" className="text-base font-bold text-slate-900">Invoice-to-payment reconciliation</h2>
              <p className="mt-1 max-w-3xl text-xs leading-5 text-slate-500">Read-only check of each invoice's recorded amount paid against its linked payment records, grouped by currency. This does not update transactions or replace the general ledger.</p>
            </div>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-600">Read only</span>
          </div>
          {reconciliationLoading ? (
            <p className="mt-4 text-sm text-slate-500">Checking invoice and payment registers…</p>
          ) : reconciliationError ? (
            <div role="status" className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">{reconciliationError} The source-review list remains available; try Refresh to repeat this check.</div>
          ) : reconciliation ? (
            <>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                  <p className="text-[11px] font-medium text-slate-500">Invoices checked</p>
                  <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{reconciliation.invoiceCount.toLocaleString("en-UG")}</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                  <p className="text-[11px] font-medium text-slate-500">Payment records checked</p>
                  <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{reconciliation.paymentCount.toLocaleString("en-UG")}</p>
                </div>
                <div className={`rounded-lg border p-3 ${reconciliation.paidWithoutPayments > 0 ? "border-amber-200 bg-amber-50" : "border-slate-200 bg-slate-50/70"}`}>
                  <p className="text-[11px] font-medium text-slate-600">Paid invoices without payment rows</p>
                  <p className={`mt-1 text-xl font-bold tabular-nums ${reconciliation.paidWithoutPayments > 0 ? "text-amber-900" : "text-slate-900"}`}>{reconciliation.paidWithoutPayments.toLocaleString("en-UG")}</p>
                </div>
                <div className={`rounded-lg border p-3 ${reconciliation.mismatchCount > 0 || reconciliation.currencyMismatchCount > 0 || reconciliation.unlinkedPaymentCount > 0 ? "border-amber-200 bg-amber-50" : "border-slate-200 bg-slate-50/70"}`}>
                  <p className="text-[11px] font-medium text-slate-600">Invoice/payment mismatches</p>
                  <p className={`mt-1 text-xl font-bold tabular-nums ${reconciliation.mismatchCount > 0 || reconciliation.currencyMismatchCount > 0 || reconciliation.unlinkedPaymentCount > 0 ? "text-amber-900" : "text-slate-900"}`}>{reconciliation.mismatchCount.toLocaleString("en-UG")}</p>
                </div>
              </div>
              {reconciliation.currencies.length > 0 && (
                <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full min-w-[620px] border-collapse text-left text-xs">
                    <thead className="bg-slate-100 text-[10px] uppercase tracking-wide text-slate-500"><tr><th className="px-3 py-2.5">Currency</th><th className="px-3 py-2.5 text-right">Invoice amount paid</th><th className="px-3 py-2.5 text-right">Linked payment records</th><th className="px-3 py-2.5 text-right">Difference</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">
                      {reconciliation.currencies.map((item) => <tr key={item.currency}>
                        <td className="px-3 py-2.5 font-semibold text-slate-700">{item.currency}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{money(item.invoicePaid, item.currency)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{money(item.recordedPayments, item.currency)}</td>
                        <td className={`px-3 py-2.5 text-right font-semibold tabular-nums ${Math.abs(item.difference) > 0.01 ? "text-amber-800" : "text-emerald-700"}`}>{money(item.difference, item.currency)}</td>
                      </tr>)}
                    </tbody>
                  </table>
                </div>
              )}
              {reconciliation.exceptions.length > 0 && (
                <div className="mt-4 overflow-hidden rounded-lg border border-slate-200">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white p-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Invoice and payment exceptions</h3>
                      <p className="mt-0.5 text-xs text-slate-500">Search and review the individual records before making any changes.</p>
                    </div>
                    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                      <input
                        value={reconciliationSearch}
                        onChange={(event) => setReconciliationSearch(event.target.value)}
                        placeholder="Search invoice, customer or reference"
                        aria-label="Search reconciliation exceptions"
                        className="w-full min-w-[220px] flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-[#F3192D] sm:w-[280px]"
                      />
                      <button
                        type="button"
                        onClick={exportReconciliationCsv}
                        disabled={!reconciliation || reconciliation.exceptions.length === 0}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-rose-200 disabled:cursor-not-allowed disabled:opacity-50"
                        aria-label="Export reconciliation exceptions as CSV"
                      >
                        <Download size={14} /> Export CSV
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                    <span>{filteredReconciliationExceptions.length.toLocaleString("en-UG")} of {reconciliation.exceptions.length.toLocaleString("en-UG")} exceptions</span>
                    <span>Read only · no records changed</span>
                  </div>
                  <div className="max-h-[560px] overflow-auto">
                    <table className="w-full min-w-[1280px] border-collapse text-left text-[11px]">
                      <thead className="sticky top-0 z-10 bg-slate-100 text-[10px] uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-3 py-2.5">Issue</th>
                          <th className="px-3 py-2.5">Invoice</th>
                          <th className="px-3 py-2.5">Customer</th>
                          <th className="px-3 py-2.5">Status</th>
                          <th className="px-3 py-2.5">Currency</th>
                          <th className="px-3 py-2.5 text-right">Invoice paid</th>
                          <th className="px-3 py-2.5 text-right">Payment rows</th>
                          <th className="px-3 py-2.5 text-right">Linked payment total</th>
                          <th className="px-3 py-2.5 text-right">Difference</th>
                          <th className="px-3 py-2.5">Due date</th>
                          <th className="px-3 py-2.5">Receipt / reference</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredReconciliationExceptions.length === 0 ? (
                          <tr><td colSpan={11} className="px-4 py-8 text-center text-slate-500">No exceptions match your search.</td></tr>
                        ) : filteredReconciliationExceptions.map((row) => (
                          <tr key={row.key} className="align-top hover:bg-slate-50/80">
                            <td className="max-w-[220px] px-3 py-2.5 font-semibold text-amber-800">{row.issue}</td>
                            <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-slate-800">{row.invoiceNumber}</td>
                            <td className="max-w-[200px] px-3 py-2.5 text-slate-700">{row.customer}</td>
                            <td className="px-3 py-2.5 text-slate-600">{row.status}</td>
                            <td className="px-3 py-2.5 text-slate-600">{row.currency}</td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">{row.invoicePaid === null ? "—" : money(row.invoicePaid, row.currency)}</td>
                            <td className="px-3 py-2.5 text-right tabular-nums">{row.paymentCount.toLocaleString("en-UG")}</td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">{row.linkedPaymentTotal === null ? row.linkedPaymentSummary : money(row.linkedPaymentTotal, row.currency)}</td>
                            <td className={`whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums ${row.difference === null ? "text-slate-500" : Math.abs(row.difference) > 0.01 ? "text-amber-800" : "text-slate-600"}`}>{row.difference === null ? "—" : money(row.difference, row.currency)}</td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-slate-600">{row.dueDate}</td>
                            <td className="max-w-[300px] break-words px-3 py-2.5 text-slate-600">{row.references}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              {(reconciliation.mismatchCount > 0 || reconciliation.paidWithoutPayments > 0 || reconciliation.currencyMismatchCount > 0 || reconciliation.unlinkedPaymentCount > 0) ? (
                <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
                  <strong>Needs investigation before correcting records.</strong> {reconciliation.mismatchCount.toLocaleString("en-UG")} invoice amount(s) do not match their same-currency linked payment rows; {reconciliation.paidWithoutPayments.toLocaleString("en-UG")} invoice(s) marked paid have no linked payment rows; {reconciliation.currencyMismatchCount.toLocaleString("en-UG")} invoice(s) have cross-currency payment rows; {reconciliation.unlinkedPaymentCount.toLocaleString("en-UG")} payment row(s) have no matching invoice. Verify source receipts and bank or mobile-money evidence before making corrections.
                </p>
              ) : (
                <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs leading-5 text-emerald-900">All checked invoice amounts paid match the linked same-currency payment records. This does not by itself verify ledger posting or bank settlement.</p>
              )}
            </>
          ) : null}
        </section>
        {error && <div role="alert" className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</div>}
        {notice && <div role="status" className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</div>}
        <div className="mb-3 grid gap-2 sm:grid-cols-[minmax(200px,1fr)_220px]">
          <label className="relative block"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search references, descriptions or categories" className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#F3192D]"/></label>
          <select value={filter} onChange={e=>setFilter(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#F3192D]"><option value="all">All source types</option>{typeOptions.map(t=><option key={t} value={t}>{labels[t] || t}</option>)}</select>
        </div>
        <div className="mb-2 flex items-center justify-between text-xs text-slate-500"><span>{loading ? "Loading records…" : `${filtered.length} records awaiting review`}</span><span>Suggested accounts are prefilled where safe; posting still requires your confirmation</span></div>
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[1080px] border-collapse text-left text-xs">
            <thead className="bg-slate-100 text-[10px] uppercase tracking-wide text-slate-500"><tr><th className="px-3 py-3">Source / reference</th><th className="px-3 py-3">Date</th><th className="px-3 py-3 text-right">Amount</th><th className="px-3 py-3">Debit account</th><th className="px-3 py-3">Credit account</th><th className="px-3 py-3 text-right">Action</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {!loading && filtered.length===0 && <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-500"><BookOpen size={22} className="mx-auto mb-2 text-slate-300"/>{sources.length===0 ? "No unposted source records found." : "No records match your filters."}</td></tr>}
              {filtered.map(source => {
                const key = `${source.source_table}:${source.source_id}`;
                const mapping = mappings[key] || suggestedMapping(source, accounts.filter(a => a.currency.trim().toUpperCase() === source.currency.trim().toUpperCase()));
                const options = accounts.filter(a => a.currency.trim().toUpperCase() === source.currency.trim().toUpperCase());
                const details = source.details || {};
                const detailText = source.source_table === "business_loan_installments"
                  ? `Principal ${money(Number(details.principal_due || 0), source.currency)} · Interest ${money(Number(details.interest_due || 0), source.currency)} · Fees ${money(Number(details.fees_due || 0), source.currency)}`
                  : String(details.description || details.category || details.loan_name || details.lender_name || details.recipient || details.obligation_type || "");
                return <tr key={source.source_table+":"+key} className="align-top hover:bg-slate-50/70">
                  <td className="max-w-[260px] px-3 py-3"><div className="font-semibold text-slate-800">{labels[source.source_table] || source.source_table}</div><div className="mt-1 break-words text-slate-500">{source.reference || key.slice(0,8)}</div>{detailText && <div className="mt-1 break-words text-[11px] text-slate-400">{detailText}</div>}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-600">{source.date || "—"}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums">{money(source.amount,source.currency)}</td>
                  <td className="px-3 py-2"><select aria-label={`Debit account for ${source.reference}`} value={mapping.debit} onChange={e=>setMapping(key,"debit",e.target.value,source)} className="w-[230px] rounded-md border border-slate-200 bg-white px-2 py-2 outline-none focus:border-[#F3192D]"><option value="">Choose debit…</option>{options.map(a=><option key={a.id} value={a.account_code}>{a.account_code} — {a.account_name}</option>)}</select></td>
                  <td className="px-3 py-2"><select aria-label={`Credit account for ${source.reference}`} value={mapping.credit} onChange={e=>setMapping(key,"credit",e.target.value,source)} className="w-[230px] rounded-md border border-slate-200 bg-white px-2 py-2 outline-none focus:border-[#F3192D]"><option value="">Choose credit…</option>{options.map(a=><option key={a.id} value={a.account_code}>{a.account_code} — {a.account_name}</option>)}</select></td>
                  <td className="whitespace-nowrap px-3 py-2 text-right"><button type="button" onClick={()=>void post(source)} disabled={busyId===key || loading} className="rounded-md bg-[#F3192D] px-3 py-2 font-semibold text-white hover:bg-[#d41427] disabled:opacity-50">{busyId===key ? "Posting…" : "Post"}</button></td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[11px] leading-5 text-slate-500">Invoices and customer payments have dedicated posting actions on their own pages. Tax on sales receipts is separated into Tax Payable (2200). If an account or classification is missing, the system will stop rather than guess.</p>
      </div>
    </main>
  </div>;
}
