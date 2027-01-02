"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, Building2, CalendarClock, CreditCard, Plus, RefreshCw, ShieldAlert } from "lucide-react";
import AdminShell, { type AdminSection } from "@/components/admin/AdminShell";

type Organisation = { id: string; name: string; email: string | null; contact_name: string | null; phone: string | null; status: string; review_notes?: string | null; created_at: string };
type Application = { id: string; slug: string; name: string; is_active: boolean; is_ready: boolean };
type Subscription = { id: string; organisation_id: string; application_id: string; plan_name: string; billing_cycle: string; amount: number; currency: string; status: string; next_due_date: string | null; finance_invoice_id?: string | null; finance_invoice_id?: string | null; finance_invoice_number?: string | null; finance_invoice_sync_status?: string | null; finance_invoice_sync_error?: string | null; organisation?: { name: string; email: string | null }; application?: { name: string; slug: string } };
type Payment = { id: string; subscription_id: string; amount: number; currency: string; method: string; reference: string | null; status: string; created_at: string };

const money = (amount: number, currency = "UGX") => new Intl.NumberFormat("en-UG", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);
const date = (value?: string | null) => value ? new Date(value + (value.length === 10 ? "T00:00:00" : "")).toLocaleDateString("en-UG", { day: "numeric", month: "short", year: "numeric" }) : "Not set";

