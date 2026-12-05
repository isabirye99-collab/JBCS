"use client";

import FinanceSidebar from "@/components/finance/FinanceSidebar";
import "../finance.css";
import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Search, BookOpen, AlertTriangle } from "lucide-react";

type Account = { id: string; account_code: string; account_name: string; account_type: string; currency: string; is_active: boolean };
type Source = { source_table: string; source_id: string; amount: number; currency: string; date: string; reference: string; details: Record<string, unknown> };
type Mapping = { debit: string; credit: string };

const labels: Record<string,string> = {
  expenses: "Expense", supplier_payments: "Supplier payment", business_loans: "Loan received",
  business_loan_installments: "Loan installment", owner_income_entries: "Owner income",
  owner_commission_payments: "Commission payment", sales_receipts: "Sales receipt",
  business_obligations: "Money owed / obligation", business_obligation_payments: "Obligation payment",
};
const money = (value: number, currency: string) => new Intl.NumberFormat("en-UG", { style: "currency", currency, maximumFractionDigits: 2 }).format(value || 0);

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
  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sources.filter(s => (filter === "all" || s.source_table === filter) &&
      (!q || [labels[s.source_table],s.reference,s.date,s.currency,JSON.stringify(s.details)].join(" ").toLowerCase().includes(q)));
  }, [sources, search, filter]);

  function setMapping(id: string, key: "debit" | "credit", value: string) {
    setMappings(current => ({ ...current, [id]: { debit: current[id]?.debit || "", credit: current[id]?.credit || "", [key]: value } }));
  }

  async function post(source: Source) {
    const mappingKey = `${source.source_table}:${source.source_id}`;
    const mapping = mappings[mappingKey];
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
    <main className="min-w-0 md:pl-[264px]">
      <div className="mx-auto max-w-[1600px] px-3 py-4 sm:px-5 lg:px-7">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div><p className="text-xs font-bold uppercase tracking-[.16em] text-[#F3192D]">Accounting</p><h1 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">Accounting source review</h1><p className="mt-1 max-w-3xl text-sm text-slate-600">Review and post expenses, supplier payments, loans, owner income, sales receipts and money owed. Each record is posted only after you choose its debit and credit accounts.</p></div>
          <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold hover:border-rose-200 disabled:opacity-50"><RefreshCw size={15} className={loading ? "animate-spin" : ""}/> Refresh</button>
        </div>
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-900"><AlertTriangle size={16} className="mt-0.5 shrink-0"/><p><strong>Review before posting.</strong> Historical entries may be personal, capital purchases, loans or repayments. Do not treat every expense as operating expense. Supplier payments linked to an already-posted expense must debit Accounts Payable; loan installments and money-owed payments must not be counted as new expenses. Check that the same loan or commission is not recorded in more than one register before posting. Existing records are not posted automatically.</p></div>
        {error && <div role="alert" className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</div>}
        {notice && <div role="status" className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</div>}
        <div className="mb-3 grid gap-2 sm:grid-cols-[minmax(200px,1fr)_220px]">
          <label className="relative block"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search references, descriptions or categories" className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#F3192D]"/></label>
          <select value={filter} onChange={e=>setFilter(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#F3192D]"><option value="all">All source types</option>{typeOptions.map(t=><option key={t} value={t}>{labels[t] || t}</option>)}</select>
        </div>
        <div className="mb-2 flex items-center justify-between text-xs text-slate-500"><span>{loading ? "Loading records…" : `${filtered.length} records awaiting review`}</span><span>Account mapping is per record</span></div>
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[1080px] border-collapse text-left text-xs">
            <thead className="bg-slate-100 text-[10px] uppercase tracking-wide text-slate-500"><tr><th className="px-3 py-3">Source / reference</th><th className="px-3 py-3">Date</th><th className="px-3 py-3 text-right">Amount</th><th className="px-3 py-3">Debit account</th><th className="px-3 py-3">Credit account</th><th className="px-3 py-3 text-right">Action</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {!loading && filtered.length===0 && <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-500"><BookOpen size={22} className="mx-auto mb-2 text-slate-300"/>{sources.length===0 ? "No unposted source records found." : "No records match your filters."}</td></tr>}
              {filtered.map(source => {
                const key = `${source.source_table}:${source.source_id}`;
                const mapping = mappings[key] || { debit:"", credit:"" };
                const options = accounts.filter(a => a.currency.trim() === source.currency);
                const details = source.details || {};
                const detailText = String(details.description || details.category || details.loan_name || details.lender_name || details.recipient || details.obligation_type || "");
                return <tr key={source.source_table+":"+key} className="align-top hover:bg-slate-50/70">
                  <td className="max-w-[260px] px-3 py-3"><div className="font-semibold text-slate-800">{labels[source.source_table] || source.source_table}</div><div className="mt-1 break-words text-slate-500">{source.reference || key.slice(0,8)}</div>{detailText && <div className="mt-1 break-words text-[11px] text-slate-400">{detailText}</div>}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-600">{source.date || "—"}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums">{money(source.amount,source.currency)}</td>
                  <td className="px-3 py-2"><select aria-label={`Debit account for ${source.reference}`} value={mapping.debit} onChange={e=>setMapping(key,"debit",e.target.value)} className="w-[230px] rounded-md border border-slate-200 bg-white px-2 py-2 outline-none focus:border-[#F3192D]"><option value="">Choose debit…</option>{options.map(a=><option key={a.id} value={a.account_code}>{a.account_code} — {a.account_name}</option>)}</select></td>
                  <td className="px-3 py-2"><select aria-label={`Credit account for ${source.reference}`} value={mapping.credit} onChange={e=>setMapping(key,"credit",e.target.value)} className="w-[230px] rounded-md border border-slate-200 bg-white px-2 py-2 outline-none focus:border-[#F3192D]"><option value="">Choose credit…</option>{options.map(a=><option key={a.id} value={a.account_code}>{a.account_code} — {a.account_name}</option>)}</select></td>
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
