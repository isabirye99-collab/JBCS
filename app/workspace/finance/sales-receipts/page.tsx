"use client";

import FinanceSidebar from "@/components/finance/FinanceSidebar";

import Link from "next/link";
import { LayoutDashboard, UsersRound, Package, FileText, FilePlus2, Receipt, CreditCard, Search, RefreshCw, Printer, ArrowLeft, CheckCircle2, Wallet, FileBarChart, Settings, Plus, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";

const today = () => { const date = new Date(); date.setMinutes(date.getMinutes() - date.getTimezoneOffset()); return date.toISOString().slice(0, 10); };

type ReceiptCustomer = { id: string; name: string; email?: string | null; phone?: string | null; address?: string | null };
type DirectReceiptItem = { description: string; quantity: string; unit_price: string; tax_rate: string };
type DirectReceipt = {
  id: string; receipt_number: string; contact_id?: string | null; sale_date: string; currency: string;
  subtotal: number | string; tax_amount: number | string; total: number | string; payment_method: string;
  payment_reference?: string | null; notes?: string | null;
  business_contacts?: ReceiptCustomer | null;
  sales_receipt_items?: { id: string; description: string; quantity: number | string; unit_price: number | string; tax_rate: number | string; line_total: number | string }[];
};
const navigation = [
  { label: "Dashboard", href: "/workspace/finance", icon: LayoutDashboard },
  { label: "Customers", href: "/workspace/finance/customers", icon: UsersRound },
  { label: "Products & Services", href: "/workspace/finance/items", icon: Package },
  { label: "Invoices", href: "/workspace/finance/invoices", icon: FileText },
  { label: "Quotes", href: "/workspace/finance/quotes", icon: FilePlus2 },
  { label: "Sales Receipts", href: "/workspace/finance/sales-receipts", icon: Receipt },
  { label: "Payments", href: "/workspace/finance/payments", icon: CreditCard },
  { label: "Expenses", href: "/workspace/finance/expenses", icon: Wallet },
  { label: "Supplier Payments", href: "/workspace/finance/supplier-payments", icon: CreditCard },
  { label: "Owner's Income & Commissions", href: "/workspace/finance/owner-income", icon: Wallet },
  { label: "Reports", href: "/workspace/finance/reports", icon: FileBarChart },
  { label: "Settings", href: "/workspace/settings", icon: Settings },
];
function money(value: unknown, currency = "UGX") { const amount = Number(value ?? 0); try { return new Intl.NumberFormat("en-UG", { style: "currency", currency, maximumFractionDigits: currency === "UGX" ? 0 : 2 }).format(Number.isFinite(amount) ? amount : 0); } catch { return `${currency} ${Number.isFinite(amount) ? amount.toLocaleString() : "0"}`; } }
function methodLabel(value?: string | null) { return ({ cash: "Cash", bank_transfer: "Bank transfer", mobile_money: "Mobile money", card: "Card", cheque: "Cheque", other: "Other" } as Record<string, string>)[value || ""] || value || "—"; }
function ReceiptsContent() {
  const [directReceipts, setDirectReceipts] = useState<DirectReceipt[]>([]);
  const [customers, setCustomers] = useState<ReceiptCustomer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [directFormOpen, setDirectFormOpen] = useState(false);
  const [directBusy, setDirectBusy] = useState(false);
  const [ledgerBusy, setLedgerBusy] = useState(false);
  const [selectedDirectId, setSelectedDirectId] = useState("");
  const [editingDirectId, setEditingDirectId] = useState("");
  const [editDirectCustomerId, setEditDirectCustomerId] = useState("");
  const [editDirectDate, setEditDirectDate] = useState("");
  const [editDirectMethod, setEditDirectMethod] = useState("cash");
  const [editDirectReference, setEditDirectReference] = useState("");
  const [editDirectNotes, setEditDirectNotes] = useState("");
  const [directCustomerId, setDirectCustomerId] = useState("");
  const [directDate, setDirectDate] = useState(today());
  const [directCurrency, setDirectCurrency] = useState("UGX");
  const [directMethod, setDirectMethod] = useState("cash");
  const [directReference, setDirectReference] = useState("");
  const [directNotes, setDirectNotes] = useState("");
  const [directLines, setDirectLines] = useState<DirectReceiptItem[]>([{ description: "", quantity: "1", unit_price: "", tax_rate: "0" }]);
  const load = useCallback(async () => { setLoading(true); setError(""); try {
    const [directRes, customerRes] = await Promise.all([
      fetch("/api/saas/sales-receipts", { cache: "no-store" }),
      fetch("/api/saas/customers", { cache: "no-store" }),
    ]);
    const [directData, customerData] = await Promise.all([directRes.json(), customerRes.json()]);
    if (!directRes.ok) throw new Error(directData.error || "Could not load direct sales receipts.");
    if (!customerRes.ok) throw new Error(customerData.error || "Could not load customers.");
    setDirectReceipts(Array.isArray(directData.receipts) ? directData.receipts : []);
    setCustomers(Array.isArray(customerData.customers) ? customerData.customers : []);
  } catch (e) { setError(e instanceof Error ? e.message : "Unable to load receipts."); } finally { setLoading(false); } }, []);
  useEffect(() => { void load(); }, [load]);
  const filtered = useMemo(() => { const q = search.trim().toLowerCase(); return directReceipts.filter((r) => !q || r.receipt_number.toLowerCase().includes(q) || (r.payment_reference || "").toLowerCase().includes(q) || (r.business_contacts?.name || "").toLowerCase().includes(q)); }, [directReceipts, search]);
  const selectedDirect = directReceipts.find((r) => r.id === selectedDirectId) || null;
  const directSubtotal = directLines.reduce((sum, item) => sum + Math.max(0, Number(item.quantity) || 0) * Math.max(0, Number(item.unit_price) || 0), 0);
  const directTax = directLines.reduce((sum, item) => sum + Math.max(0, Number(item.quantity) || 0) * Math.max(0, Number(item.unit_price) || 0) * Math.min(100, Math.max(0, Number(item.tax_rate) || 0)) / 100, 0);
  const directTotal = directSubtotal + directTax;
  function startEditDirectReceipt(receipt: DirectReceipt) {
    setEditingDirectId(receipt.id); setEditDirectCustomerId(receipt.contact_id || "");
    setEditDirectDate(receipt.sale_date); setEditDirectMethod(receipt.payment_method || "cash");
    setEditDirectReference(receipt.payment_reference || ""); setEditDirectNotes(receipt.notes || "");
    setError(""); setNotice("");
  }
  async function saveDirectReceiptDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!editingDirectId) return;
    if (!editDirectDate || editDirectDate > today()) { setError("Sale date cannot be in the future."); return; }
    setDirectBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/saas/sales-receipts", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        id: editingDirectId, contact_id: editDirectCustomerId || null, sale_date: editDirectDate,
        payment_method: editDirectMethod, payment_reference: editDirectReference, notes: editDirectNotes,
      }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update receipt details.");
      setNotice("Receipt details updated. Its amount, currency and sale lines were preserved.");
      const id = editingDirectId; setEditingDirectId(""); await load(); setSelectedDirectId(id);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not update receipt details."); }
    finally { setDirectBusy(false); }
  }
  async function postDirectSaleToLedger(receipt: DirectReceipt) {
    const debitCode = window.prompt("Enter the debit account code from the Chart of Accounts matching where this sale payment was received (cash, bank or mobile money).");
    if (!debitCode?.trim()) return;
    const creditCode = window.prompt("Enter the credit account code for the sale revenue. Confirm the correct revenue account and currency before posting.");
    if (!creditCode?.trim()) return;
    if (!window.confirm(`Post direct sales receipt ${receipt.receipt_number} for ${money(receipt.total, receipt.currency)} to the general ledger using debit ${debitCode.trim()} and credit ${creditCode.trim()}? This does not change the receipt or its items.`)) return;
    setLedgerBusy(true); setNotice("");
    try {
      const response = await fetch("/api/saas/accounting/post-source", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source_type: "sales_receipts", source_id: receipt.id, debit_account_code: debitCode.trim(), credit_account_code: creditCode.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Direct sales receipt could not be posted.");
      setNotice(data.result?.already_posted ? "This direct sales receipt is already linked to the general ledger." : "Direct sales receipt posted to the general ledger.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Direct sales receipt could not be posted.");
    } finally {
      setLedgerBusy(false);
    }
  }

  async function saveDirectReceipt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setNotice("");
    if (!directDate || directDate > today()) { setError("Sale date cannot be in the future."); return; }
    const validItems = directLines.filter((item) => item.description.trim());
    if (!validItems.length) { setError("Add at least one description for the direct sale."); return; }
    if (validItems.some((item) => !Number.isFinite(Number(item.quantity)) || Number(item.quantity) <= 0 || !Number.isFinite(Number(item.unit_price)) || Number(item.unit_price) < 0 || !Number.isFinite(Number(item.tax_rate)) || Number(item.tax_rate) < 0 || Number(item.tax_rate) > 100)) { setError("Check every direct sale line quantity, price and tax rate."); return; }
    setDirectBusy(true);
    try {
      const response = await fetch("/api/saas/sales-receipts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        contact_id: directCustomerId || null, sale_date: directDate, currency: directCurrency, payment_method: directMethod,
        payment_reference: directReference, notes: directNotes,
        items: validItems.map((item) => ({ description: item.description.trim(), quantity: Number(item.quantity), unit_price: Number(item.unit_price), tax_rate: Number(item.tax_rate || 0) })),
      }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not record the direct sales receipt.");
      setNotice(`Direct sales receipt ${data.receipt.receipt_number} recorded.`);
      setDirectFormOpen(false); setDirectCustomerId(""); setDirectDate(today()); setDirectCurrency("UGX"); setDirectMethod("cash"); setDirectReference(""); setDirectNotes(""); setDirectLines([{ description: "", quantity: "1", unit_price: "", tax_rate: "0" }]);
      await load(); if (data.receipt?.id) setSelectedDirectId(data.receipt.id);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not record the direct sales receipt."); }
    finally { setDirectBusy(false); }
  }
  return <div className="min-h-screen bg-[#F7F8FA] text-slate-900">
    <FinanceSidebar activeHref="/workspace/finance/sales-receipts" />
    <main className="jbcs-sales-receipts-page min-w-0 px-4 py-5 sm:px-6 lg:px-8 md:ml-[264px] jbcs-finance-consistent-main">
      <div className="mx-auto max-w-[1440px] space-y-6"><div className="jbcs-module-banner print:hidden flex flex-wrap items-end justify-between gap-4"><div><Link href="/workspace/finance" className="text-sm font-semibold text-slate-500 hover:text-[#F3192D]">← Finance overview</Link><div className="mt-4 flex items-center gap-3"><div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl border border-rose-100 bg-white p-1.5 shadow-sm"><img src="/johden-logo.svg" alt="Johden" className="h-full w-full object-contain" /></div><div><p className="text-xs font-bold uppercase tracking-[.18em] text-[#F3192D]">Johden Business Suite</p><h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Sales Receipts</h1></div></div><p className="mt-2 max-w-2xl text-sm text-slate-500">Create direct sales receipts separately from invoice-payment receipts. Use the lower register for receipts generated from invoice payments.</p></div><div className="flex flex-wrap gap-2"><Link href="/workspace/finance/payments" className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700"><ArrowLeft size={15} className="mr-1 inline"/>Payments</Link><button onClick={() => void load()} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700"><RefreshCw size={15} className="mr-1 inline"/>Refresh</button></div></div>
      {error && <div role="alert" className="print:hidden rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}
      {notice && <div role="status" className="print:hidden rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}
      <section className="jbcs-direct-receipts-panel direct-sales-section overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 sm:p-5"><div><p className="text-xs font-bold uppercase tracking-widest text-[#F3192D]">DIRECT SALES</p><h2 className="mt-1 text-lg font-bold">Sales receipts</h2><p className="mt-1 text-sm text-slate-500">Record a sale paid directly, without creating an invoice or invoice payment.</p></div><button type="button" onClick={() => setDirectFormOpen(true)} className="rounded-xl bg-[#F3192D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#CF1022]"><Plus size={15} className="mr-1 inline"/>New sales receipt</button></div>
        <div className="border-b border-slate-100 px-4 pb-4">
          <div className="relative max-w-xl">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search sales receipt, customer or reference" className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#F3192D]" />
          </div>
        </div>
        <div className="grid gap-0 xl:grid-cols-[minmax(0,1fr)_minmax(320px,0.8fr)]">
          <div className="direct-sales-register max-h-[360px] overflow-y-auto divide-y divide-slate-100">{loading ? <p className="p-6 text-sm text-slate-500">Loading direct sales…</p> : filtered.length === 0 ? <p className="p-6 text-sm text-slate-500">{search.trim() ? "No sales receipts match your search." : "No direct sales receipts recorded yet."}</p> : filtered.map((r) => <button type="button" key={r.id} onClick={() => setSelectedDirectId(r.id)} className={`block w-full p-4 text-left hover:bg-slate-50 ${selectedDirectId === r.id ? "bg-rose-50" : ""}`}><div className="flex items-start justify-between gap-3"><div><p className="font-bold">{r.receipt_number}</p><p className="mt-1 text-sm text-slate-600">{r.business_contacts?.name || "Walk-in customer"}</p><p className="mt-1 text-xs text-slate-400">{r.sale_date}</p></div><strong>{money(r.total,r.currency || "UGX")}</strong></div></button>)}</div>
          <div className="border-t border-slate-100 p-4 sm:p-5 xl:border-l xl:border-t-0">{selectedDirect ? <div className="direct-sales-print"><div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4"><div><img src="/johden-logo.svg" alt="Johden Business Consultancy Services" className="mb-3 h-10 max-w-[200px] object-contain object-left"/><p className="text-xs font-bold uppercase tracking-widest text-[#F3192D]">Direct sales receipt</p><h3 className="mt-1 text-xl font-bold">{selectedDirect.receipt_number}</h3><p className="mt-1 text-xs text-slate-500">Date: {selectedDirect.sale_date}</p></div><div className="print:hidden flex flex-wrap gap-2"><button type="button" onClick={() => startEditDirectReceipt(selectedDirect)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold">Edit details</button><button type="button" disabled={ledgerBusy} onClick={() => void postDirectSaleToLedger(selectedDirect)} className="rounded-lg border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-800 disabled:opacity-50">{ledgerBusy ? "Posting…" : "Post to ledger"}</button><button type="button" onClick={() => { const oldTitle=document.title; document.title=[selectedDirect.receipt_number || "Sales-Receipt", selectedDirect.business_contacts?.name || "Walk-in-Customer", selectedDirect.sales_receipt_items?.[0]?.description || "Direct-Sale", "JBCS-Receipt"].join(" - ").replace(/[^a-zA-Z0-9 _-]/g,"").replace(/\s+/g,"-").slice(0,140); window.print(); window.setTimeout(() => { document.title=oldTitle; },1500); }} className="rounded-lg bg-[#F3192D] px-3 py-2 text-sm font-semibold text-white"><Printer size={14} className="mr-1 inline"/>Print / PDF</button></div></div><div className="mt-4"><p className="text-xs uppercase tracking-wide text-slate-400">Customer</p><p className="mt-1 font-semibold">{selectedDirect.business_contacts?.name || "Walk-in customer"}</p></div><table className="mt-5 w-full text-sm"><thead><tr className="border-b border-slate-200 text-left text-xs text-slate-500"><th className="py-2">Description</th><th className="py-2 text-right">Qty</th><th className="py-2 text-right">Amount</th></tr></thead><tbody>{(selectedDirect.sales_receipt_items || []).map((item) => <tr key={item.id} className="border-b border-slate-100"><td className="py-2">{item.description}<span className="block text-xs text-slate-400">Tax {Number(item.tax_rate || 0)}%</span></td><td className="py-2 text-right">{Number(item.quantity).toLocaleString()}</td><td className="py-2 text-right">{money(item.line_total,selectedDirect.currency || "UGX")}</td></tr>)}</tbody></table><div className="ml-auto mt-4 max-w-xs space-y-2 text-sm"><div className="flex justify-between"><span>Subtotal</span><strong>{money(selectedDirect.subtotal,selectedDirect.currency || "UGX")}</strong></div><div className="flex justify-between"><span>Tax</span><strong>{money(selectedDirect.tax_amount,selectedDirect.currency || "UGX")}</strong></div><div className="flex justify-between border-t border-slate-200 pt-2 text-base"><span>Total paid</span><strong>{money(selectedDirect.total,selectedDirect.currency || "UGX")}</strong></div></div><p className="mt-4 text-sm text-slate-600">Payment method: {methodLabel(selectedDirect.payment_method)}</p>{selectedDirect.payment_reference && <p className="mt-1 text-sm text-slate-600">Reference: {selectedDirect.payment_reference}</p>}{selectedDirect.notes && <p className="mt-3 whitespace-pre-wrap text-sm text-slate-600">{selectedDirect.notes}</p>}<p className="mt-8 border-t border-dashed border-slate-300 pt-4 text-center text-sm font-semibold">Thank you for your business.</p></div> : <div className="py-10 text-center text-sm text-slate-500">Select a direct sales receipt to preview and print it.</div>}</div>
        </div>
      </section>
      {editingDirectId && <div className="print:hidden fixed inset-0 z-50 flex justify-end overflow-y-auto bg-slate-950/45" role="dialog" aria-modal="true" aria-labelledby="edit-direct-receipt-title" onMouseDown={e=>{if(e.target===e.currentTarget)setEditingDirectId("");}}><section className="min-h-screen w-full max-w-xl bg-white p-5 shadow-2xl sm:p-7"><div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4"><div><p className="text-xs font-bold uppercase tracking-widest text-[#F3192D]">SALES RECEIPT</p><h2 id="edit-direct-receipt-title" className="mt-1 text-xl font-bold">Edit receipt details</h2><p className="mt-1 text-sm text-slate-500">Amount, currency and issued sale lines remain unchanged.</p></div><button type="button" onClick={()=>setEditingDirectId("")} className="rounded-lg border border-slate-200 px-3 py-2 text-sm">Close</button></div><form onSubmit={saveDirectReceiptDetails} className="mt-5 space-y-4"><label className="block text-sm font-semibold">Customer<select value={editDirectCustomerId} onChange={e=>setEditDirectCustomerId(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-200 p-3 text-sm font-normal"><option value="">Walk-in customer</option>{customers.map(customer=><option key={customer.id} value={customer.id}>{customer.name}</option>)}</select></label><label className="block text-sm font-semibold">Sale date<input required type="date" max={today()} value={editDirectDate} onChange={e=>setEditDirectDate(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-200 p-3 text-sm font-normal"/></label><label className="block text-sm font-semibold">Payment method<select value={editDirectMethod} onChange={e=>setEditDirectMethod(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-200 p-3 text-sm font-normal">{["cash","bank_transfer","mobile_money","card","cheque","other"].map(method=><option key={method} value={method}>{methodLabel(method)}</option>)}</select></label><label className="block text-sm font-semibold">Transaction reference<input maxLength={120} value={editDirectReference} onChange={e=>setEditDirectReference(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-200 p-3 text-sm font-normal"/></label><label className="block text-sm font-semibold">Notes<textarea maxLength={2000} rows={3} value={editDirectNotes} onChange={e=>setEditDirectNotes(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-200 p-3 text-sm font-normal"/></label><div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" onClick={()=>setEditingDirectId("")} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold">Cancel</button><button type="submit" disabled={directBusy} className="rounded-xl bg-[#F3192D] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{directBusy?"Saving…":"Save details"}</button></div></form></section></div>}
      {directFormOpen && <div className="print:hidden fixed inset-0 z-50 flex justify-end overflow-y-auto bg-slate-950/45" role="dialog" aria-modal="true" aria-labelledby="direct-sales-title" onMouseDown={(e) => { if (e.target === e.currentTarget) setDirectFormOpen(false); }}><section className="min-h-screen w-full max-w-2xl overflow-y-auto bg-white p-5 shadow-2xl sm:p-7"><div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4"><div><p className="text-xs font-bold uppercase tracking-widest text-[#F3192D]">DIRECT SALE</p><h2 id="direct-sales-title" className="mt-1 text-xl font-bold">Create sales receipt</h2><p className="mt-1 text-sm text-slate-500">This creates a standalone sale, not an invoice payment.</p></div><button type="button" onClick={() => setDirectFormOpen(false)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm"><X size={14} className="inline mr-1"/>Close</button></div>
        <form onSubmit={saveDirectReceipt} className="mt-5 space-y-5"><div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-semibold">Customer (optional)<select value={directCustomerId} onChange={(e) => setDirectCustomerId(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-200 p-3 text-sm font-normal"><option value="">Walk-in customer</option>{customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label className="text-sm font-semibold">Sale date<input required type="date" max={today()} value={directDate} onChange={(e) => setDirectDate(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-200 p-3 text-sm font-normal"/></label><label className="text-sm font-semibold">Currency<select value={directCurrency} onChange={(e) => setDirectCurrency(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-200 p-3 text-sm font-normal">{["UGX","USD","EUR","GBP","KES","TZS","RWF"].map((c) => <option key={c}>{c}</option>)}</select></label><label className="text-sm font-semibold">Payment method<select value={directMethod} onChange={(e) => setDirectMethod(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-200 p-3 text-sm font-normal">{["cash","bank_transfer","mobile_money","card","cheque","other"].map((m) => <option key={m} value={m}>{methodLabel(m)}</option>)}</select></label><label className="text-sm font-semibold sm:col-span-2">Transaction reference (optional)<input maxLength={120} value={directReference} onChange={(e) => setDirectReference(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-200 p-3 text-sm font-normal" placeholder="Bank, mobile money or card reference"/></label></div>
        <div className="space-y-3"><div className="flex items-center justify-between"><h3 className="font-bold">Sale items</h3><button type="button" onClick={() => setDirectLines((rows) => [...rows,{description:"",quantity:"1",unit_price:"",tax_rate:"0"}])} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold"><Plus size={13} className="mr-1 inline"/>Add line</button></div>{directLines.map((line,i) => <div key={i} className="grid gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-12"><label className="text-xs font-semibold sm:col-span-12">Description<input required value={line.description} onChange={(e) => setDirectLines((rows) => rows.map((row,j) => j===i ? {...row,description:e.target.value}:row))} className="mt-1 block w-full rounded-lg border border-slate-200 p-2.5 text-sm font-normal"/></label><label className="text-xs font-semibold sm:col-span-3">Quantity<input required type="number" min="0.0001" step="0.0001" value={line.quantity} onChange={(e) => setDirectLines((rows) => rows.map((row,j) => j===i ? {...row,quantity:e.target.value}:row))} className="mt-1 block w-full rounded-lg border border-slate-200 p-2.5 text-sm font-normal"/></label><label className="text-xs font-semibold sm:col-span-4">Unit price<input required type="number" min="0" step="0.01" value={line.unit_price} onChange={(e) => setDirectLines((rows) => rows.map((row,j) => j===i ? {...row,unit_price:e.target.value}:row))} className="mt-1 block w-full rounded-lg border border-slate-200 p-2.5 text-sm font-normal"/></label><label className="text-xs font-semibold sm:col-span-3">Tax %<input required type="number" min="0" max="100" step="0.01" value={line.tax_rate} onChange={(e) => setDirectLines((rows) => rows.map((row,j) => j===i ? {...row,tax_rate:e.target.value}:row))} className="mt-1 block w-full rounded-lg border border-slate-200 p-2.5 text-sm font-normal"/></label><div className="flex items-end sm:col-span-2"><button type="button" disabled={directLines.length===1} onClick={() => setDirectLines((rows) => rows.filter((_,j) => j!==i))} className="w-full rounded-lg border border-slate-200 p-2.5 text-xs disabled:opacity-30">Remove</button></div><p className="text-right text-sm font-semibold sm:col-span-12">Line total: {money((Number(line.quantity)||0)*(Number(line.unit_price)||0)*(1+(Number(line.tax_rate)||0)/100),directCurrency)}</p></div>)}</div>
        <label className="block text-sm font-semibold">Notes (optional)<textarea maxLength={2000} value={directNotes} onChange={(e) => setDirectNotes(e.target.value)} rows={2} className="mt-1 block w-full rounded-xl border border-slate-200 p-3 text-sm font-normal"/></label>
        <div className="rounded-xl bg-slate-50 p-4"><div className="flex justify-between text-sm"><span>Subtotal</span><strong>{money(directSubtotal,directCurrency)}</strong></div><div className="mt-2 flex justify-between text-sm"><span>Tax</span><strong>{money(directTax,directCurrency)}</strong></div><div className="mt-3 flex justify-between border-t border-slate-200 pt-3 text-lg"><span>Total</span><strong>{money(directTotal,directCurrency)}</strong></div></div>
        <div className="flex justify-end gap-3"><button type="button" onClick={() => setDirectFormOpen(false)} className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold">Cancel</button><button type="submit" disabled={directBusy} className="rounded-xl bg-[#F3192D] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{directBusy ? "Saving…" : "Record sales receipt"}</button></div></form></section></div>}
      </div></main><style jsx global>{`@media print {
        body { background: white !important; }
        .direct-sales-register { display: none !important; }
        .direct-sales-section { border: 0 !important; box-shadow: none !important; }
        .direct-sales-print { position: fixed !important; inset: 0 !important; width: 100% !important; max-width: none !important; padding: 18mm !important; background: white !important; }
        .direct-sales-print button { display: none !important; }
        @page { size: A4; margin: 0; }
      }`}</style>
    </div>;
}
export default function SalesReceiptsPage() { return <ReceiptsContent />; }