export default function SubscriptionsPage() {
  const router = useRouter();
  const [organisations, setOrganisations] = useState<Organisation[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState<"organisations" | "subscriptions" | "payments">("organisations");
  const [showOrgForm, setShowOrgForm] = useState(false);
  const [showSubForm, setShowSubForm] = useState(false);
  const [paymentFor, setPaymentFor] = useState<Subscription | null>(null);
  const [paymentForm, setPaymentForm] = useState({ amount: "", method: "manual", reference: "", paid_at: "" });
  const [orgForm, setOrgForm] = useState({ name: "", email: "", contact_name: "", phone: "", country: "Uganda" });
  const [subForm, setSubForm] = useState({ organisation_id: "", application_id: "", plan_name: "Standard", billing_cycle: "annual", amount: "", next_due_date: "" });

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/admin/subscriptions", { cache: "no-store" });
      if (response.status === 401) { router.replace("/admin/login"); return; }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load subscription management.");
      setOrganisations(data.organisations || []); setSubscriptions(data.subscriptions || []);
      setPayments(data.payments || []); setApplications(data.applications || []);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load subscription management."); }
    finally { setLoading(false); }
  }, [router]);

  useEffect(() => { void load(); }, [load]);

  async function act(payload: Record<string, unknown>) {
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/subscriptions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The change could not be saved.");
      setNotice(payload.action === "sync_finance_payment_status"
        ? (data.paid === true
            ? `Finance confirms payment of ${money(Number(data.amount_paid), String(data.currency || "UGX"))} for invoice ${data.invoice_number || ""}. Subscription access is active.`
            : (data.message || "Finance has not confirmed full payment. Subscription access remains inactive."))
        : "Changes saved."); await load();
      return true;
    } catch (e) { setError(e instanceof Error ? e.message : "The change could not be saved."); return false; }
    finally { setSaving(false); }
  }

  function navigate(section: AdminSection) {
    if (section === "staff" || section === "applications") { router.push("/admin/app-access?view=" + section); return; }
    if (section === "subscriptions") { router.push("/admin/subscriptions"); return; }
    router.push(section === "overview" ? "/admin" : "/admin?tab=" + section);
  }

  const pending = organisations.filter(o => o.status === "pending").length;
  const dueSoon = subscriptions.filter(s => s.next_due_date && s.status === "active" && new Date(s.next_due_date + "T00:00:00").getTime() <= Date.now() + 7 * 86400000).length;
  const outstanding = payments.filter(p => p.status === "pending").length;

  return <AdminShell activeSection="subscriptions" onNavigate={navigate}>
    <main className="cc-page">
      <div className="cc-page-heading"><div><p className="cc-eyebrow">CUSTOMER OPERATIONS</p><h1>Organisations &amp; Subscriptions</h1><p>Review customer organisations and subscriptions. Record and confirm payments in Johden Finance, then refresh Finance payment status here before access is activated.</p></div><button className="cc-primary-button" onClick={() => { setShowOrgForm(v => !v); setShowSubForm(false); }}><Plus size={16}/> Add organisation</button></div>
      {error && <div className="cc-alert cc-alert-error" role="alert">{error}</div>}
      {notice && <div className="cc-alert" role="status">{notice}</div>}
      <div className="cc-stat-grid">
        <article className="cc-stat-card"><Building2/><span>Organisations</span><strong>{organisations.length}</strong></article>
        <article className="cc-stat-card"><ShieldAlert/><span>Awaiting approval</span><strong>{pending}</strong></article>
        <article className="cc-stat-card"><CalendarClock/><span>Renewals in 7 days</span><strong>{dueSoon}</strong></article>
        <article className="cc-stat-card"><CreditCard/><span>Payments to review</span><strong>{outstanding}</strong></article>
      </div>

      {showOrgForm && <form className="cc-form-card" onSubmit={async e => { e.preventDefault(); if (await act({ action: "create_organisation", ...orgForm })) { setOrgForm({ name: "", email: "", contact_name: "", phone: "", country: "Uganda" }); setShowOrgForm(false); } }}>
        <h2>Register organisation</h2><p>New organisations start as pending and do not receive application access automatically.</p>
        <div className="cc-form-grid"><label>Organisation name<input required value={orgForm.name} onChange={e => setOrgForm({ ...orgForm, name: e.target.value })}/></label><label>Contact email<input type="email" value={orgForm.email} onChange={e => setOrgForm({ ...orgForm, email: e.target.value })}/></label><label>Contact person<input value={orgForm.contact_name} onChange={e => setOrgForm({ ...orgForm, contact_name: e.target.value })}/></label><label>Phone<input value={orgForm.phone} onChange={e => setOrgForm({ ...orgForm, phone: e.target.value })}/></label></div>
        <div className="cc-form-actions"><button type="button" className="cc-secondary-button" onClick={() => setShowOrgForm(false)}>Cancel</button><button className="cc-primary-button" disabled={saving}>{saving ? "Saving…" : "Create pending organisation"}</button></div>
      </form>}

      <div className="cc-toolbar"><div className="cc-tabs"><button className={tab === "organisations" ? "active" : ""} onClick={() => setTab("organisations")}>Organisations</button><button className={tab === "subscriptions" ? "active" : ""} onClick={() => setTab("subscriptions")}>Subscriptions</button><button className={tab === "payments" ? "active" : ""} onClick={() => setTab("payments")}>Payments</button></div><button className="cc-secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>

      {tab === "organisations" && <section className="cc-table-card"><div className="cc-card-heading"><h2>Customer organisations</h2><span>{organisations.length} records</span></div>{loading ? <p className="cc-empty">Loading organisations…</p> : <div className="cc-table-scroll"><table><thead><tr><th>Organisation</th><th>Contact</th><th>Registered</th><th>Status</th><th>Review actions</th></tr></thead><tbody>{organisations.map(o => <tr key={o.id}><td><strong>{o.name}</strong><small>{o.email || "No email supplied"}</small></td><td>{o.contact_name || "—"}<small>{o.phone || "—"}</small></td><td>{date(o.created_at?.slice(0, 10))}</td><td><span className={"cc-status cc-status-" + o.status}>{o.status.replaceAll("_", " ")}</span></td><td className="cc-actions">{o.status !== "approved" && <button disabled={saving} onClick={() => void act({ action: "review_organisation", id: o.id, status: "approved" })}><BadgeCheck size={14}/> Approve</button>}{o.status !== "rejected" && <button disabled={saving} onClick={() => void act({ action: "review_organisation", id: o.id, status: "rejected" })}>Reject</button>}{o.status !== "suspended" && <button disabled={saving} onClick={() => void act({ action: "review_organisation", id: o.id, status: "suspended" })}>Suspend</button>}</td></tr>)}</tbody></table>{!organisations.length && <p className="cc-empty">No organisations registered yet.</p>}</div>}</section>}

      {tab === "subscriptions" && <section className="cc-table-card"><div className="cc-card-heading"><div><h2>Application subscriptions</h2><p>Renewal dates and status for each organisation and application.</p></div><button className="cc-primary-button" onClick={() => { setShowSubForm(v => !v); setShowOrgForm(false); }}><Plus size={15}/> Add subscription</button></div>
        {showSubForm && <form className="cc-inline-form" onSubmit={async e => { e.preventDefault(); if (await act({ action: "create_subscription", ...subForm, amount: Number(subForm.amount) })) { setSubForm({ organisation_id: "", application_id: "", plan_name: "Standard", billing_cycle: "annual", amount: "", next_due_date: "" }); setShowSubForm(false); } }}>
          <label>Organisation<select required value={subForm.organisation_id} onChange={e => setSubForm({ ...subForm, organisation_id: e.target.value })}><option value="">Choose organisation</option>{organisations.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
          <label>Application<select required value={subForm.application_id} onChange={e => setSubForm({ ...subForm, application_id: e.target.value })}><option value="">Choose application</option>{applications.map(a => <option key={a.id} value={a.id}>{a.name}{!a.is_ready ? " (not marked ready)" : ""}</option>)}</select></label>
          <label>Plan<input required value={subForm.plan_name} onChange={e => setSubForm({ ...subForm, plan_name: e.target.value })}/></label>
          <label>Billing cycle<select value={subForm.billing_cycle} onChange={e => setSubForm({ ...subForm, billing_cycle: e.target.value })}><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="six_monthly">Every 6 months</option><option value="annual">Annual</option></select></label>
          <label>Amount (UGX)<input type="number" min="0" step="1" required value={subForm.amount} onChange={e => setSubForm({ ...subForm, amount: e.target.value })}/></label>
          <label>Next due date<input type="date" value={subForm.next_due_date} onChange={e => setSubForm({ ...subForm, next_due_date: e.target.value })}/></label>
          <div className="cc-form-actions"><button type="button" className="cc-secondary-button" onClick={() => setShowSubForm(false)}>Cancel</button><button className="cc-primary-button" disabled={saving}>{saving ? "Saving…" : "Create subscription"}</button></div>
        </form>}
        {loading ? <p className="cc-empty">Loading subscriptions…</p> : <div className="cc-table-scroll"><table><thead><tr><th>Organisation</th><th>Application</th><th>Plan / cycle</th><th>Amount</th><th>Next due</th><th>Subscription</th><th>Finance invoice</th><th>Actions</th></tr></thead><tbody>{subscriptions.map(s => <tr key={s.id}><td>{s.organisation?.name || "Organisation"}</td><td>{s.application?.name || s.application_id}</td><td>{s.plan_name}<small>{s.billing_cycle.replaceAll("_", " ")}</small></td><td>{money(Number(s.amount), s.currency)}</td><td>{date(s.next_due_date)}</td><td><span className={"cc-status cc-status-" + s.status}>{s.status.replaceAll("_", " ")}</span></td><td>{s.finance_invoice_number ? <><strong>{s.finance_invoice_number}</strong><small><span className={"cc-status cc-status-" + (s.finance_invoice_sync_status || "not_synced")}>{(s.finance_invoice_sync_status || "not_synced").replaceAll("_", " ")}</span></small></> : <><span className={"cc-status cc-status-" + (s.finance_invoice_sync_status || "not_synced")}>{(s.finance_invoice_sync_status || "not_synced").replaceAll("_", " ")}</span>{s.finance_invoice_sync_error && <small>{s.finance_invoice_sync_error}</small>}</>}</td><td className="cc-actions"><button disabled={saving || !s.finance_invoice_id || s.finance_invoice_sync_status !== "synced"} onClick={() => void act({ action: "sync_finance_payment_status", subscription_id: s.id })}>Refresh Finance payment status</button>{s.finance_invoice_sync_status !== "synced" && <button disabled={saving} onClick={() => void act({ action: "sync_subscription_invoice", subscription_id: s.id })}>Sync invoice</button>}</td></tr>)}</tbody></table>{!subscriptions.length && <p className="cc-empty">No subscriptions registered yet.</p>}</div>}
      </section>}

      {paymentFor && <form className="cc-form-card" onSubmit={async e => { e.preventDefault(); if (await act({ action: "create_payment", subscription_id: paymentFor.id, ...paymentForm, amount: Number(paymentForm.amount), currency: paymentFor.currency })) { setPaymentFor(null); setPaymentForm({ amount: "", method: "manual", reference: "", paid_at: "" }); setTab("payments"); } }}>
        <h2>Record subscription payment</h2><p>{paymentFor.organisation?.name || "Organisation"} · {paymentFor.application?.name || "Application"} · Outstanding subscription amount {money(Number(paymentFor.amount), paymentFor.currency)}.</p>
        <div className="cc-form-grid"><label>Amount received<input type="number" min="1" step="1" required value={paymentForm.amount} onChange={e => setPaymentForm({ ...paymentForm, amount: e.target.value })}/></label><label>Payment method<select value={paymentForm.method} onChange={e => setPaymentForm({ ...paymentForm, method: e.target.value })}><option value="manual">Manual / cash</option><option value="mobile_money">Mobile Money</option><option value="bank_transfer">Bank transfer</option><option value="card">Card</option><option value="other">Other</option></select></label><label>Reference<input value={paymentForm.reference} onChange={e => setPaymentForm({ ...paymentForm, reference: e.target.value })}/></label><label>Payment date<input type="date" value={paymentForm.paid_at} onChange={e => setPaymentForm({ ...paymentForm, paid_at: e.target.value })}/></label></div>
        <div className="cc-form-actions"><button type="button" className="cc-secondary-button" onClick={() => setPaymentFor(null)}>Cancel</button><button className="cc-primary-button" disabled={saving}>{saving ? "Saving…" : "Save as pending verification"}</button></div>
      </form>}

      {tab === "payments" && <section className="cc-table-card"><div className="cc-card-heading"><h2>Subscription payment verification</h2><span>{payments.length} records</span></div>{loading ? <p className="cc-empty">Loading payments…</p> : <div className="cc-table-scroll"><table><thead><tr><th>Subscription</th><th>Amount</th><th>Reference</th><th>Submitted</th><th>Status</th><th>Actions</th></tr></thead><tbody>{payments.map(p => <tr key={p.id}><td>{subscriptions.find(s => s.id === p.subscription_id)?.organisation?.name || "Organisation"}</td><td>{money(Number(p.amount), p.currency)}</td><td>{p.reference || "—"}</td><td>{date(p.created_at?.slice(0, 10))}</td><td><span className={"cc-status cc-status-" + p.status}>{p.status}</span></td><td className="cc-actions">{p.status === "pending" && <><span title="Confirm payment in Johden Finance before access is activated">Finance confirmation required</span><button disabled={saving} onClick={() => void act({ action: "review_payment", id: p.id, status: "rejected" })}>Reject record</button></>}</td></tr>)}</tbody></table>{!payments.length && <p className="cc-empty">No subscription payments submitted yet.</p>}</div>}</section>}
      <p className="cc-footnote">Preview only. Invoice sync requires the Finance preview endpoint and shared secret to be configured. Application access grants remain blocked until each application is marked ready after its sign-in, server-side permissions and subscription checks have been verified.</p>
    </main>
  </AdminShell>;
}
