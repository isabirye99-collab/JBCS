"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, ClipboardList, CreditCard, FileBarChart, LoaderCircle, Package, Plus, ReceiptText, RefreshCw, Wallet } from "lucide-react";
import ClinicBrandLogo from "@/components/clinic/ClinicBrandLogo";
import ClinicLogoutButton from "@/components/clinic/ClinicLogoutButton";
import "../clinic.css";

type Expense = { id:string; expense_date:string; category:string; description:string; amount:number|string; currency:string; payment_method?:string|null; reference?:string|null; notes?:string|null };
type Charge = { id:string; description:string; quantity:number|string; unit_price:number|string; currency:string; status?:string };
type Receipt = { id:string; amount:number|string; currency:string };
type Tx = { id:string; transaction_type:string; quantity:number|string; currency:string; cost_price_snapshot?:number|string|null };
type FormData = { expense_date:string; category:string; description:string; amount:string; currency:string; payment_method:string; reference:string; notes:string };
const today=()=>new Date().toLocaleDateString("en-CA");
const monthStart=()=>{const d=new Date();d.setDate(1);return d.toLocaleDateString("en-CA")};
const num=(v:unknown)=>Number(v||0);
const money=(n:number,c="UGX")=>new Intl.NumberFormat("en-UG",{style:"currency",currency:c,maximumFractionDigits:0}).format(n||0);
const blank=():FormData=>({expense_date:today(),category:"",description:"",amount:"",currency:"UGX",payment_method:"cash",reference:"",notes:""});

