"use client";

import FinanceSidebar from "@/components/finance/FinanceSidebar";
import "../../finance.css";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";

type Row = Record<string, unknown> & { id?: string; currency?: string; status?: string };
type LedgerRow = Row & { account_id?: string; account_code?: string; account_name?: string; account_type?: string; debit?: number; credit?: number; balance?: number; debit_balance?: number; credit_balance?: number };
type Customer = Row & { name?: string; email?: string; phone?: string };
type Column = [string, string];

const reportOptions = [
  { slug: "sales", title: "Sales Report", description: "Sales by invoice and standalone sales receipt.", source: "Invoices and direct sales receipts" },
  { slug: "expenses", title: "Expense Report", description: "Recorded expenses by category, date and supplier.", source: "Expense records" },
  { slug: "supplier-payments", title: "Supplier Payments", description: "Supplier disbursements and payment history.", source: "Supplier payment records" },
  { slug: "owner-income", title: "Owner Income & Commissions", description: "Payments received against owner-income and commission entries.", source: "Owner-income entries and payment transactions" },
  { slug: "customer-statements", title: "Customer Statements", description: "Customer invoices, payments and outstanding balances.", source: "Customer, invoice and payment records" },
  { slug: "profit-loss", title: "Profit & Loss", description: "Income and expenses from posted general-ledger entries.", source: "Posted general ledger only" },
  { slug: "balance-sheet", title: "Balance Sheet", description: "Assets, liabilities and equity from posted general-ledger entries.", source: "Posted general ledger only; opening balances may be incomplete" },
  { slug: "trial-balance", title: "Trial Balance", description: "Debit and credit balances for all accounts from posted journal entries.", source: "Posted general ledger only" },
];

