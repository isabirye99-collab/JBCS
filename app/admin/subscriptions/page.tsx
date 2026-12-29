"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, CalendarDays, CheckCircle2, CircleAlert, CreditCard, LoaderCircle, RefreshCw, ShieldCheck } from "lucide-react";
import AdminShell, { type AdminSection } from "@/components/admin/AdminShell";

type Subscription = {
  id: string;
  billing_interval: string;
  billing_currency: string;
  status: string;
  trial_started_at: string | null;
  trial_ends_at: string | null;
  current_period_starts_at: string | null;
  current_period_ends_at: string | null;
  provider: string | null;
  updated_at: string;
};
type Payment = {
  id: string;
  workspace_id: string;
  subscription_id: string | null;
  amount: number | string;
  currency: string;
  billing_interval: string;
  payment_method: string;
  transaction_reference: string;
  payment_date: string;
  status: "pending" | "confirmed" | "rejected";
  notes: string | null;
  created_at: string;
  confirmed_at: string | null;
};
type Workspace = {
  id: string;
  slug: string;
  name: string;
  is_active: boolean;
  base_currency: string;
  subscription: Subscription | null;
  payments: Payment[];
};

const METHOD_OPTIONS = [
  ["mobile_money", "Mobile Money"],
  ["bank_transfer", "Bank transfer"],
  ["card", "Card"],
  ["cash", "Cash (receipt number required)"],
  ["other", "Other"],
] as const;

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}
function formatMoney(value: number | string, currency: string) {
  const amount = Number(value);
  return `${currency} ${Number.isFinite(amount) ? amount.toLocaleString("en-UG", { maximumFractionDigits: 2 }) : value}`;
}
function methodLabel(value: string) {
  return METHOD_OPTIONS.find(([key]) => key === value)?.[1] || value;
}
function statusLabel(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

function WorkspaceCard({ workspace, onRefresh }: { workspace: Workspace; onRefresh: () => Promise<void> }) {
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState(workspace.base_currency === "USD" ? "USD" : "UGX");
  const [paymentMethod, setPaymentMethod] = useState<string>("mobile_money");
  const [reference, setReference] = useState("");
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmingId, setConfirmingId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function recordPayment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const response = await fetch("/api/admin/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          operation: "record_payment",
          workspace_id: workspace.id,
          amount: Number(amount),
          currency,
          payment_method: paymentMethod,
          transaction_reference: reference.trim(),
          payment_date: paymentDate,
          notes: notes.trim(),
        }),
      });
      const data = await response.json();
      if (response.status === 401) { window.location.assign("/admin/login"); return; }
      if (!response.ok) throw new Error(data.error || "Unable to record payment.");
      setAmount("");
      setReference("");
      setNotes("");
      setNotice("Payment recorded as pending. Verify the transaction before confirming it.");
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to record payment.");
    } finally {
      setSaving(false);
    }
  }

  async function confirmPayment(payment: Payment) {
    const approved = window.confirm(
      `Confirm that ${formatMoney(payment.amount, payment.currency)} was received for ${workspace.name}, reference ${payment.transaction_reference}? This will activate or renew the clinic subscription for one year.`,
    );
    if (!approved) return;
    setError("");
    setNotice("");
    setConfirmingId(payment.id);
    try {
      const response = await fetch("/api/admin/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ operation: "confirm_payment", payment_id: payment.id }),
      });
      const data = await response.json();
      if (response.status === 401) { window.location.assign("/admin/login"); return; }
      if (!response.ok) throw new Error(data.error || "Unable to confirm payment.");
      setNotice("Payment confirmed and subscription activated/renewed for one year.");
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to confirm payment.");
    } finally {
      setConfirmingId("");
    }
  }

  const subscription = workspace.subscription;
  const active = subscription?.status === "active" &&
    (!subscription.current_period_ends_at || new Date(subscription.current_period_ends_at).getTime() > Date.now());

  return (
    <article className="cc-panel cc-subscription-card">
      <div className="cc-subscription-card-heading">
        <div className="cc-subscription-workspace-icon"><CreditCard size={22} /></div>
        <div className="cc-subscription-workspace-name">
          <span className="cc-section-kicker">CLINIC WORKSPACE</span>
          <h2>{workspace.name}</h2>
          <small>{workspace.slug}</small>
        </div>
        <span className={"cc-subscription-status " + (active ? "is-active" : "is-inactive")}>
          <span aria-hidden="true" />{active ? "Active" : statusLabel(subscription?.status || "no subscription")}
        </span>
      </div>

      <div className="cc-subscription-period">
        <div><span>Billing</span><strong>{subscription?.billing_interval === "annual" ? "Annual" : subscription?.billing_interval || "Not set"}</strong></div>
        <div><span>Current period ends</span><strong>{formatDate(subscription?.current_period_ends_at)}</strong></div>
        <div><span>Latest payment</span><strong>{workspace.payments[0] ? formatDate(workspace.payments[0].payment_date) : "No payment recorded"}</strong></div>
      </div>

      {error && <div className="cc-subscription-alert is-error" role="alert"><CircleAlert size={17} /><span>{error}</span></div>}
      {notice && <div className="cc-subscription-alert is-success" role="status"><CheckCircle2 size={17} /><span>{notice}</span></div>}

      <section className="cc-subscription-record">
        <h3><CreditCard size={17} /> Record a payment</h3>
        <p>Enter the payment evidence first. Recording it does not activate the subscription.</p>
        <form onSubmit={recordPayment} className="cc-subscription-form">
          <label>Amount
            <input type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Enter received amount" required />
          </label>
          <label>Currency
            <select value={currency} onChange={(e) => setCurrency(e.target.value)}><option value="UGX">UGX</option><option value="USD">USD</option></select>
          </label>
          <label>Payment method
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>{METHOD_OPTIONS.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select>
          </label>
          <label>Payment date
            <input type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} required />
          </label>
          <label className="cc-subscription-span-two">Transaction / receipt reference
            <input value={reference} onChange={(e) => setReference(e.target.value)} minLength={3} maxLength={120} placeholder="e.g. Mobile Money transaction ID or receipt number" required />
          </label>
          <label className="cc-subscription-span-two">Notes (optional)
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} rows={2} placeholder="Payer, evidence checked, or other notes" />
          </label>
          <div className="cc-subscription-form-actions">
            <span><ShieldCheck size={15} /> Annual subscription · Pending until verified</span>
            <button type="submit" className="cc-primary-button" disabled={saving}>
              {saving ? <LoaderCircle size={16} className="cc-spin" /> : <BadgeCheck size={16} />}
              {saving ? "Recording…" : "Record payment"}
            </button>
          </div>
        </form>
      </section>

      <section className="cc-subscription-history">
        <h3><CalendarDays size={17} /> Payment history <span>{workspace.payments.length}</span></h3>
        {workspace.payments.length === 0 ? (
          <p className="cc-subscription-empty">No payment records yet.</p>
        ) : (
          <div className="cc-subscription-payments">
            {workspace.payments.map((payment) => (
              <div className="cc-subscription-payment-row" key={payment.id}>
                <div className="cc-subscription-payment-main">
                  <strong>{formatMoney(payment.amount, payment.currency)}</strong>
                  <span>{methodLabel(payment.payment_method)} · {payment.transaction_reference}</span>
                  <small>Paid date: {formatDate(payment.payment_date)} · Recorded: {formatDate(payment.created_at)}</small>
                  {payment.notes && <small>{payment.notes}</small>}
                </div>
                <div className="cc-subscription-payment-actions">
                  <span className={"cc-subscription-payment-status status-" + payment.status}>{statusLabel(payment.status)}</span>
                  {payment.status === "pending" && (
                    <button type="button" className="cc-primary-button" disabled={Boolean(confirmingId)} onClick={() => void confirmPayment(payment)}>
                      {confirmingId === payment.id ? <LoaderCircle size={15} className="cc-spin" /> : <CheckCircle2 size={15} />}
                      {confirmingId === payment.id ? "Confirming…" : "Confirm & activate"}
                    </button>
                  )}
                  {payment.status === "confirmed" && <small>Confirmed {formatDate(payment.confirmed_at)}</small>}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </article>
  );
}

export default function AdminSubscriptionsPage() {
  const router = useRouter();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/subscriptions", { cache: "no-store" });
      if (response.status === 401) { router.replace("/admin/login"); return; }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load subscription management.");
      setWorkspaces(Array.isArray(data.workspaces) ? data.workspaces : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load subscription management.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => { void load(); }, [load]);

  function navigate(section: AdminSection) {
    if (section === "subscriptions") { router.push("/admin/subscriptions"); return; }
    if (section === "pricing") { router.push("/admin/pricing"); return; }
    if (section === "staff" || section === "applications") { router.push("/admin/app-access?view=" + section); return; }
    router.push(section === "overview" ? "/admin" : "/admin?tab=" + section);
  }

  return (
    <AdminShell activeSection="subscriptions" onNavigate={navigate}>
      <div className="cc-page cc-subscriptions-page">
        <header className="cc-page-heading">
          <div>
            <span className="cc-section-kicker">CONTROL CENTRE · BILLING</span>
            <h1>Subscriptions &amp; Payments</h1>
            <p>Record clinic payments, verify the transaction, then activate or renew access with an auditable confirmation.</p>
          </div>
          <button type="button" className="cc-outline-button" onClick={() => void load(true)} disabled={refreshing}>
            {refreshing ? <LoaderCircle size={16} className="cc-spin" /> : <RefreshCw size={16} />} Refresh
          </button>
        </header>

        {error && <div className="cc-subscription-alert is-error" role="alert"><CircleAlert size={18} /><span>{error}</span></div>}
        {loading ? (
          <div className="cc-loading"><span className="cc-loading-dot" /><p>Loading clinic subscriptions…</p></div>
        ) : error ? (
          <section className="cc-panel cc-subscription-setup">
            <h2>Subscription management needs setup</h2>
            <p>The interface is ready, but the subscription payment migration must be applied to the intended JBCS database before this page can record or confirm payments. No subscription or payment records have been changed by loading this page.</p>
            <button type="button" className="cc-outline-button" onClick={() => void load()}>Retry</button>
          </section>
        ) : workspaces.length === 0 ? (
          <section className="cc-panel cc-subscription-setup">
            <h2>No active clinic workspaces found</h2>
            <p>Create or activate a clinic workspace before recording subscription payments.</p>
          </section>
        ) : (
          <div className="cc-subscription-list">
            {workspaces.map((workspace) => <WorkspaceCard key={workspace.id} workspace={workspace} onRefresh={() => load(true)} />)}
          </div>
        )}
      </div>
    </AdminShell>
  );
}
