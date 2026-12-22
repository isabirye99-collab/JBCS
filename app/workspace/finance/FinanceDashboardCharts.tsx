"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowRight, ChartNoAxesCombined, Clock3, Users, Wallet } from "lucide-react";

type Invoice = {
  id: string;
  amount_due?: number | string | null;
  total_amount?: number | string | null;
  total?: number | string | null;
  amount?: number | string | null;
  amount_paid?: number | string | null;
  status?: string | null;
  due_date?: string | null;
  currency?: string | null;
};
type Customer = { id: string; created_at?: string | null };
type Obligation = { id: string; currency?: string | null; outstanding_amount?: number | string | null; due_date?: string | null; status?: string | null };
type SupplierPayment = { id: string; amount?: number | string | null; currency?: string | null; payment_date?: string | null; created_at?: string | null };

const num = (v: unknown) => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(/,/g, "").trim()) : 0;
  return Number.isFinite(n) ? n : 0;
};
const amount = (i: Invoice) => {
  const explicitBalance = i.amount_due;
  if (explicitBalance !== null && explicitBalance !== undefined && explicitBalance !== "") {
    return Math.max(0, num(explicitBalance));
  }
  return Math.max(0, num(i.total_amount ?? i.total ?? i.amount) - num(i.amount_paid));
};
const status = (v?: string | null) => (v ?? "").trim().toLowerCase().replace(/[_-]+/g, " ");
const paidOrCancelled = (i: Invoice) => ["paid", "completed", "complete", "cancelled", "canceled", "void", "deleted", "draft"].includes(status(i.status));
const fmtMoney = (v: number, currency = "UGX") => {
  try { return new Intl.NumberFormat("en-UG", { style: "currency", currency, maximumFractionDigits: 0 }).format(v); }
  catch { return currency + " " + Math.round(v).toLocaleString("en-UG"); }
};
const fmtAmountGroups = (rows: { currency?: string | null; value: number }[]) => {
  const grouped = rows.reduce<Record<string, number>>((acc, row) => {
    const c = row.currency || "UGX";
    acc[c] = (acc[c] || 0) + row.value;
    return acc;
  }, {});
  return Object.entries(grouped).filter(([, v]) => v > 0).map(([c, v]) => fmtMoney(v, c)).join(" · ") || "UGX 0";
};
const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
const monthLabel = (d: Date) => new Intl.DateTimeFormat("en-UG", { month: "short" }).format(d);
const dateValue = (v?: string | null) => v ? new Date(v) : null;
const validDate = (d: Date | null): d is Date => !!d && Number.isFinite(d.getTime());