const amountOf = (r: Row) => Number(r.total_amount ?? r.total ?? r.amount ?? r.paid_amount ?? r.amount_due ?? 0) || 0;
const dateOf = (r: Row) => String(r.entry_date ?? r.issue_date ?? r.payment_date ?? r.expense_date ?? r.sale_date ?? r.earned_date ?? r.received_or_incurred_date ?? r.date ?? r.created_at ?? "").slice(0, 10);
const textOf = (r: Row, ...keys: string[]) => {
  for (const key of keys) {
    const value = r[key];
    if (value !== undefined && value !== null && String(value).trim()) return String(value);
  }
  return "—";
};
const money = (n: number, currency = "UGX") => `${currency} ${Math.round(n).toLocaleString("en-UG")}`;
const dateLabel = (value: string) => value ? new Date(`${value}T00:00:00`).toLocaleDateString("en-UG", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export default function FinanceReportDetailPage() {
  const params = useParams<{ report: string }>();
  const slug = Array.isArray(params.report) ? params.report[0] : params.report;
  const report = reportOptions.find(item => item.slug === slug) || reportOptions[0];
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [invoices, setInvoices] = useState<Row[]>([]);
  const [payments, setPayments] = useState<Row[]>([]);
  const [expenses, setExpenses] = useState<Row[]>([]);
  const [supplierPayments, setSupplierPayments] = useState<Row[]>([]);
  const [ownerEntries, setOwnerEntries] = useState<Row[]>([]);
  const [ownerPayments, setOwnerPayments] = useState<Row[]>([]);
  const [salesReceipts, setSalesReceipts] = useState<Row[]>([]);
  const [ledgerRows, setLedgerRows] = useState<LedgerRow[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [currencyFilter, setCurrencyFilter] = useState("UGX");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const paths = [
          "/api/saas/customers", "/api/saas/invoices", "/api/saas/payments",
          "/api/saas/expenses", "/api/saas/supplier-payments",
          "/api/saas/owner-income", "/api/saas/sales-receipts",
        ];
        const responses = await Promise.all(paths.map(path => fetch(path, { cache: "no-store" })));
        const data = await Promise.all(responses.map(response => response.json()));
        const failed = responses.findIndex((response, index) => !response.ok || data[index]?.error || data[index]?.migration_required);
        if (failed >= 0) throw new Error(data[failed]?.error || `Could not load ${paths[failed].split("/").pop()} report data.`);
        if (!active) return;
        setCustomers(Array.isArray(data[0].customers) ? data[0].customers : []);
        setInvoices(Array.isArray(data[1].invoices) ? data[1].invoices : []);
        setPayments(Array.isArray(data[2].payments) ? data[2].payments : []);
        setExpenses(Array.isArray(data[3].expenses) ? data[3].expenses : []);
        setSupplierPayments(Array.isArray(data[4].payments) ? data[4].payments : []);
        setOwnerEntries(Array.isArray(data[5].entries) ? data[5].entries : []);
        setOwnerPayments(Array.isArray(data[5].payments) ? data[5].payments : []);
        setSalesReceipts(Array.isArray(data[6].receipts) ? data[6].receipts : []);
        if (["profit-loss", "balance-sheet", "trial-balance"].includes(slug)) {
          const ledgerResponse = await fetch("/api/saas/accounting/reports", { cache: "no-store" });
          const ledgerData = await ledgerResponse.json();
          if (!ledgerResponse.ok) throw new Error(ledgerData.error || "Could not load posted-ledger report data.");
          if (active) setLedgerRows(Array.isArray(ledgerData.rows) ? ledgerData.rows : []);
        } else {
          setLedgerRows([]);
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load report data.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [slug]);

  const inPeriod = (row: Row) => {
    const date = dateOf(row);
    return (!start || (date !== "" && date >= start)) && (!end || (date !== "" && date <= end));
  };
  const inCurrency = (row: Row) => String(row.currency || "UGX").trim().toUpperCase() === currencyFilter;
  const availableCurrencies = useMemo(() => [...new Set([
    ...invoices, ...payments, ...expenses, ...supplierPayments, ...ownerEntries, ...ownerPayments, ...salesReceipts, ...ledgerRows,
  ].map(row => String(row.currency || "UGX").trim().toUpperCase()).filter(value => /^[A-Z]{3}$/.test(value)))].sort(), [invoices, payments, expenses, supplierPayments, ownerEntries, ownerPayments, salesReceipts, ledgerRows]);
  const periodInvoices = useMemo(() => invoices.filter(row => inPeriod(row) && inCurrency(row)), [invoices, start, end, currencyFilter]);
  const periodPayments = useMemo(() => payments.filter(row => inPeriod(row) && inCurrency(row)), [payments, start, end, currencyFilter]);
  const periodExpenses = useMemo(() => expenses.filter(row => inPeriod(row) && inCurrency(row)), [expenses, start, end, currencyFilter]);
  const periodSupplierPayments = useMemo(() => supplierPayments.filter(row => inPeriod(row) && inCurrency(row)), [supplierPayments, start, end, currencyFilter]);
  const periodOwnerEntries = useMemo(() => ownerEntries.filter(row => inPeriod(row) && inCurrency(row)), [ownerEntries, start, end, currencyFilter]);
  const periodOwnerPayments = useMemo(() => ownerPayments.filter(row => inPeriod(row) && inCurrency(row)), [ownerPayments, start, end, currencyFilter]);
  const periodSalesReceipts = useMemo(() => salesReceipts.filter(row => inPeriod(row) && inCurrency(row)), [salesReceipts, start, end, currencyFilter]);
  const customer = customers.find(item => String(item.id) === customerId) || null;
  const customerInvoices = periodInvoices.filter(invoice => String(invoice.contact_id ?? (invoice.business_contacts as Row | undefined)?.id ?? "") === customerId);
  const customerInvoiceIds = new Set(customerInvoices.map(invoice => String(invoice.id || "")));
  const customerPayments = periodPayments.filter(payment => customerInvoiceIds.has(String(payment.invoice_id || "")));
  const totalInvoiced = periodInvoices.reduce((sum, row) => sum + amountOf(row), 0);
  const totalDirectSales = periodSalesReceipts.reduce((sum, row) => sum + amountOf(row), 0);
  const totalExpenses = periodExpenses.reduce((sum, row) => sum + amountOf(row), 0);
  const totalCollections = periodPayments.reduce((sum, row) => sum + amountOf(row), 0) + totalDirectSales;
  const outstandingFor = (row: Row) => Math.max(0, row.amount_due !== undefined && row.amount_due !== null ? Number(row.amount_due) : amountOf(row) - Number(row.amount_paid ?? row.paid_amount ?? 0));
  const outstanding = periodInvoices.reduce((sum, row) => sum + outstandingFor(row), 0);
  const totalSupplierPaid = periodSupplierPayments.reduce((sum, row) => sum + amountOf(row), 0);
  const totalOwnerReceived = periodOwnerPayments.reduce((sum, row) => sum + amountOf(row), 0);
  const statementBalance = customerInvoices.reduce((sum, row) => sum + outstandingFor(row), 0);
  const periodLedgerRows = useMemo<LedgerRow[]>(() => ["balance-sheet","trial-balance"].includes(report.slug) ? ledgerRows.filter(row => inCurrency(row) && (!end || dateOf(row) !== "" && dateOf(row) <= end)) : ledgerRows.filter(row => inPeriod(row) && inCurrency(row)), [ledgerRows, start, end, report.slug, currencyFilter]);
  const ledgerAccountTotals = useMemo<LedgerRow[]>(() => {
    const grouped = new Map<string, LedgerRow>();
    for (const line of periodLedgerRows) {
      const key = `${String(line.account_id)}:${String(line.currency || "UGX")}`;
      const current: LedgerRow = grouped.get(key) || {
        id: key, account_id: line.account_id, account_code: line.account_code, account_name: line.account_name,
        account_type: line.account_type, currency: line.currency || "UGX", debit: 0, credit: 0,
      };
      current.debit = Number(current.debit || 0) + Number(line.debit || 0);
      current.credit = Number(current.credit || 0) + Number(line.credit || 0);
      grouped.set(key, current);
    }
    return [...grouped.values()].map(row => ({
      ...row,
      balance: ["asset", "expense"].includes(String(row.account_type))
        ? Number(row.debit || 0) - Number(row.credit || 0)
        : Number(row.credit || 0) - Number(row.debit || 0),
    })).sort((a,b) => String(a.account_code).localeCompare(String(b.account_code)));
  }, [periodLedgerRows]);
  const ledgerRevenue = ledgerAccountTotals.filter(row => row.account_type === "income").reduce((sum,row)=>sum+Number(row.balance||0),0);
  const ledgerExpenses = ledgerAccountTotals.filter(row => row.account_type === "expense").reduce((sum,row)=>sum+Number(row.balance||0),0);
  const ledgerNetIncome = ledgerRevenue - ledgerExpenses;
  const ledgerAssets = ledgerAccountTotals.filter(row => row.account_type === "asset").reduce((sum,row)=>sum+Number(row.balance||0),0);
  const ledgerLiabilities = ledgerAccountTotals.filter(row => row.account_type === "liability").reduce((sum,row)=>sum+Number(row.balance||0),0);
  const ledgerEquityAccounts = ledgerAccountTotals.filter(row => row.account_type === "equity").reduce((sum,row)=>sum+Number(row.balance||0),0);
  const ledgerTrialRows: LedgerRow[] = ledgerAccountTotals.map(row => ({
    ...row,
    debit_balance: Math.max(0, Number(row.debit || 0) - Number(row.credit || 0)),
    credit_balance: Math.max(0, Number(row.credit || 0) - Number(row.debit || 0)),
  }));
  const ledgerTrialDebits = ledgerTrialRows.reduce((sum,row)=>sum+Number(row.debit_balance||0),0);
  const ledgerTrialCredits = ledgerTrialRows.reduce((sum,row)=>sum+Number(row.credit_balance||0),0);
  const ledgerReportRows: LedgerRow[] = report.slug === "profit-loss"
    ? ledgerAccountTotals.filter(row => ["income","expense"].includes(String(row.account_type)))
    : report.slug === "balance-sheet"
      ? [...ledgerAccountTotals.filter(row => ["asset","liability","equity"].includes(String(row.account_type))), { id:"current-period-earnings", account_code:"", account_name:"Current period earnings", account_type:"equity", currency:"UGX", balance:ledgerNetIncome, debit:0, credit:0 }]
      : report.slug === "trial-balance" ? ledgerTrialRows : ledgerAccountTotals;
  const expenseCategories = useMemo(() => {
    const grouped = new Map<string, number>();
    for (const expense of periodExpenses) {
      const category = textOf(expense, "category", "expense_category");
      grouped.set(category, (grouped.get(category) || 0) + amountOf(expense));
    }
    return [...grouped.entries()].sort((a, b) => b[1] - a[1]) as [string, number][];
  }, [periodExpenses]);

  const rows: Row[] = ["profit-loss","balance-sheet","trial-balance"].includes(report.slug)
    ? ledgerReportRows
    : report.slug === "sales"
      ? [...periodInvoices.map(row => ({ ...row, __kind: "Invoice" })), ...periodSalesReceipts.map(row => ({ ...row, __kind: "Sales receipt" }))]
      : report.slug === "expenses" ? periodExpenses
      : report.slug === "supplier-payments" ? periodSupplierPayments
      : report.slug === "owner-income" ? periodOwnerPayments.map(payment => ({ ...payment, __entry: ownerEntries.find(entry => entry.id === payment.entry_id) }))
      : [];

  const summary: [string, string][] = report.slug === "sales"
    ? [["Sales invoiced", money(totalInvoiced)], ["Direct receipts", money(totalDirectSales)], ["Customer collections", money(totalCollections)], ["Outstanding invoices", money(outstanding)]]
    : report.slug === "expenses"
    ? [["Total expenses", money(totalExpenses)], ["Expense records", String(periodExpenses.length)], ["Categories", String(expenseCategories.length)], ["Supplier payments", money(totalSupplierPaid)]]
    : report.slug === "supplier-payments"
    ? [["Supplier payments", money(totalSupplierPaid)], ["Transactions", String(periodSupplierPayments.length)], ["Linked expenses", String(periodSupplierPayments.filter(row => row.expense_id).length)], ["Standalone payments", String(periodSupplierPayments.filter(row => !row.expense_id).length)]]
    : report.slug === "owner-income"
    ? [["Received", money(totalOwnerReceived)], ["Payment transactions", String(periodOwnerPayments.length)], ["Income entries", String(periodOwnerEntries.length)], ["Outstanding entries", String(periodOwnerEntries.filter(row => Number(row.amount) > Number(row.amount_received)).length)]]
    : report.slug === "customer-statements"
    ? [["Customer", customer?.name || "Not selected"], ["Invoices", String(customerInvoices.length)], ["Payments", money(customerPayments.reduce((sum, row) => sum + amountOf(row), 0))], ["Outstanding", money(statementBalance)]]
    : report.slug === "profit-loss"
    ? [["Posted revenue", money(ledgerRevenue)], ["Posted expenses", money(ledgerExpenses)], ["Net income", money(ledgerNetIncome)], ["Ledger lines", String(periodLedgerRows.length)]]
    : report.slug === "balance-sheet"
      ? [["Assets", money(ledgerAssets)], ["Liabilities", money(ledgerLiabilities)], ["Equity incl. current earnings", money(ledgerEquityAccounts + ledgerNetIncome)], ["Difference", money(ledgerAssets - ledgerLiabilities - ledgerEquityAccounts - ledgerNetIncome)]]
      : report.slug === "trial-balance"
        ? [["Total debits", money(ledgerTrialDebits)], ["Total credits", money(ledgerTrialCredits)], ["Difference", money(ledgerTrialDebits-ledgerTrialCredits)], ["Accounts with activity", String(ledgerAccountTotals.length)]]
        : [["Invoice receivables", money(outstanding)], ["Cash collections", money(totalCollections)], ["Supplier payments", money(totalSupplierPaid)], ["Owner income received", money(totalOwnerReceived)]];

  const columns: Column[] = report.slug === "sales"
    ? [["__kind", "Type"], ["invoice_number", "Invoice"], ["receipt_number", "Receipt"], ["contact_name", "Customer"], ["issue_date", "Date"], ["sale_date", "Sale date"], ["amount", "Amount"], ["status", "Status"]]
    : report.slug === "expenses"
    ? [["expense_date", "Date"], ["category", "Category"], ["description", "Description"], ["supplier_name", "Supplier"], ["amount", "Amount"], ["currency", "Currency"]]
    : report.slug === "supplier-payments"
    ? [["payment_date", "Date"], ["supplier_name", "Supplier"], ["expense_description", "Expense"], ["invoice_number", "Invoice / job"], ["amount", "Amount"], ["currency", "Currency"], ["payment_method", "Method"]]
    : ["profit-loss","balance-sheet"].includes(report.slug)
      ? [["account_code","Code"],["account_name","Account"],["account_type","Type"],["balance","Balance"],["currency","Currency"]]
      : report.slug === "trial-balance"
        ? [["account_code","Code"],["account_name","Account"],["account_type","Type"],["debit_balance","Debit balance"],["credit_balance","Credit balance"],["currency","Currency"]]
        : [["payment_date", "Payment date"], ["__entry", "Income / commission"], ["amount", "Amount"], ["currency", "Currency"], ["payment_method", "Method"], ["payment_reference", "Reference"]];

  function exportCSV() {
    const exportRows: Row[] = report.slug === "customer-statements"
      ? [...customerInvoices.map(row => ({ ...row, __kind: "Invoice" })), ...customerPayments.map(row => ({ ...row, __kind: "Payment" }))]
      : rows;
    const keys = report.slug === "customer-statements"
      ? ["__kind", "invoice_number", "payment_reference", "issue_date", "payment_date", "amount", "status"]
      : columns.map(([key]) => key);
    const csv = [keys.join(","), ...exportRows.map(row => keys.map(key => JSON.stringify(key === "__entry" ? textOf((row.__entry || {}) as Row, "category", "description", "payer") : row[key] ?? "")).join(","))].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = `jbcs-${report.slug}-report.csv`; anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-slate-900">
      <FinanceSidebar activeHref="/workspace/finance/reports" />

      <main className="min-h-screen px-4 pb-10 pt-5 md:ml-[264px] md:px-8 jbcs-finance-consistent-main">
        <nav aria-label="Report type navigation" className="mb-5 flex max-w-full gap-2 overflow-x-auto pb-2">
          {reportOptions.map((item) => {
            const active = item.slug === report.slug;
            return (
              <Link
                key={item.slug}
                href={`/workspace/finance/reports/${item.slug}`}
                aria-current={active ? "page" : undefined}
                title={item.description}
                className={`shrink-0 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F3192D] ${
                  active
                    ? "border-[#F3192D] bg-[#F3192D] text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:border-rose-200 hover:text-[#C91024]"
                }`}
              >
                {item.title}
              </Link>
            );
          })}
        </nav>
        
        <div className="mb-6 flex items-center justify-between gap-3">
          <Link href="/workspace/finance/reports" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-[#F3192D]">← Reports & Analytics</Link>
          <button type="button" onClick={exportCSV} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold shadow-sm">↓ Export CSV</button>
        </div>
        <header className="jbcs-page-header-banner mb-6 flex flex-wrap items-start justify-between gap-4">
          <div><p className="text-xs font-bold uppercase tracking-[.18em] text-[#F3192D]">JOHDEN BUSINESS SUITE / REPORTS</p><h1 className="mt-2 text-3xl font-bold tracking-tight">{report.title}</h1><p className="mt-2 max-w-3xl text-sm text-slate-500">{report.description}</p></div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-xs font-semibold text-slate-500">Report module
              <select value={report.slug} onChange={event => { if (event.target.value) window.location.assign(`/workspace/finance/reports/${event.target.value}`); }} className="mt-1 block min-w-[220px] rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800">
                <option value="sales">Sales Report</option>
                <option value="expenses">Expense Report</option>
                <option value="supplier-payments">Supplier Payments</option>
                <option value="owner-income">Owner Income &amp; Commissions</option>
                <option value="customer-statements">Customer Statements</option>
                <option value="profit-loss">Profit &amp; Loss</option>
                <option value="balance-sheet">Balance Sheet</option>
                <option value="trial-balance">Trial Balance</option>
              </select>
            </label>
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-500"><span className="block font-bold uppercase tracking-wide text-slate-400">Data source</span><span className="mt-1 block font-semibold text-slate-700">{report.source}</span></div>
          </div>
        </header>
        <section className="mb-5 flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <label className="text-xs font-semibold text-slate-500">From<input type="date" value={start} onChange={event => setStart(event.target.value)} className="mt-1 block rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-800" /></label>
          <label className="text-xs font-semibold text-slate-500">To<input type="date" value={end} onChange={event => setEnd(event.target.value)} className="mt-1 block rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-800" /></label>
          {report.slug === "customer-statements" && <label className="min-w-[240px] flex-1 text-xs font-semibold text-slate-500">Customer<select value={customerId} onChange={event => setCustomerId(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-800"><option value="">Choose a customer…</option>{customers.map(item => <option key={String(item.id)} value={String(item.id)}>{item.name}</option>)}</select></label>}
          <label className="text-xs font-semibold text-slate-500">Currency<select value={currencyFilter} onChange={event => setCurrencyFilter(event.target.value)} className="mt-1 block min-w-[120px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800"><option value="UGX">UGX</option>{availableCurrencies.filter(value => value !== "UGX").map(value => <option key={value} value={value}>{value}</option>)}</select></label><span className="ml-auto text-xs text-slate-400">Totals show one currency at a time. Profit & Loss uses the selected period; Balance Sheet and Trial Balance show posted balances through the end date.</span>
        </section>

        {error && <div role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
        {loading ? <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">Loading report data…</div> : (
          <>
            <section className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {summary.map(([title, value]) => <article key={title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</p><p className="mt-3 break-words text-xl font-bold tracking-tight">{value}</p><p className="mt-1 text-xs text-slate-400">Source: {report.source}</p></article>)}
            </section>

            {report.slug === "expenses" && <section className="mb-5 grid gap-5 xl:grid-cols-2"><article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-bold">Expense mix</h2><p className="mt-1 text-xs text-slate-500">Source: expense records grouped by category.</p><ExpensePie categories={expenseCategories} total={totalExpenses} /></article><article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-bold">Expense totals by category</h2><p className="mt-1 text-xs text-slate-500">Source: expense records, filtered by date.</p><DataTable rows={expenseCategories.map(([category, value]) => ({ category, amount: value, currency: "UGX" }))} columns={[["category", "Category"], ["amount", "Amount"]]} /></article></section>}

            {report.slug === "customer-statements" && (customerId ? <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-bold">{customer?.name} — account statement</h2><p className="mt-1 text-xs text-slate-500">Source: invoices and customer payments linked to this customer, within the selected dates.</p><DataTable rows={[...customerInvoices.map(row => ({ ...row, __kind: "Invoice" })), ...customerPayments.map(row => ({ ...row, __kind: "Payment" }))].sort((a, b) => dateOf(a).localeCompare(dateOf(b)))} columns={[["__kind", "Type"], ["invoice_number", "Invoice / reference"], ["issue_date", "Invoice date"], ["payment_date", "Payment date"], ["amount", "Amount"], ["status", "Status"]]} /></section> : <EmptyState message="Choose a customer to view their statement." />)}

            {report.slug === "profit-loss" && <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-bold">General-ledger Profit & Loss</h2><p className="mt-1 text-xs text-slate-500">Calculated only from posted journal entries in the selected period. Unposted source transactions are excluded.</p><DataTable rows={ledgerReportRows} columns={columns} /></section>}

            {["balance-sheet","trial-balance"].includes(report.slug) && <section className="mb-5 rounded-2xl border border-amber-200 bg-amber-50/40 p-4"><h2 className="font-bold">{report.slug === "balance-sheet" ? "Balance-sheet completeness" : "Trial-balance control"}</h2><p className="mt-1 text-sm text-slate-600">{report.slug === "balance-sheet" ? "Balances reflect posted entries only. Opening balances have not been loaded, so this is not yet a complete statutory balance sheet." : "A balanced trial balance confirms posted journal debits equal credits; it does not by itself confirm every source transaction has been entered."}</p><div className="mt-3 flex flex-wrap gap-2"><Link href="/workspace/finance/accounting-review" className="rounded-lg bg-[#F3192D] px-3 py-2 text-xs font-semibold text-white">Review unposted transactions</Link><Link href="/workspace/finance/journal-entries" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700">Journal entries</Link></div><div className="mt-4"><DataTable rows={ledgerReportRows} columns={columns} /></div></section>}

            {["sales", "expenses", "supplier-payments", "owner-income"].includes(report.slug) && <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-4 flex items-start justify-between gap-3"><div><h2 className="font-bold">{report.title} register</h2><p className="mt-1 text-xs text-slate-500">Source: {report.source}. Export CSV to download these records.</p></div><span className="rounded-xl bg-rose-50 p-2.5 text-[#F3192D]">↗</span></div><DataTable rows={rows} columns={columns} /></section>}
          </>
        )}
      </main>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">{message}</div>;
}

function ExpensePie({ categories, total }: { categories: [string, number][]; total: number }) {
  const colors = ["#F3192D", "#F59E0B", "#10B981", "#6366F1", "#0EA5E9", "#A855F7"];
  let accumulated = 0;
  const stops = categories.map(([, value], index) => {
    const from = accumulated;
    accumulated += total > 0 ? value / total * 100 : 0;
    return `${colors[index % colors.length]} ${from}% ${accumulated}%`;
  });
  const background = stops.length ? `conic-gradient(${stops.join(",")})` : "conic-gradient(#e2e8f0 0% 100%)";
  return <div className="mt-5 flex flex-wrap items-center gap-5"><div className="h-40 w-40 shrink-0 rounded-full" style={{ background }} /><div className="min-w-[160px] flex-1 space-y-2">{categories.map(([name, value], index) => <div key={name} className="flex items-center justify-between gap-3 text-sm"><span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: colors[index % colors.length] }} />{name}</span><strong>{total ? (value / total * 100).toFixed(1) : "0.0"}%</strong></div>)}</div></div>;
}

function DataTable({ rows, columns }: { rows: Row[]; columns: Column[] }) {
  return <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr>{columns.map(([key, label]) => <th key={key} className="px-4 py-3">{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{rows.length ? rows.map((row, index) => <tr key={String(row.id || index)}>{columns.map(([key]) => <td key={key} className="px-4 py-3 text-slate-700">{key === "amount" ? money(amountOf(row), String(row.currency || "UGX")) : key === "payment_date" || key === "issue_date" || key === "expense_date" || key === "sale_date" ? dateLabel(String(row[key] || "")) : key === "__entry" ? textOf((row.__entry || {}) as Row, "category", "description", "payer") : key === "__kind" ? String(row[key] || "—") : String(row[key] ?? "—")}</td>)}</tr>) : <tr><td colSpan={columns.length} className="px-4 py-10 text-center text-sm text-slate-500">No records found for this report and date range.</td></tr>}</tbody></table></div>;
}
