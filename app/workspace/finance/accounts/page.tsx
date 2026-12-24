"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import FinanceSidebar from "@/components/finance/FinanceSidebar";
import "../finance.css";
import Link from "next/link";
import { ArrowLeft, Plus, RefreshCw } from "lucide-react";

type Account = { id:string; account_code:string; account_name:string; account_type:string; normal_balance:string; currency:string; is_active:boolean; description?:string|null };
const types = [
  { value:"asset", label:"Asset", normal:"debit" },
  { value:"liability", label:"Liability", normal:"credit" },
  { value:"equity", label:"Owner's equity", normal:"credit" },
  { value:"income", label:"Income", normal:"credit" },
  { value:"expense", label:"Expense", normal:"debit" },
];

export default function ChartOfAccountsPage() {
  const [accounts,setAccounts] = useState<Account[]>([]);
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [code,setCode] = useState("");
  const [name,setName] = useState("");
  const [type,setType] = useState("asset");
  const [currency,setCurrency] = useState("UGX");
  const [description,setDescription] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/saas/accounting/accounts",{cache:"no-store"});
      const data = await response.json();
      if(!response.ok) throw new Error(data.error || "Could not load the Chart of Accounts.");
      setAccounts(Array.isArray(data.accounts)?data.accounts:[]);
    } catch(e) { setError(e instanceof Error?e.message:"Could not load accounts."); }
    finally { setLoading(false); }
  },[]);
  useEffect(()=>{void load();},[load]);

  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    const selected = types.find(item=>item.value===type)!;
    try {
      const response = await fetch("/api/saas/accounting/accounts",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({account_code:code,account_name:name,account_type:type,normal_balance:selected.normal,currency,description})});
      const data = await response.json();
      if(!response.ok) throw new Error(data.error || "Could not save account.");
      setCode("");setName("");setDescription("");setNotice("Account added to the Chart of Accounts.");await load();
    } catch(e) { setError(e instanceof Error?e.message:"Could not save account."); }
    finally { setSaving(false); }
  }

  return <div className="min-h-screen bg-[#F7F8FA] text-slate-900">
    <FinanceSidebar activeHref="/workspace/finance/accounts" />
    <main className="jbcs-accounts-page min-h-screen px-4 pb-10 pt-5 md:ml-[264px] md:px-8 jbcs-finance-consistent-main">
      <div className="mb-5"><Link href="/workspace/finance/reports/balance-sheet" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-[#F3192D]"><ArrowLeft size={16}/>Back to Balance Sheet</Link></div>
      <header className="jbcs-page-header-banner mb-6"><p className="text-xs font-bold uppercase tracking-[.16em] text-[#F3192D]">ACCOUNTING SETUP</p><h1 className="mt-2 text-2xl font-bold tracking-tight">Chart of Accounts</h1><p className="mt-2 max-w-3xl text-sm text-slate-600">Set up the accounts JBCS will use for the general ledger and balance sheet. This does not change existing invoices, expenses or payment records.</p></header>
      {error && <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
      {notice && <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
      <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-base font-bold">Add account</h2>
        <form onSubmit={save} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <label className="text-xs font-semibold text-slate-600">Account code<input required maxLength={24} value={code} onChange={e=>setCode(e.target.value)} placeholder="e.g. 1000" className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal text-slate-900"/></label>
          <label className="text-xs font-semibold text-slate-600">Account name<input required maxLength={120} value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Main bank account" className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal text-slate-900"/></label>
          <label className="text-xs font-semibold text-slate-600">Account type<select value={type} onChange={e=>setType(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal text-slate-900">{types.map(item=><option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
          <label className="text-xs font-semibold text-slate-600">Currency<input required minLength={3} maxLength={3} value={currency} onChange={e=>setCurrency(e.target.value.toUpperCase())} className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal uppercase text-slate-900"/></label>
          <label className="text-xs font-semibold text-slate-600 sm:col-span-2">Description (optional)<input maxLength={500} value={description} onChange={e=>setDescription(e.target.value)} placeholder="What this account is used for" className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal text-slate-900"/></label>
          <div className="flex items-end"><button disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-[#F3192D] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"><Plus size={16}/>{saving?"Saving…":"Add account"}</button></div>
        </form>
        <p className="mt-3 text-xs text-slate-500">Normal balance is set automatically by account type. Assets and expenses normally carry debit balances; liabilities, equity and income normally carry credit balances.</p>
      </section>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h2 className="font-bold">Accounts register</h2><p className="mt-1 text-xs text-slate-500">{accounts.length} account(s)</p></div><button onClick={()=>void load()} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold"><RefreshCw size={14}/>Refresh</button></div>
        {loading?<p className="p-8 text-center text-sm text-slate-500">Loading accounts…</p>:<div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Code</th><th className="px-4 py-3">Account</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Normal balance</th><th className="px-4 py-3">Currency</th><th className="px-4 py-3">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{accounts.map(account=><tr key={account.id}><td className="px-4 py-3 font-semibold tabular-nums">{account.account_code}</td><td className="px-4 py-3">{account.account_name}{account.description&&<p className="mt-1 text-xs text-slate-500">{account.description}</p>}</td><td className="px-4 py-3 capitalize">{account.account_type==="equity"?"Owner's equity":account.account_type}</td><td className="px-4 py-3 capitalize">{account.normal_balance}</td><td className="px-4 py-3">{account.currency}</td><td className="px-4 py-3">{account.is_active?"Active":"Inactive"}</td></tr>)}{!accounts.length&&<tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">No accounts yet. Apply the general-ledger migration, then add accounts here.</td></tr>}</tbody></table></div>}
      </section>
      <p className="mt-4 text-xs leading-5 text-slate-500">Next setup step: enter verified opening balances and post balanced journal entries. A complete balance sheet must not be generated until those balances are entered and reconciled.</p>
    </main>
  </div>;
}
