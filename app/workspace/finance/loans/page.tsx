"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, RefreshCw, Landmark, CalendarDays, CircleDollarSign, CheckCircle2, Clock3, Search, X } from "lucide-react";

type Loan = {
  id: string; lender_name: string; loan_name: string; currency: string;
  original_principal: number|string; term_months: number; start_date: string;
  monthly_principal: number|string; monthly_interest: number|string; monthly_fees: number|string;
  scheduled_payment: number|string; status: string; notes?: string|null;
};
type Instalment = {
  id: string; loan_id: string; installment_number: number; due_date: string;
  principal_due: number|string; interest_due: number|string; fees_due: number|string;
  scheduled_amount: number|string; amount_paid: number|string; paid_date?: string|null;
  status: string; payment_reference?: string|null; notes?: string|null;
};
const money = (v: number|string|null|undefined, currency = "UGX") => new Intl.NumberFormat("en-UG", { style:"currency", currency, maximumFractionDigits:0 }).format(Number(v||0));
const dateLabel = (v:string) => v ? new Date(v+"T00:00:00").toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"}) : "—";

export default function LoansPage() {
  const [loans,setLoans] = useState<Loan[]>([]);
  const [instalments,setInstalments] = useState<Instalment[]>([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const [query,setQuery] = useState("");
  const [previewId,setPreviewId] = useState("");
  const [selected,setSelected] = useState<Instalment|null>(null);
  const [amount,setAmount] = useState("");
  const [paidDate,setPaidDate] = useState(new Date().toISOString().slice(0,10));
  const [reference,setReference] = useState("");
  const [saving,setSaving] = useState(false);
  const [notice,setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const res = await fetch("/api/saas/loans",{cache:"no-store"});
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load loan schedule.");
      setLoans(data.loans||[]); setInstalments(data.installments||[]);
    } catch(e) { setError(e instanceof Error ? e.message : "Could not load loan schedule."); }
    finally { setLoading(false); }
  },[]);
  useEffect(()=>{ void load(); },[load]);

  const loan = loans[0];
  const paidTotal = useMemo(()=>instalments.reduce((s,i)=>s+Number(i.amount_paid||0),0),[instalments]);
  const overdue = useMemo(()=>instalments.filter(i=>i.status!=="paid"&&i.status!=="skipped"&&i.due_date<new Date().toISOString().slice(0,10)),[instalments]);
  const filtered = useMemo(()=>instalments.filter(i=>{
    const haystack=[i.installment_number,i.due_date,i.status,i.payment_reference].join(" ").toLowerCase();
    return haystack.includes(query.toLowerCase());
  }),[instalments,query]);

  const preview = filtered.find(item => item.id === previewId) || filtered[0] || null;

  function openPayment(item:Instalment) {
    setSelected(item); setAmount(String(item.amount_paid||"")); setPaidDate(item.paid_date||new Date().toISOString().slice(0,10)); setReference(item.payment_reference||""); setNotice("");
  }
  async function savePayment(e:FormEvent) {
    e.preventDefault(); if(!selected) return;
    setSaving(true); setNotice("");
    try {
      const res=await fetch("/api/saas/loans",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:selected.id,amount_paid:Number(amount),paid_date:paidDate,payment_reference:reference})});
      const data=await res.json(); if(!res.ok) throw new Error(data.error||"Could not save payment.");
      setSelected(null); setNotice("Instalment record updated."); await load();
    } catch(e) { setNotice(e instanceof Error?e.message:"Could not save payment."); }
    finally { setSaving(false); }
  }

  return <main style={{minHeight:"100vh",background:"#f7f7f8",padding:"26px clamp(14px,3vw,34px)",color:"#211f22"}}>
    <aside aria-label="Finance navigation" className="fixed inset-y-0 left-0 z-30 hidden w-[264px] flex-col border-r border-slate-200 bg-white md:flex">
      <Link href="/workspace/finance" className="flex min-h-[98px] items-center gap-3 border-b border-slate-100 px-4"><span className="flex h-11 w-11 items-center justify-center rounded-xl border border-rose-100 bg-white"><img src="/johden-logo.svg" alt="Johden logo" className="h-full w-full object-contain" /></span><span><strong className="block">JOHDEN</strong><span className="text-xs text-slate-500">Business Consultancy &amp; Finance</span></span></Link>
      <nav className="flex-1 space-y-1 overflow-y-auto px-2 pb-4 pt-5">
        <p className="px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-[.16em] text-slate-400">Workspace</p>
        {[["Dashboard","/workspace/finance"],["Customers","/workspace/finance/customers"]].map(([label,href]) => <Link key={href} href={href} className="block rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">{label}</Link>)}
        <p className="px-3 pb-1 pt-4 text-[10px] font-bold uppercase tracking-[.16em] text-slate-400">Sales</p>
        {[["Invoices","/workspace/finance/invoices"],["Quotes","/workspace/finance/quotes"],["Payments","/workspace/finance/payments"],["Receipts","/workspace/finance/sales-receipts"]].map(([label,href]) => <Link key={href} href={href} aria-current={href === "/workspace/finance/loans" ? "page" : undefined} className="block rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">{label}</Link>)}
        <p className="px-3 pb-1 pt-4 text-[10px] font-bold uppercase tracking-[.16em] text-slate-400">Finance</p>
        {[["Expenses","/workspace/finance/expenses"],["Loans","/workspace/finance/loans"],["Money Owed","/workspace/finance/money-owed"],["Owner’s Income & Commissions","/workspace/finance/owner-income"],["Reports","/workspace/finance/reports"]].map(([label,href]) => { const active = href === "/workspace/finance/loans"; return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`block rounded-xl px-3 py-2.5 text-sm font-semibold ${active ? "bg-rose-50 text-[#9f1d35]" : "text-slate-700 hover:bg-slate-50"}`}>{label}</Link>; })}
      </nav>
      <div className="border-t border-slate-100 px-4 py-4 text-xs text-slate-400">Johden Business Suite</div>
    </aside>
      <div className="w-full md:ml-[280px] md:w-[calc(100%-280px)]" style={{maxWidth:1440}}>
      <nav aria-label="Finance navigation" className="mb-5 flex flex-wrap gap-2 md:hidden">{[["Invoices","/workspace/finance/invoices"],["Payments","/workspace/finance/payments"],["Receipts","/workspace/finance/sales-receipts"],["Expenses","/workspace/finance/expenses"],["Loans","/workspace/finance/loans"],["Money Owed","/workspace/finance/money-owed"],["Owner Income","/workspace/finance/owner-income"]].map(([label,href]) => <Link key={href} href={href} className={`rounded-lg border px-3 py-2 text-xs font-semibold ${href === "/workspace/finance/loans" ? "border-rose-200 bg-rose-50 text-[#9f1d35]" : "border-slate-200 bg-white text-slate-700"}`}>{label}</Link>)}</nav>
      <div style={{display:"flex",gap:16,alignItems:"center",flexWrap:"wrap",marginBottom:18}}><Link href="/workspace/finance" style={{display:"inline-flex",alignItems:"center",gap:7,color:"#7b2438",textDecoration:"none",fontWeight:700,fontSize:13}}><ArrowLeft size={16}/> Finance overview</Link><Link href="/workspace/finance/money-owed" style={{display:"inline-flex",alignItems:"center",gap:7,color:"#7b2438",textDecoration:"none",fontWeight:700,fontSize:13}}>All loans &amp; money owed →</Link></div>
      <header style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:16,flexWrap:"wrap",marginBottom:22}}>
        <div><p style={{fontSize:11,fontWeight:800,letterSpacing:".16em",color:"#9f1d35",margin:"0 0 8px"}}>FINANCE / BORROWING</p><h1 style={{fontSize:"clamp(27px,3vw,36px)",margin:0,letterSpacing:"-.04em"}}>Loans</h1><p style={{color:"#77717a",fontSize:14,margin:"8px 0 0"}}>Track loan terms, scheduled instalments and confirmed payments.</p></div>
        <button onClick={()=>void load()} disabled={loading} style={{border:"1px solid #ded9dc",borderRadius:9,background:"#fff",padding:"10px 13px",fontWeight:700,cursor:"pointer",display:"inline-flex",gap:8,alignItems:"center"}}><RefreshCw size={15}/>{loading?"Refreshing":"Refresh"}</button>
      </header>
      {error&&<div role="alert" style={{background:"#fff1f2",border:"1px solid #fecdd3",color:"#9f1239",padding:13,borderRadius:10,marginBottom:16}}>{error}</div>}
      {notice&&<div role="status" style={{background:"#f0fdf4",border:"1px solid #bbf7d0",color:"#166534",padding:13,borderRadius:10,marginBottom:16}}>{notice}</div>}
      {!loading&&!loans.length&&!error&&<section style={{background:"#fff",border:"1px solid #e7e3e5",borderRadius:14,padding:24}}>No loans have been configured for this workspace.</section>}
      {loan&&<>
        <section style={{background:"#fff",border:"1px solid #e7e3e5",borderRadius:14,padding:22,marginBottom:18}}>
          <div style={{display:"flex",gap:12,alignItems:"center",marginBottom:18}}><div style={{background:"#fbecef",color:"#9f1d35",padding:12,borderRadius:12}}><Landmark size={23}/></div><div><h2 style={{fontSize:19,margin:0}}>{loan.lender_name} · {loan.loan_name}</h2><p style={{margin:"5px 0 0",fontSize:12,color:"#77717a"}}>{loan.term_months} months · Started {dateLabel(loan.start_date)} · {loan.status}</p></div></div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:12}}>
            {[{label:"Original principal",value:money(loan.original_principal,loan.currency),icon:CircleDollarSign},{label:"Scheduled instalment",value:money(loan.scheduled_payment,loan.currency),icon:CalendarDays},{label:"Payments recorded",value:money(paidTotal,loan.currency),icon:CheckCircle2},{label:"Unresolved past-due instalments",value:String(overdue.length),icon:Clock3}].map(card=>{const Icon=card.icon;return <article key={card.label} style={{background:"#faf9fa",border:"1px solid #efebed",borderRadius:10,padding:15}}><div style={{display:"flex",justifyContent:"space-between",color:"#77717a",fontSize:12,marginBottom:10}}>{card.label}<Icon size={16}/></div><strong style={{fontSize:22,letterSpacing:"-.03em",fontVariantNumeric:"tabular-nums"}}>{card.value}</strong></article>})}
          </div>
          <p style={{margin:"16px 0 0",fontSize:12,lineHeight:1.6,color:"#7a5a20",background:"#fffbeb",border:"1px solid #fde68a",borderRadius:9,padding:12}}>Schedule is provisional. The supplied monthly principal component does not reconcile to the original principal over 84 months. Confirm the amortisation and paid instalments against DTB statements before relying on an outstanding-balance figure.</p>
        </section>
        <section style={{background:"#fff",border:"1px solid #e7e3e5",borderRadius:14,overflow:"hidden",marginBottom:20}}>
          <div style={{padding:18,borderBottom:"1px solid #eee9eb",display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap"}}><div><h2 style={{fontSize:17,margin:0}}>Instalment register</h2><p style={{margin:"5px 0 0",fontSize:12,color:"#77717a"}}>{filtered.length} of {instalments.length} instalments · Select a row to view its details.</p></div><div style={{display:"flex",alignItems:"center",gap:8,border:"1px solid #ded9dc",borderRadius:8,padding:"8px 10px"}}><Search size={15} color="#77717a"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search instalments" style={{border:0,outline:0,width:160,fontSize:13}}/></div></div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,320px),1fr))",minHeight:480}}>
            <div style={{maxHeight:650,overflowY:"auto",borderRight:"1px solid #eee9eb"}}>
              {loading ? <div style={{padding:28,textAlign:"center",color:"#77717a"}}>Loading schedule…</div> : filtered.length===0 ? <div style={{padding:28,textAlign:"center",color:"#77717a"}}>No instalments match this search.</div> : filtered.map(i => <button type="button" key={i.id} onClick={()=>setPreviewId(i.id)} style={{display:"block",width:"100%",textAlign:"left",padding:16,border:0,borderBottom:"1px solid #f0edef",background:preview?.id===i.id?"#fff0f2":"#fff",cursor:"pointer"}}><div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"start"}}><strong>Instalment {i.installment_number}</strong><strong>{money(i.scheduled_amount,loan.currency)}</strong></div><div style={{display:"flex",justifyContent:"space-between",gap:12,marginTop:6,fontSize:12,color:"#77717a"}}><span>Due {dateLabel(i.due_date)}</span><span style={{textTransform:"capitalize",fontWeight:700,color:i.status==="paid"?"#166534":i.status==="overdue"?"#991b1b":"#6b5f66"}}>{i.status.replaceAll("_"," ")}</span></div><p style={{fontSize:12,color:"#77717a",margin:"6px 0 0"}}>Paid: {money(i.amount_paid,loan.currency)}</p></button>)}
            </div>
            <div style={{padding:24,background:"#faf9fa",minWidth:0}}>
              {!preview ? <div style={{minHeight:380,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",textAlign:"center",color:"#77717a"}}><CalendarDays size={36}/><h3 style={{margin:"12px 0 4px",color:"#211f22"}}>Select an instalment</h3><p style={{fontSize:13}}>Choose an instalment from the register to see the details here.</p></div> : <>
                <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"start",borderBottom:"1px solid #e7e3e5",paddingBottom:18}}><div><p style={{fontSize:10,fontWeight:800,letterSpacing:".14em",color:"#9f1d35",margin:"0 0 6px"}}>SELECTED INSTALMENT</p><h3 style={{fontSize:23,margin:0}}>Instalment {preview.installment_number}</h3><p style={{fontSize:13,color:"#77717a",margin:"6px 0 0"}}>Due {dateLabel(preview.due_date)}</p></div><span style={{borderRadius:99,padding:"6px 10px",fontSize:11,fontWeight:800,background:preview.status==="paid"?"#dcfce7":preview.status==="overdue"?"#fee2e2":"#fef3c7",color:preview.status==="paid"?"#166534":preview.status==="overdue"?"#991b1b":"#92400e",textTransform:"capitalize"}}>{preview.status.replaceAll("_"," ")}</span></div>
                <div style={{background:"#fff",border:"1px solid #e7e3e5",borderRadius:12,padding:18,marginTop:18}}><p style={{fontSize:12,color:"#77717a",margin:0}}>Scheduled payment</p><strong style={{display:"block",fontSize:30,marginTop:5}}>{money(preview.scheduled_amount,loan.currency)}</strong><p style={{fontSize:12,color:"#77717a",margin:"8px 0 0"}}>Amount recorded as paid</p><strong style={{fontSize:17}}>{money(preview.amount_paid,loan.currency)}</strong></div>
                <dl style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:16,marginTop:22}}>{[["Principal due",money(preview.principal_due,loan.currency)],["Interest due",money(preview.interest_due,loan.currency)],["Fees / duty",money(preview.fees_due,loan.currency)],["Payment date",dateLabel(preview.paid_date||"")],["Reference",preview.payment_reference||"—"]].map(([label,value])=><div key={label}><dt style={{fontSize:10,textTransform:"uppercase",letterSpacing:".08em",fontWeight:800,color:"#88818a"}}>{label}</dt><dd style={{margin:"5px 0 0",fontSize:14,fontWeight:700,overflowWrap:"anywhere"}}>{value}</dd></div>)}</dl>
                {preview.notes&&<div style={{marginTop:20,padding:14,background:"#fff",border:"1px solid #e7e3e5",borderRadius:10}}><p style={{fontSize:10,fontWeight:800,color:"#88818a",margin:0}}>NOTES</p><p style={{fontSize:13,whiteSpace:"pre-wrap",margin:"7px 0 0"}}>{preview.notes}</p></div>}
                <button type="button" onClick={()=>openPayment(preview)} style={{marginTop:24,width:"100%",border:0,borderRadius:9,background:"#9f1d35",color:"#fff",padding:"12px 16px",fontWeight:800,cursor:"pointer"}}>{Number(preview.amount_paid)>0?"Edit payment":"Record payment"}</button>
              </>}
            </div>
          </div>
        </section>
      </>}
      {selected&&<div role="presentation" onClick={()=>setSelected(null)} style={{position:"fixed",inset:0,background:"rgba(25,20,23,.45)",zIndex:50,display:"flex",justifyContent:"flex-end"}}><aside role="dialog" aria-modal="true" aria-label="Record loan payment" onClick={e=>e.stopPropagation()} style={{background:"#fff",height:"100%",width:"min(100%,440px)",padding:24,overflowY:"auto",boxShadow:"-15px 0 40px rgba(0,0,0,.12)"}}><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:20}}><div><p style={{fontSize:10,letterSpacing:".14em",fontWeight:800,color:"#9f1d35",margin:"0 0 6px"}}>INSTALMENT {selected.installment_number}</p><h2 style={{fontSize:22,margin:0}}>Record payment</h2></div><button aria-label="Close" onClick={()=>setSelected(null)} style={{border:0,background:"transparent",cursor:"pointer"}}><X size={20}/></button></div><p style={{fontSize:13,color:"#77717a"}}>Due {dateLabel(selected.due_date)} · Scheduled {money(selected.scheduled_amount)}</p><form onSubmit={savePayment} style={{display:"grid",gap:14}}><label style={{display:"grid",gap:6,fontSize:12,fontWeight:700}}>Actual amount paid (UGX)<input required type="number" min="0" step="1" value={amount} onChange={e=>setAmount(e.target.value)} style={{border:"1px solid #ded9dc",borderRadius:8,padding:12,fontSize:14}}/></label><label style={{display:"grid",gap:6,fontSize:12,fontWeight:700}}>Payment date<input required type="date" value={paidDate} onChange={e=>setPaidDate(e.target.value)} style={{border:"1px solid #ded9dc",borderRadius:8,padding:12,fontSize:14}}/></label><label style={{display:"grid",gap:6,fontSize:12,fontWeight:700}}>Bank reference (optional)<input value={reference} onChange={e=>setReference(e.target.value)} maxLength={160} style={{border:"1px solid #ded9dc",borderRadius:8,padding:12,fontSize:14}}/></label><p style={{fontSize:12,lineHeight:1.5,color:"#77717a",margin:0}}>This records payment status only. It does not yet create journal entries or post interest/principal to the general ledger.</p><div style={{display:"flex",gap:10,marginTop:8}}><button type="button" onClick={()=>setSelected(null)} style={{flex:1,border:"1px solid #ded9dc",borderRadius:8,padding:12,background:"#fff",fontWeight:700,cursor:"pointer"}}>Cancel</button><button disabled={saving} style={{flex:1,border:0,borderRadius:8,padding:12,background:"#9f1d35",color:"#fff",fontWeight:800,cursor:"pointer"}}>{saving?"Saving…":"Save payment"}</button></div></form></aside></div>}
    </div>
  </main>;
}