export default function ClinicFinancePage(){
 const [from,setFrom]=useState(monthStart()),[to,setTo]=useState(today());
 const [expenses,setExpenses]=useState<Expense[]>([]),[charges,setCharges]=useState<Charge[]>([]),[receipts,setReceipts]=useState<Receipt[]>([]),[tx,setTx]=useState<Tx[]>([]);
 const [form,setForm]=useState<FormData>(blank()),[showForm,setShowForm]=useState(false),[view,setView]=useState("overview");
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const load=useCallback(async()=>{
  setLoading(true);setError("");
  try{
   const p=new URLSearchParams();if(from)p.set("from",from);if(to)p.set("to",to);
   const [er,rr]=await Promise.all([fetch("/api/clinic/expenses?"+p,{cache:"no-store"}),fetch("/api/clinic/financial-reports?"+p,{cache:"no-store"})]);
   const e=await er.json().catch(()=>({})),r=await rr.json().catch(()=>({}));
   if(!er.ok)throw Error(e.error||"Could not load expenses.");
   setExpenses(Array.isArray(e.expenses)?e.expenses:[]);
   if(!rr.ok)throw Error(r.error||"Could not load financial report data.");
   setCharges(Array.isArray(r.charges)?r.charges:[]);
   setReceipts(Array.isArray(r.receipts)?r.receipts:[]);setTx(Array.isArray(r.transactions)?r.transactions:[]);
  }catch(e){setError(e instanceof Error?e.message:"Financial records could not be loaded.");}finally{setLoading(false)}
 },[from,to]);
 useEffect(()=>{void load()},[load]);
 useEffect(()=>{
  const syncViewFromHash=()=>{
   const hash=window.location.hash;
   if(hash==="#expenses")setView("expenses");
   else if(hash==="#profit-loss")setView("profit-loss");
   else if(hash==="#overview")setView("overview");
  };
  syncViewFromHash();
  window.addEventListener("hashchange",syncViewFromHash);
  return ()=>window.removeEventListener("hashchange",syncViewFromHash);
 },[]);
 const totals=useMemo(()=>{
  const ugx=(rows:Array<{currency?:string}>,fn:(x:any)=>number)=>rows.filter(x=>(x.currency||"UGX")==="UGX").reduce((s,x)=>s+fn(x),0);
  const revenue=ugx(charges.filter(x=>!["cancelled","void","reversed"].includes(String(x.status||"").toLowerCase())),x=>num(x.quantity)*num(x.unit_price));
  const collected=ugx(receipts,x=>num(x.amount)),expenseTotal=ugx(expenses,x=>num(x.amount));
  const medicineCost=ugx(tx.filter(x=>x.transaction_type==="dispense"),x=>num(x.quantity)*num(x.cost_price_snapshot));
  return {revenue,collected,expenseTotal,medicineCost,result:revenue-expenseTotal-medicineCost};
 },[charges,receipts,expenses,tx]);
 async function saveExpense(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault();setSaving(true);setError("");setNotice("");
  try{
   const r=await fetch("/api/clinic/expenses",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...form,amount:Number(form.amount)})});
   const data=await r.json().catch(()=>({}));if(!r.ok)throw Error(data.error||"Could not save expense.");
   setForm(blank());setShowForm(false);setNotice("Expense recorded successfully.");await load();
  }catch(e){setError(e instanceof Error?e.message:"Could not save expense.");}finally{setSaving(false)}
 }
 const nav=(label:string,href:string,glyph:string,active=false)=><Link key={label} className={"clinic-nav-item"+(active?" active":"")} href={href}><span className="clinic-nav-glyph">{glyph}</span><span>{label}</span></Link>;
 const choose=(v:string)=>{setView(v);if(typeof window!=="undefined")window.history.replaceState(null,"",v==="overview"?"/clinic/finance":"/clinic/finance#"+v)};
 return <div className="clinic-app">
  <aside className="clinic-sidebar"><Link className="clinic-brand clinic-brand-link" href="/clinic" aria-label="Johnpaul Medical Center home"><ClinicBrandLogo className="clinic-brand-full-logo"/></Link>
   <nav className="clinic-nav" aria-label="Clinic navigation">
    {nav("Overview","/clinic","◫")}{nav("Patients","/clinic/patients","♙")}{nav("Appointments","/clinic/appointments","▦")}{nav("Consultations","/clinic/consultations","✚")}{nav("Laboratory","/clinic/laboratory","⚗")}
    <details className="clinic-nav-group"><summary className="clinic-nav-item"><span className="clinic-nav-glyph">✚</span><span>Pharmacy</span><span className="clinic-nav-chevron">⌄</span></summary><div className="clinic-nav-submenu"><Link href="/clinic/pharmacy#catalogue">Medical Catalogue</Link><Link href="/clinic/pharmacy#stock">Stock Management</Link></div></details>
    <details className="clinic-nav-group" open><summary className="clinic-nav-item active"><span className="clinic-nav-glyph">¤</span><span>Finance</span><span className="clinic-nav-chevron">⌄</span></summary><div className="clinic-nav-submenu"><Link href="/clinic/billing#patient-charges">Patient Charges</Link><Link href="/clinic/billing#receipt-register">Receipt Register</Link><Link href="/clinic/pharmacy#stock">Medicine Stock Receipts</Link><Link href="/clinic/finance#expenses">Expenses</Link><Link href="/clinic/finance#profit-loss">Profit &amp; Loss</Link><Link href="/clinic/reports">Financial Reports</Link></div></details>
    {nav("Reports","/clinic/reports","▤")}{nav("Settings","/clinic/settings","⚙")}
   </nav><div className="clinic-sidebar-bottom"><div className="clinic-secure-icon">✓</div><div><strong>Financial audit trail</strong><small>Clinic workspace only</small></div></div><ClinicLogoutButton/>
  </aside>
  <section className="clinic-main"><header className="clinic-topbar"><div className="clinic-breadcrumb"><span>Clinic</span><b>/</b><strong>Finance</strong></div><div className="clinic-profile"><div><strong>Johnpaul Medical Center</strong><small>Clinic operations</small></div></div></header>
   <main className="clinic-content">
    <div className="clinic-page-heading"><div><p className="clinic-eyebrow">FINANCIAL OPERATIONS</p><h1>Finance</h1><p>Track patient charges, receipts, medicine costs and operating expenses.</p></div><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button className="clinic-secondary-button" type="button" onClick={()=>void load()} disabled={loading}><RefreshCw size={14} style={{display:"inline",marginRight:5}}/>Refresh</button><button className="clinic-primary-button" type="button" onClick={()=>{choose("expenses");setShowForm(true)}}><Plus size={14} style={{display:"inline",marginRight:5}}/>Record expense</button></div></div>
    <section className="clinic-panel" style={{marginBottom:16}}><div className="clinic-panel-heading"><div><h2><CalendarDays size={15} style={{display:"inline",marginRight:6}}/>Reporting period</h2><p>Filters the registers and financial summary.</p></div></div><div style={{display:"flex",gap:12,alignItems:"end",flexWrap:"wrap"}}><label className="clinic-field-label">From<input type="date" value={from} max={to||undefined} onChange={e=>setFrom(e.target.value)} className="clinic-form-input"/></label><label className="clinic-field-label">To<input type="date" value={to} min={from||undefined} onChange={e=>setTo(e.target.value)} className="clinic-form-input"/></label><button className="clinic-secondary-button" type="button" onClick={()=>{setFrom(monthStart());setTo(today())}}>This month</button><button className="clinic-secondary-button" type="button" onClick={()=>{setFrom("");setTo("")}}>All dates</button>{loading&&<span style={{fontSize:12}}><LoaderCircle size={14} className="clinic-logout-spinner" style={{display:"inline",marginRight:5}}/>Loading…</span>}</div></section>
    {error&&<div role="alert" style={{padding:12,marginBottom:12,background:"#fff0f1",color:"#9b1826",borderRadius:8}}>{error}</div>}{notice&&<div role="status" style={{padding:12,marginBottom:12,background:"#eaf7ef",color:"#17683d",borderRadius:8}}>{notice}</div>}
    <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:15}}>{[["overview","Overview"],["expenses","Expenses register"],["profit-loss","Profit & Loss"]].map(([v,l])=><button key={v} className={view===v?"clinic-primary-button":"clinic-secondary-button"} type="button" onClick={()=>choose(v)}>{l}</button>)}</div>
    {view==="overview"&&<><div className="clinic-metric-grid">{[
     ["Patient charges",money(totals.revenue),"Charges in selected period",ClipboardList],
     ["Receipts collected",money(totals.collected),"Actual payments received",ReceiptText],
     ["Operating expenses",money(totals.expenseTotal),"Recorded operating costs",CreditCard],
     ["Estimated medicine cost",money(totals.medicineCost),"Dispensed quantity × cost snapshot",Package]
    ].map(([title,value,desc,Icon]:any)=><article key={title} className="clinic-metric-card"><div className="clinic-metric-top"><span className="clinic-metric-icon"><Icon size={18}/></span></div><span className="clinic-metric-label">{title}</span><strong className="clinic-metric-value">{value}</strong><p>{desc}</p></article>)}</div>
    <div className="clinic-dashboard-grid"><section className="clinic-panel"><div className="clinic-panel-heading"><div><h2>Recent expenses</h2><p>Most recent entries in this period.</p></div><button className="clinic-text-button" onClick={()=>choose("expenses")}>View register <ArrowRight size={13} style={{display:"inline"}}/></button></div>{expenses.length===0?<div className="clinic-empty-state"><div className="clinic-empty-icon"><CreditCard size={20}/></div><strong>No expenses recorded</strong><p>Record rent, salaries, utilities, supplies or other costs.</p><button className="clinic-primary-button" onClick={()=>{choose("expenses");setShowForm(true)}}>Record expense</button></div>:<div className="clinic-table-wrap"><table className="clinic-data-table"><thead><tr><th>Date</th><th>Expense</th><th>Amount</th></tr></thead><tbody>{expenses.slice(0,6).map(x=><tr key={x.id}><td>{x.expense_date}</td><td><strong>{x.category}</strong><span className="clinic-table-subtext">{x.description}</span></td><td>{money(num(x.amount),x.currency||"UGX")}</td></tr>)}</tbody></table></div>}</section>
    <section className="clinic-panel"><div className="clinic-panel-heading"><div><h2>Financial registers</h2><p>Open the underlying operational records.</p></div><FileBarChart size={18}/></div><div className="clinic-module-list">{[
     ["/clinic/billing#patient-charges","Patient charges","Charges and outstanding balances",ClipboardList],
     ["/clinic/billing#receipt-register","Receipt register","Payments actually received",ReceiptText],
     ["/clinic/pharmacy#stock","Medicine stock","Stock levels and movements",Package],
     ["/clinic/reports","Financial reports","Collections and operations",Wallet]
    ].map(([href,title,desc,Icon]:any)=><Link key={href} className="clinic-module-row" href={href}><span className="clinic-module-icon"><Icon size={17}/></span><span className="clinic-module-text"><strong>{title}</strong><small>{desc}</small></span><ArrowRight className="clinic-module-arrow" size={16}/></Link>)}</div></section></div></>}
    {view==="expenses"&&<section className="clinic-panel" id="expenses"><div className="clinic-panel-heading"><div><h2>Expenses register</h2><p>Record and review clinic operating costs.</p></div><button className="clinic-primary-button" type="button" onClick={()=>setShowForm(v=>!v)}><Plus size={14} style={{display:"inline",marginRight:5}}/>{showForm?"Close form":"Record expense"}</button></div>
     {showForm&&<form onSubmit={saveExpense} style={{padding:16,marginBottom:18,border:"1px solid var(--c-line)",borderRadius:10,background:"#fff"}}><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:13}}>
      <label className="clinic-field-label">Expense date<input required type="date" value={form.expense_date} onChange={e=>setForm({...form,expense_date:e.target.value})} className="clinic-form-input"/></label>
      <label className="clinic-field-label">Category<input required maxLength={80} placeholder="Rent, salaries, utilities…" value={form.category} onChange={e=>setForm({...form,category:e.target.value})} className="clinic-form-input"/></label>
      <label className="clinic-field-label">Description<input required maxLength={240} placeholder="What was paid for?" value={form.description} onChange={e=>setForm({...form,description:e.target.value})} className="clinic-form-input"/></label>
      <label className="clinic-field-label">Amount<input required type="number" min="0.01" step="0.01" value={form.amount} onChange={e=>setForm({...form,amount:e.target.value})} className="clinic-form-input"/></label>
      <label className="clinic-field-label">Currency<select value={form.currency} onChange={e=>setForm({...form,currency:e.target.value})} className="clinic-form-input">{["UGX","USD","KES","TZS","EUR","GBP"].map(c=><option key={c}>{c}</option>)}</select></label>
      <label className="clinic-field-label">Payment method<select value={form.payment_method} onChange={e=>setForm({...form,payment_method:e.target.value})} className="clinic-form-input">{[["cash","Cash"],["mobile_money","Mobile Money"],["bank_transfer","Bank transfer"],["card","Card"],["other","Other"]].map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label>
      <label className="clinic-field-label">Reference (optional)<input maxLength={120} value={form.reference} onChange={e=>setForm({...form,reference:e.target.value})} className="clinic-form-input"/></label>
      <label className="clinic-field-label">Notes (optional)<input maxLength={1000} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} className="clinic-form-input"/></label>
     </div><div style={{display:"flex",gap:9,justifyContent:"flex-end",marginTop:15}}><button type="button" className="clinic-secondary-button" onClick={()=>setShowForm(false)}>Cancel</button><button type="submit" className="clinic-primary-button" disabled={saving}>{saving?"Saving…":"Save expense"}</button></div></form>}
     <div className="clinic-table-wrap"><table className="clinic-data-table"><thead><tr><th>Date</th><th>Category / description</th><th>Payment</th><th>Reference</th><th>Amount</th></tr></thead><tbody>{expenses.map(x=><tr key={x.id}><td>{x.expense_date}</td><td><strong>{x.category}</strong><span className="clinic-table-subtext">{x.description}{x.notes?" · "+x.notes:""}</span></td><td>{String(x.payment_method||"—").replaceAll("_"," ")}</td><td>{x.reference||"—"}</td><td><strong>{money(num(x.amount),x.currency||"UGX")}</strong></td></tr>)}{!loading&&expenses.length===0&&<tr><td colSpan={5} className="clinic-table-empty">No expense records found for this period.</td></tr>}</tbody></table></div>
    </section>}
    {view==="profit-loss"&&<section className="clinic-panel" id="profit-loss"><div className="clinic-panel-heading"><div><h2>Provisional Profit &amp; Loss</h2><p>{from||"All dates"} to {to||"today"}</p></div><FileBarChart size={20}/></div><div style={{padding:13,marginBottom:16,border:"1px solid #f2d6a7",background:"#fff8e9",borderRadius:8,color:"#80520e",fontSize:12,lineHeight:1.6}}>Management estimate only, not a final statutory statement. Patient charges may already include medicine sales while dispensing cost is calculated separately. Confirm that medicine charges are not duplicated before relying on the result. Summary totals include UGX only; other currencies remain visible in the registers.</div><div className="clinic-table-wrap"><table className="clinic-data-table"><thead><tr><th>Line item</th><th>Basis</th><th style={{textAlign:"right"}}>UGX</th></tr></thead><tbody>
     <tr><td><strong>Patient charges</strong></td><td>Non-cancelled charges × quantity</td><td style={{textAlign:"right"}}>{money(totals.revenue)}</td></tr><tr><td><strong>Less: estimated medicine cost</strong></td><td>Dispensed quantity × recorded cost snapshot</td><td style={{textAlign:"right"}}>{money(totals.medicineCost)}</td></tr><tr><td><strong>Less: operating expenses</strong></td><td>Expense register</td><td style={{textAlign:"right"}}>{money(totals.expenseTotal)}</td></tr><tr><td><strong>Provisional operating result</strong></td><td>Charges less estimated medicine cost and recorded expenses</td><td style={{textAlign:"right"}}><strong>{money(totals.result)}</strong></td></tr><tr><td><strong>Receipts collected (memo)</strong></td><td>Cash received; not added to charges again</td><td style={{textAlign:"right"}}>{money(totals.collected)}</td></tr>
    </tbody></table></div><p className="clinic-muted-note">Excludes unrecorded supplier invoices, payroll accruals, depreciation, taxes and other missing costs. Does not change the separate JBCS Finance application.</p></section>}
    <p className="clinic-muted-note">Patient charges and receipts remain separate so a receipt is not counted as new income. Expense records are saved to this clinic workspace only.</p>
   </main>
  </section>
 </div>;
}
