"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, Building2, CalendarClock, CreditCard, Plus, RefreshCw, ShieldAlert } from "lucide-react";
import AdminShell, { type AdminSection } from "@/components/admin/AdminShell";

type Organisation = { id: string; name: string; email: string | null; contact_name: string | null; phone: string | null; status: string; review_notes?: string | null; created_at: string };
type Application = { id: string; slug: string; name: string; is_active: boolean; is_ready: boolean };
type Subscription = { id: string; organisation_id: string; application_id: string; plan_name: string; billing_cycle: string; amount: number; currency: string; status: string; next_due_date: string | null; organisation?: { name: string; email: string | null }; application?: { name: string; slug: string } };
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
  const [tab, setTab] = useState<"organisations" | "subscriptions" | "payments" | "review">("organisations");
  const [showOrgForm, setShowOrgForm] = useState(true);
  const [showSubForm, setShowSubForm] = useState(false);
  const [paymentFor, setPaymentFor] = useState<Subscription | null>(null);
  const [paymentForm, setPaymentForm] = useState({ amount: "", method: "manual", reference: "", paid_at: "" });
  const [orgForm, setOrgForm] = useState({ name: "", email: "", contact_name: "", phone: "", country: "Uganda" });
  const [orgSearch, setOrgSearch] = useState("");
  const [subForm, setSubForm] = useState({ organisation_id: "", application_id: "", plan_name: "Standard", billing_cycle: "annual", amount: "", next_due_date: "" });

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/admin/organisation-subscriptions", { cache: "no-store" });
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
      const response = await fetch("/api/admin/organisation-subscriptions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The change could not be saved.");
      setNotice("Changes saved."); await load();
      return true;
    } catch (e) { setError(e instanceof Error ? e.message : "The change could not be saved."); return false; }
    finally { setSaving(false); }
  }

  function navigate(section: AdminSection) {
    if (section === "staff" || section === "applications") { router.push("/admin/app-access?view=" + section); return; }
    if (section === "subscriptions") { router.push("/admin/organisation-subscriptions"); return; }
    router.push(section === "overview" ? "/admin" : "/admin?tab=" + section);
  }

  const visibleOrganisations = organisations.filter(o => [o.name, o.email, o.contact_name, o.phone, o.status].some(value => String(value || "").toLowerCase().includes(orgSearch.toLowerCase().trim())));
  const pending = organisations.filter(o => o.status === "pending").length;
  const dueSoon = subscriptions.filter(s => s.next_due_date && s.status === "active" && new Date(s.next_due_date + "T00:00:00").getTime() <= Date.now() + 7 * 86400000).length;
  const outstanding = payments.filter(p => p.status === "pending").length;

  return <AdminShell activeSection="subscriptions" onNavigate={navigate}>
    <main className="cc-page cc-organisation-subscriptions-page">
      <style jsx global>{`
        .cc-organisation-subscriptions-page{max-width:1500px;margin:0 auto;padding:26px 24px 34px;color:#20232b}
        .cc-organisation-subscriptions-page .cc-page-heading{display:flex;align-items:center;justify-content:space-between;gap:20px;margin-bottom:22px}
        .cc-organisation-subscriptions-page .cc-page-heading h1{font-family:Manrope, sans-serif;font-size:clamp(25px,2.5vw,34px);font-weight:800;letter-spacing:-.04em;margin:3px 0 7px;color:#171923}
        .cc-organisation-subscriptions-page .cc-page-heading p{margin:0;color:#626978;font-size:14px}
        .cc-organisation-subscriptions-page .cc-eyebrow{font-size:11px;font-weight:800;letter-spacing:.13em;color:#c91024;margin:0 0 7px}
        .cc-organisation-subscriptions-page .cc-subscription-info{display:flex;align-items:flex-start;gap:12px;padding:13px 16px;margin:0 0 20px;border:1px solid #ffd3b0;background:#fff7f0;color:#7c3410;border-radius:12px;font-size:13px;line-height:1.55}
        .cc-organisation-subscriptions-page .cc-form-card{padding:22px 20px 18px;border:1px solid #e3e5eb;border-radius:15px;background:#fff;box-shadow:0 5px 18px #19233a0b;margin-bottom:22px}
        .cc-organisation-subscriptions-page .cc-form-card h2{font:800 19px Manrope,sans-serif;margin:0 0 5px;color:#171923}
        .cc-organisation-subscriptions-page .cc-form-card>p{font-size:13px;color:#697181;margin:0 0 18px}
        .cc-organisation-subscriptions-page .cc-form-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}
        .cc-organisation-subscriptions-page .cc-form-grid label,.cc-organisation-subscriptions-page .cc-inline-form label{display:flex;flex-direction:column;gap:7px;font-size:13px;font-weight:700;color:#262b35}
        .cc-organisation-subscriptions-page .cc-form-grid label input,.cc-organisation-subscriptions-page .cc-inline-form input,.cc-organisation-subscriptions-page .cc-inline-form select{width:100%;min-height:43px;border:1px solid #d9dce4;border-radius:9px;padding:10px 12px;background:#fff;color:#20232b;outline:none;transition:border-color .15s,box-shadow .15s}
        .cc-organisation-subscriptions-page .cc-form-grid label input:focus,.cc-organisation-subscriptions-page .cc-inline-form input:focus,.cc-organisation-subscriptions-page .cc-inline-form select:focus{border-color:#e11d2e;box-shadow:0 0 0 3px #e11d2e16}
        .cc-organisation-subscriptions-page .cc-form-actions{display:flex;justify-content:flex-end;gap:10px;margin-top:20px}
        .cc-organisation-subscriptions-page .cc-primary-button{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:42px;padding:0 18px;border:0;border-radius:9px;background:linear-gradient(110deg,#ed1428,#c91024);color:#fff;font-weight:750;cursor:pointer}
        .cc-organisation-subscriptions-page .cc-primary-button:disabled{opacity:.55;cursor:not-allowed}
        .cc-organisation-subscriptions-page .cc-secondary-button{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:42px;padding:0 16px;border:1px solid #d8dbe3;border-radius:9px;background:#fff;color:#252a34;font-weight:700;cursor:pointer}
        .cc-organisation-subscriptions-page .cc-toolbar{display:flex;justify-content:space-between;align-items:center;gap:14px;margin-bottom:16px;flex-wrap:wrap}
        .cc-organisation-subscriptions-page .cc-tabs{display:flex;gap:5px;padding:4px;background:#f0f2f6;border:1px solid #e5e7ed;border-radius:11px;flex-wrap:wrap}
        .cc-organisation-subscriptions-page .cc-tabs button{display:inline-flex;align-items:center;gap:7px;padding:10px 15px;border:0;border-radius:8px;background:transparent;color:#414755;font-size:13px;font-weight:700;cursor:pointer}
        .cc-organisation-subscriptions-page .cc-tabs button.active{background:#d91026;color:#fff;box-shadow:0 2px 5px #d9102625}
        .cc-organisation-subscriptions-page .cc-table-card{padding:17px;border:1px solid #e3e5eb;border-radius:15px;background:#fff;box-shadow:0 5px 18px #19233a0b;overflow:hidden}
        .cc-organisation-subscriptions-page .cc-card-heading{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-bottom:14px}
        .cc-organisation-subscriptions-page .cc-card-heading h2{font:800 18px Manrope,sans-serif;margin:0;color:#171923}
        .cc-organisation-subscriptions-page .cc-card-heading p{margin:5px 0 0;color:#687080;font-size:13px}
        .cc-organisation-subscriptions-page .cc-org-search{min-height:40px;width:min(100%,280px);border:1px solid #d9dce4;border-radius:9px;padding:9px 12px;font-size:13px}
        .cc-organisation-subscriptions-page .cc-table-scroll table{width:100%;border-collapse:separate;border-spacing:0;font-size:13px}
        .cc-organisation-subscriptions-page .cc-table-scroll th{background:#f3f5f8;color:#414755;font-size:12px;font-weight:800;text-align:left;padding:12px 13px;white-space:nowrap}
        .cc-organisation-subscriptions-page .cc-table-scroll th:first-child{border-radius:8px 0 0 8px}.cc-organisation-subscriptions-page .cc-table-scroll th:last-child{border-radius:0 8px 8px 0}
        .cc-organisation-subscriptions-page .cc-table-scroll td{padding:14px 13px;border-bottom:1px solid #edf0f4;vertical-align:middle;color:#414755}
        .cc-organisation-subscriptions-page .cc-table-scroll td strong{color:#252a34}.cc-organisation-subscriptions-page .cc-table-scroll td small{display:block;color:#747c8a;margin-top:4px;font-size:12px}
        .cc-organisation-subscriptions-page .cc-empty-state{display:flex;flex-direction:column;align-items:center;text-align:center;padding:34px 16px 28px;color:#20232b}
        .cc-organisation-subscriptions-page .cc-empty-state strong{font:800 18px Manrope,sans-serif;margin:10px 0 4px}
        .cc-organisation-subscriptions-page .cc-empty-state p{max-width:520px;color:#667080;font-size:13px;margin:0 0 15px}
        .cc-organisation-subscriptions-page .cc-empty-icon{display:grid;place-items:center;width:64px;height:64px;border-radius:22px;background:#fff0f2;color:#d91026}
        .cc-organisation-subscriptions-page .cc-footnote{border:1px solid #ffd9bd;border-radius:10px;background:#fff7f0;color:#7c3410;padding:11px 13px;font-size:12px;line-height:1.5;margin:16px 0 0}
        .cc-organisation-subscriptions-page .cc-alert{padding:12px 14px;border-radius:9px;margin-bottom:14px;background:#effaf3;color:#17683b}.cc-organisation-subscriptions-page .cc-alert-error{background:#fff0f1;color:#b20e22}
        @media(max-width:950px){.cc-organisation-subscriptions-page .cc-form-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
        @media(max-width:620px){.cc-organisation-subscriptions-page{padding:18px 12px}.cc-organisation-subscriptions-page .cc-page-heading{align-items:stretch;flex-direction:column}.cc-organisation-subscriptions-page .cc-form-grid{grid-template-columns:1fr}.cc-organisation-subscriptions-page .cc-form-actions{flex-direction:column-reverse}.cc-organisation-subscriptions-page .cc-form-actions button{width:100%}.cc-organisation-subscriptions-page .cc-card-heading{align-items:flex-start;flex-direction:column}.cc-organisation-subscriptions-page .cc-org-search{width:100%}.cc-organisation-subscriptions-page .cc-table-scroll{overflow-x:auto}}
      `}</style>
      <div className="cc-page-heading"><div><p className="cc-eyebrow">CUSTOMER OPERATIONS</p><h1>Organisations &amp; Subscriptions</h1><p>Register customers, track subscription payments and control application access.</p></div><button className="cc-secondary-button" onClick={() => { setTab("organisations"); setShowOrgForm(v => !v); setShowSubForm(false); }}><Building2 size={16}/> {showOrgForm ? "Hide registration form" : "Register organisation"}</button></div>
      <div className="cc-subscription-info"><ShieldAlert size={18} /><div><strong>How it works:</strong> New organisations start as <strong>Pending</strong> and do not receive application access automatically. Review the organisation, verify subscription payment, then grant access only to the required applications.</div></div>
      {error && <div className="cc-alert cc-alert-error" role="alert">{error}</div>}
      {notice && <div className="cc-alert" role="status">{notice}</div>}
      <div className="cc-stat-grid">
        <article className="cc-stat-card"><Building2/><span>Organisations</span><strong>{organisations.length}</strong></article>
        <article className="cc-stat-card"><ShieldAlert/><span>Awaiting approval</span><strong>{pending}</strong></article>
        <article className="cc-stat-card"><CalendarClock/><span>Renewals in 7 days</span><strong>{dueSoon}</strong></article>
        <article className="cc-stat-card"><CreditCard/><span>Payments to review</span><strong>{outstanding}</strong></article>
      </div>

      {showOrgForm && <form className="cc-form-card" onSubmit={async e => { e.preventDefault(); if (await act({ action: "create_organisation", ...orgForm })) { setOrgForm({ name: "", email: "", contact_name: "", phone: "", country: "Uganda" }); setShowOrgForm(false); } }}>
        <h2><Building2 size={19} style={{display:"inline",marginRight:9,color:"#d91026"}}/>Register Organisation</h2><p>Add a new customer organisation to the system. Required details are marked with an asterisk.</p>
        <div className="cc-form-grid"><label>Organisation name <span style={{color:"#d91026"}}>*</span><input placeholder="Enter organisation name" required minLength={2} maxLength={140} value={orgForm.name} onChange={e => setOrgForm({ ...orgForm, name: e.target.value })}/></label><label>Contact email <span style={{color:"#d91026"}}>*</span><input type="email" placeholder="e.g. admin@company.com" required maxLength={254} value={orgForm.email} onChange={e => setOrgForm({ ...orgForm, email: e.target.value })}/></label><label>Contact person <span style={{color:"#d91026"}}>*</span><input placeholder="e.g. John Doe" required minLength={2} maxLength={120} value={orgForm.contact_name} onChange={e => setOrgForm({ ...orgForm, contact_name: e.target.value })}/></label><label>Phone <span style={{color:"#d91026"}}>*</span><input placeholder="e.g. +256 700 123 456" required minLength={7} maxLength={40} value={orgForm.phone} onChange={e => setOrgForm({ ...orgForm, phone: e.target.value })}/></label></div>
        <div className="cc-form-actions"><button type="button" className="cc-secondary-button" onClick={() => setShowOrgForm(false)}>Cancel</button><button className="cc-primary-button" disabled={saving}>{saving ? "Saving…" : "Create Organisation"}</button></div>
      </form>}

      <div className="cc-toolbar"><div className="cc-tabs"><button className={tab === "organisations" ? "active" : ""} onClick={() => setTab("organisations")}><Building2 size={16}/> Organisations ({organisations.length})</button><button className={tab === "subscriptions" ? "active" : ""} onClick={() => setTab("subscriptions")}><CalendarClock size={16}/> Subscriptions</button><button className={tab === "payments" ? "active" : ""} onClick={() => setTab("payments")}><CreditCard size={16}/> Payments</button><button className={tab === "review" ? "active" : ""} onClick={() => { setTab("review"); setShowOrgForm(false); }}><ShieldAlert size={16}/> Review &amp; Access</button></div><button className="cc-secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>

      {tab === "organisations" && <section className="cc-table-card"><div className="cc-card-heading"><div><h2>Customer Organisations</h2><p>Manage registered organisations, subscriptions and application access.</p></div><input aria-label="Search organisations" className="cc-org-search" placeholder="Search organisations…" value={orgSearch} onChange={e => setOrgSearch(e.target.value)} /></div>{loading ? <p className="cc-empty">Loading organisations…</p> : <div className="cc-table-scroll"><table><thead><tr><th>Organisation</th><th>Contact</th><th>Registered</th><th>Status</th><th>Review actions</th></tr></thead><tbody>{visibleOrganisations.map(o => <tr key={o.id}><td><strong>{o.name}</strong><small>{o.email || "No email supplied"}</small></td><td>{o.contact_name || "—"}<small>{o.phone || "—"}</small></td><td>{date(o.created_at?.slice(0, 10))}</td><td><span className={"cc-status cc-status-" + o.status}>{o.status.replaceAll("_", " ")}</span></td><td className="cc-actions">{o.status !== "approved" && <button disabled={saving} onClick={() => void act({ action: "review_organisation", id: o.id, status: "approved" })}><BadgeCheck size={14}/> Approve</button>}{o.status !== "rejected" && <button disabled={saving} onClick={() => void act({ action: "review_organisation", id: o.id, status: "rejected" })}>Reject</button>}{o.status !== "suspended" && <button disabled={saving} onClick={() => void act({ action: "review_organisation", id: o.id, status: "suspended" })}>Suspend</button>}</td></tr>)}</tbody></table>{!visibleOrganisations.length && <div className="cc-empty-state"><span className="cc-empty-icon"><Building2 size={30}/></span><strong>{orgSearch ? "No matching organisations" : "No organisations registered yet"}</strong><p>{orgSearch ? "Try another organisation name, contact or status." : "Organisations you register will appear here for review, subscription and access management."}</p>{!orgSearch && <button className="cc-primary-button" onClick={() => { setShowOrgForm(true); window.scrollTo({top:0,behavior:"smooth"}); }}><Plus size={16}/> Register Organisation</button>}</div>}</div>}</section>}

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
        {loading ? <p className="cc-empty">Loading subscriptions…</p> : <div className="cc-table-scroll"><table><thead><tr><th>Organisation</th><th>Application</th><th>Plan / cycle</th><th>Amount</th><th>Next due</th><th>Status</th><th>Actions</th></tr></thead><tbody>{subscriptions.map(s => <tr key={s.id}><td>{s.organisation?.name || "Organisation"}</td><td>{s.application?.name || s.application_id}</td><td>{s.plan_name}<small>{s.billing_cycle.replaceAll("_", " ")}</small></td><td>{money(Number(s.amount), s.currency)}</td><td>{date(s.next_due_date)}</td><td><span className={"cc-status cc-status-" + s.status}>{s.status.replaceAll("_", " ")}</span></td><td className="cc-actions"><button onClick={() => { setPaymentFor(s); setPaymentForm({ amount: String(s.amount), method: "manual", reference: "", paid_at: new Date().toISOString().slice(0,10) }); }}>Record payment</button></td></tr>)}</tbody></table>{!subscriptions.length && <p className="cc-empty">No subscriptions registered yet.</p>}</div>}
      </section>}

      {paymentFor && <form className="cc-form-card" onSubmit={async e => { e.preventDefault(); if (await act({ action: "create_payment", subscription_id: paymentFor.id, ...paymentForm, amount: Number(paymentForm.amount), currency: paymentFor.currency })) { setPaymentFor(null); setPaymentForm({ amount: "", method: "manual", reference: "", paid_at: "" }); setTab("payments"); } }}>
        <h2>Record subscription payment</h2><p>{paymentFor.organisation?.name || "Organisation"} · {paymentFor.application?.name || "Application"} · Outstanding subscription amount {money(Number(paymentFor.amount), paymentFor.currency)}.</p>
        <div className="cc-form-grid"><label>Amount received<input type="number" min="1" step="1" required value={paymentForm.amount} onChange={e => setPaymentForm({ ...paymentForm, amount: e.target.value })}/></label><label>Payment method<select value={paymentForm.method} onChange={e => setPaymentForm({ ...paymentForm, method: e.target.value })}><option value="manual">Manual / cash</option><option value="mobile_money">Mobile Money</option><option value="bank_transfer">Bank transfer</option><option value="card">Card</option><option value="other">Other</option></select></label><label>Reference<input value={paymentForm.reference} onChange={e => setPaymentForm({ ...paymentForm, reference: e.target.value })}/></label><label>Payment date<input type="date" value={paymentForm.paid_at} onChange={e => setPaymentForm({ ...paymentForm, paid_at: e.target.value })}/></label></div>
        <div className="cc-form-actions"><button type="button" className="cc-secondary-button" onClick={() => setPaymentFor(null)}>Cancel</button><button className="cc-primary-button" disabled={saving}>{saving ? "Saving…" : "Save as pending verification"}</button></div>
      </form>}

      {tab === "payments" && <section className="cc-table-card"><div className="cc-card-heading"><h2>Subscription payment verification</h2><span>{payments.length} records</span></div>{loading ? <p className="cc-empty">Loading payments…</p> : <div className="cc-table-scroll"><table><thead><tr><th>Subscription</th><th>Amount</th><th>Reference</th><th>Submitted</th><th>Status</th><th>Actions</th></tr></thead><tbody>{payments.map(p => <tr key={p.id}><td>{subscriptions.find(s => s.id === p.subscription_id)?.organisation?.name || "Organisation"}</td><td>{money(Number(p.amount), p.currency)}</td><td>{p.reference || "—"}</td><td>{date(p.created_at?.slice(0, 10))}</td><td><span className={"cc-status cc-status-" + p.status}>{p.status}</span></td><td className="cc-actions">{p.status === "pending" && <><button disabled={saving} onClick={() => void act({ action: "review_payment", id: p.id, status: "verified" })}>Verify payment</button><button disabled={saving} onClick={() => void act({ action: "review_payment", id: p.id, status: "rejected" })}>Reject</button></>}</td></tr>)}</tbody></table>{!payments.length && <p className="cc-empty">No subscription payments submitted yet.</p>}</div>}</section>}
      {tab === "review" && <section className="cc-table-card"><div className="cc-card-heading"><div><h2>Review &amp; Application Access</h2><p>Approve customer registration only after checking the organisation details. Subscription payment verification and application access are separate steps.</p></div></div><div className="cc-stat-grid"><article className="cc-stat-card"><Building2/><span>Pending review</span><strong>{pending}</strong></article><article className="cc-stat-card"><BadgeCheck/><span>Approved organisations</span><strong>{organisations.filter(o => o.status === "approved").length}</strong></article><article className="cc-stat-card"><ShieldAlert/><span>Payments awaiting review</span><strong>{outstanding}</strong></article></div><div className="cc-form-actions"><button className="cc-secondary-button" onClick={() => { setTab("organisations"); setOrgSearch("pending"); }}>Find pending organisations</button><button className="cc-primary-button" onClick={() => router.push("/admin/app-access?view=staff")}><ShieldAlert size={16}/> Manage Staff &amp; Access</button></div></section>}
      <p className="cc-footnote"><strong>Integration note:</strong> Subscription records are not yet synchronised to Johden Finance invoices. Customer application access must be enforced and tested in each application before this module is treated as production-ready.</p>
    </main>
  </AdminShell>;
}