function Panel({ title, subtitle, icon: Icon, children, href }: { title: string; subtitle: string; icon: typeof Users; children: React.ReactNode; href?: string }) {
  return <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
    <div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-[#9f1d35]"><Icon size={19} /></span>
        <div><h3 className="text-base font-bold text-slate-900">{title}</h3><p className="mt-1 text-xs leading-5 text-slate-500">{subtitle}</p></div>
      </div>
      {href && <Link href={href} className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#9f1d35] hover:underline">View <ArrowRight size={13} /></Link>}
    </div>
    <div className="mt-5">{children}</div>
  </section>;
}

function AmountRows({ rows }: { rows: { label: string; count: number; amounts: { currency?: string | null; value: number }[] }[] }) {
  const maxCount = Math.max(1, ...rows.map(r => r.count));
  return <div className="space-y-4">{rows.map(row => <div key={row.label}>
    <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
      <span className="font-semibold text-slate-700">{row.label}</span>
      <span className="text-right text-slate-500">{row.count} {row.count === 1 ? "record" : "records"} · {fmtAmountGroups(row.amounts)}</span>
    </div>
    <div className="h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#9f1d35] transition-all duration-700" style={{ width: `${row.count ? Math.max(4, row.count / maxCount * 100) : 0}%` }} /></div>
  </div>)}</div>;
}

export default function FinanceDashboardCharts({ invoices, customers, obligations, supplierPayments }: { invoices: Invoice[]; customers: Customer[]; obligations: Obligation[]; supplierPayments: SupplierPayment[] }) {
  const ageing = useMemo(() => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const buckets = [
      { label: "Not yet due", min: -Infinity, max: 0, rows: [] as Invoice[] },
      { label: "1–30 days overdue", min: 1, max: 30, rows: [] as Invoice[] },
      { label: "31–60 days overdue", min: 31, max: 60, rows: [] as Invoice[] },
      { label: "61+ days overdue", min: 61, max: Infinity, rows: [] as Invoice[] },
    ];
    invoices.filter(i => !paidOrCancelled(i) && amount(i) > 0).forEach(i => {
      const due = dateValue(i.due_date);
      if (!validDate(due)) return;
      due.setHours(0, 0, 0, 0);
      const days = Math.floor((today.getTime() - due.getTime()) / 86400000);
      const bucket = buckets.find(b => days >= b.min && days <= b.max);
      if (bucket) bucket.rows.push(i);
    });
    return buckets.map(b => ({ label: b.label, count: b.rows.length, amounts: b.rows.map(i => ({ currency: i.currency || "UGX", value: amount(i) })) }));
  }, [invoices]);

  const dueObligations = useMemo(() => {
    const now = new Date(); now.setHours(0, 0, 0, 0);
    const today = now.getTime();
    const dueSoon = today + 30 * 86400000;
    const active = obligations.filter(o => num(o.outstanding_amount) > 0 && !["settled", "written off"].includes(status(o.status)));
    const buckets = [
      { label: "Overdue", rows: active.filter(o => validDate(dateValue(o.due_date)) && new Date(o.due_date as string).setHours(0,0,0,0) < today && status(o.status) !== "disputed") },
      { label: "Due in 30 days", rows: active.filter(o => { const d = dateValue(o.due_date); return validDate(d) && d.getTime() >= today && d.getTime() <= dueSoon; }) },
      { label: "Due later", rows: active.filter(o => { const d = dateValue(o.due_date); return validDate(d) && d.getTime() > dueSoon; }) },
      { label: "No due date", rows: active.filter(o => !validDate(dateValue(o.due_date))) },
    ];
    return buckets.map(b => ({ label: b.label, count: b.rows.length, amounts: b.rows.map(o => ({ currency: o.currency || "UGX", value: num(o.outstanding_amount) })) }));
  }, [obligations]);

  const customerTrend = useMemo(() => {
    const now = new Date();
    const months = Array.from({ length: 6 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - 5 + i, 1));
    const sorted = customers.map(c => dateValue(c.created_at)).filter(validDate).sort((a,b) => a.getTime()-b.getTime());
    return months.map(month => {
      const start = month.getTime(), end = new Date(month.getFullYear(), month.getMonth()+1, 1).getTime();
      const count = sorted.filter(d => d.getTime() >= start && d.getTime() < end).length;
      const cumulative = sorted.filter(d => d.getTime() < end).length;
      return { label: monthLabel(month), count, cumulative };
    });
  }, [customers]);

  const supplierTrend = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 6 }, (_, i) => {
      const month = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
      const end = new Date(month.getFullYear(), month.getMonth()+1, 1);
      const rows = supplierPayments.filter(p => { const d = dateValue(p.payment_date ?? p.created_at); return validDate(d) && d >= month && d < end; });
      return { label: monthLabel(month), count: rows.length, amounts: rows.map(p => ({ currency: p.currency || "UGX", value: num(p.amount) })) };
    });
  }, [supplierPayments]);

  const maxCustomers = Math.max(1, ...customerTrend.map(m => m.count));
  const maxPayments = Math.max(1, ...supplierTrend.map(m => m.count));
  return <div className="grid gap-6 xl:grid-cols-2">
    <Panel title="Outstanding invoice ageing" subtitle="Open invoices grouped by days past due. Amounts remain separated by currency." icon={Clock3} href="/workspace/finance/invoices">
      {ageing.some(r => r.count > 0) ? <AmountRows rows={ageing} /> : <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">No dated outstanding invoices to age yet.</p>}
    </Panel>
    <Panel title="Money owed by due date" subtitle="Outstanding obligations grouped by due date, with overdue items first." icon={Wallet} href="/workspace/finance/money-owed">
      {dueObligations.some(r => r.count > 0) ? <AmountRows rows={dueObligations} /> : <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">No outstanding obligations available.</p>}
    </Panel>
    <Panel title="Customer registrations" subtitle="New registrations and cumulative customers in the last six months." icon={Users} href="/workspace/finance/customers">
      {customerTrend.some(m => m.count > 0 || m.cumulative > 0) ? <div className="grid h-44 grid-cols-6 gap-3 border-b border-slate-100">{customerTrend.map((m, i) => <div key={m.label + i} className="flex min-w-0 flex-col items-center justify-end">
        <div className="flex h-[calc(100%_-_26px)] w-full items-end justify-center gap-1"><div title={`${m.count} new customers`} className="w-1/2 max-w-5 rounded-t bg-[#9f1d35]" style={{ height: `${m.count ? Math.max(4, m.count / maxCustomers * 100) : 0}%` }} /><div title={`${m.cumulative} cumulative customers`} className="w-1/2 max-w-5 rounded-t bg-rose-200" style={{ height: `${m.cumulative ? Math.max(4, m.cumulative / Math.max(1, ...customerTrend.map(x => x.cumulative)) * 100) : 0}%` }} /></div><span className="pb-2 pt-2 text-[10px] font-semibold text-slate-500">{m.label}</span></div>)}</div> : <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">No customer registration dates are available for the last six months.</p>}
      <div className="mt-3 flex flex-wrap gap-4 text-[11px] text-slate-500"><span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-[#9f1d35]" /> New customers</span><span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-rose-200" /> Cumulative customers</span></div>
    </Panel>
    <Panel title="Supplier payment activity" subtitle="Payments recorded each month; kept separate from expenses to avoid double counting." icon={ChartNoAxesCombined} href="/workspace/finance/expenses">
      {supplierTrend.some(m => m.count > 0) ? <div className="space-y-3">{supplierTrend.map((m, i) => <div key={m.label + i}>
        <div className="mb-1 flex items-center justify-between gap-3 text-xs"><span className="font-semibold text-slate-700">{m.label}</span><span className="text-right text-slate-500">{m.count} payments · {fmtAmountGroups(m.amounts)}</span></div><div className="h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-rose-300 transition-all duration-700" style={{ width: `${m.count ? Math.max(4, m.count / maxPayments * 100) : 0}%` }} /></div>
      </div>)}</div> : <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">No supplier payments recorded in the last six months.</p>}
    </Panel>
  </div>;
}
