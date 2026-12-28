"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BadgeDollarSign, CheckCircle2, CircleAlert, LoaderCircle, Save, Eye, EyeOff } from "lucide-react";
import AdminShell, { type AdminSection } from "@/components/admin/AdminShell";

type PricingModel = "quote" | "fixed" | "starting_at" | "free";
type BillingPeriod = "one_time" | "monthly" | "annual" | "per_unit" | "per_project" | "custom";
type Offering = {
  id: string; slug: string; name: string; offering_type: "software" | "service"; short_description: string;
  pricing_model: PricingModel; price_amount: number | null; currency: "UGX" | "USD" | "EUR" | "KES" | "TZS";
  billing_period: BillingPeriod; monthly_pricing_model: PricingModel; monthly_price_amount: number | null;
  annual_pricing_model: PricingModel; annual_price_amount: number | null;
  price_note: string | null; features: string[]; is_published: boolean; sort_order: number; updated_at?: string;
};
const periodOptions: Array<{ value: BillingPeriod; label: string }> = [
  { value: "monthly", label: "Per month" }, { value: "annual", label: "Per year" },
  { value: "per_project", label: "Per project" }, { value: "one_time", label: "One-time payment" },
  { value: "per_unit", label: "Per unit" }, { value: "custom", label: "Custom / to be agreed" },
];
const modelOptions: Array<{ value: PricingModel; label: string }> = [
  { value: "quote", label: "Request a quote" }, { value: "fixed", label: "Fixed price" },
  { value: "starting_at", label: "Starting at" }, { value: "free", label: "Free" },
];

function priceSummary(item: Offering, model: PricingModel, amount: number | null) {
  if (model === "quote") return "Request a quote";
  if (model === "free") return "Free";
  if (amount === null) return "Enter an amount";
  const formatted = item.currency + " " + Number(amount).toLocaleString("en-UG", { maximumFractionDigits: 2 });
  return model === "starting_at" ? "From " + formatted : formatted;
}
function requiresAmount(model: PricingModel, amount: number | null) {
  return (model === "fixed" || model === "starting_at") &&
    (amount === null || !Number.isFinite(Number(amount)) || Number(amount) <= 0);
}

export default function AdminPricingPage() {
  const router = useRouter();
  const [offerings, setOfferings] = useState<Offering[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingError, setLoadingError] = useState("");
  const [savingSlug, setSavingSlug] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setLoadingError("");
    try {
      const response = await fetch("/api/admin/pricing", { cache: "no-store" });
      if (response.status === 401) { router.replace("/admin/login"); return; }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load pricing settings.");
      setOfferings(Array.isArray(data.offerings) ? data.offerings : []);
    } catch (e) {
      setLoadingError(e instanceof Error ? e.message : "Could not load pricing settings.");
    } finally { setLoading(false); }
  }, [router]);
  useEffect(() => { void load(); }, [load]);

  function navigate(section: AdminSection) {
    if (section === "pricing") { router.push("/admin/pricing"); return; }
    if (section === "staff" || section === "applications") { router.push("/admin/app-access?view=" + section); return; }
    router.push(section === "overview" ? "/admin" : "/admin?tab=" + section);
  }
  function updateOffering(slug: string, changes: Partial<Offering>) {
    setOfferings((current) => current.map((item) => item.slug === slug ? { ...item, ...changes } : item));
    setError(""); setNotice("");
  }
  function invalidAmount(item: Offering) {
    if (item.offering_type === "software") {
      return requiresAmount(item.monthly_pricing_model, item.monthly_price_amount) ||
        requiresAmount(item.annual_pricing_model, item.annual_price_amount);
    }
    return requiresAmount(item.pricing_model, item.price_amount);
  }
  async function saveOffering(item: Offering) {
    setSavingSlug(item.slug); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/pricing", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(item),
      });
      if (response.status === 401) { router.replace("/admin/login"); return; }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save pricing.");
      setOfferings((current) => current.map((row) => row.slug === item.slug ? data.offering : row));
      setNotice(item.name + " pricing saved. The public Pricing page now uses the saved values.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save pricing.");
    } finally { setSavingSlug(""); }
  }

  return (
    <AdminShell activeSection="pricing" onNavigate={navigate}>
      <div className="cc-page cc-pricing-page">
        <header className="cc-page-heading"><div><span className="cc-section-kicker">PUBLIC WEBSITE · PRICING</span><h1>Pricing Management</h1><p>Set monthly and annual subscription prices for every software product. App Development can use one-time, per-project or custom pricing.</p></div><button type="button" className="cc-outline-button" onClick={() => router.push("/admin")}>Back to Control Centre</button></header>
        {loadingError && <div className="cc-pricing-alert" role="alert"><CircleAlert size={18}/><span>{loadingError}</span><button type="button" onClick={() => void load()}>Retry</button></div>}
        {error && <div className="cc-pricing-alert" role="alert"><CircleAlert size={18}/><span>{error}</span></div>}
        {notice && <div className="cc-pricing-alert is-success" role="status"><CheckCircle2 size={18}/><span>{notice}</span></div>}
        {loading ? <div className="cc-loading"><span className="cc-loading-dot"/><p>Loading pricing settings…</p></div> :
          !offerings.length ? <section className="cc-panel cc-empty-state"><BadgeDollarSign size={24}/><strong>No pricing entries found</strong><p>Apply the pricing catalogue migration before managing prices here.</p></section> :
          <div className="cc-pricing-grid">
            {offerings.map((item) => (
              <article className="cc-panel cc-pricing-card" key={item.slug}>
                <div className="cc-pricing-card-heading"><span className="cc-pricing-mark"><BadgeDollarSign size={23}/></span><div><span className="cc-section-kicker">{item.offering_type === "service" ? "SERVICE" : "SOFTWARE"}</span><h2>{item.name}</h2><small>{item.slug}</small></div><span className={"cc-price-published" + (item.is_published ? " is-live" : "")}>{item.is_published ? "Published" : "Hidden"}</span></div>
                {item.offering_type === "software" ? (
                  <div className="cc-pricing-period-summary">
                    <div><span>MONTHLY PAYMENT</span><strong>{priceSummary(item, item.monthly_pricing_model, item.monthly_price_amount)}</strong><small>Per month</small></div>
                    <div><span>ANNUAL PAYMENT</span><strong>{priceSummary(item, item.annual_pricing_model, item.annual_price_amount)}</strong><small>Per year</small></div>
                  </div>
                ) : (
                  <div className="cc-pricing-price-summary"><span>PUBLIC PRICE DISPLAY</span><strong>{priceSummary(item, item.pricing_model, item.price_amount)}</strong><small>{periodOptions.find((option) => option.value === item.billing_period)?.label || "Custom pricing"}</small></div>
                )}
                <div className="cc-pricing-form-grid">
                  <label>Display name<input value={item.name} maxLength={120} onChange={(event) => updateOffering(item.slug, { name: event.target.value })} required /></label>
                  <label>Offering type<select value={item.offering_type} onChange={(event) => updateOffering(item.slug, { offering_type: event.target.value as Offering["offering_type"] })}><option value="software">Software</option><option value="service">Service</option></select></label>
                  <label className="span-two">Description<textarea rows={3} maxLength={1200} value={item.short_description} onChange={(event) => updateOffering(item.slug, { short_description: event.target.value })} required /></label>
                  {item.offering_type === "software" ? (
                    <div className="cc-pricing-period-editor span-two">
                      <section>
                        <h3>Monthly payment</h3>
                        <label>Monthly pricing model<select value={item.monthly_pricing_model} onChange={(event) => updateOffering(item.slug, { monthly_pricing_model: event.target.value as PricingModel, monthly_price_amount: event.target.value === "quote" || event.target.value === "free" ? null : item.monthly_price_amount })}>{modelOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
                        <label>Monthly amount<input type="number" min="0" step="0.01" value={item.monthly_price_amount ?? ""} disabled={item.monthly_pricing_model === "quote" || item.monthly_pricing_model === "free"} onChange={(event) => updateOffering(item.slug, { monthly_price_amount: event.target.value === "" ? null : Number(event.target.value) })} placeholder="Set confirmed monthly amount" /></label>
                      </section>
                      <section>
                        <h3>Annual payment</h3>
                        <label>Annual pricing model<select value={item.annual_pricing_model} onChange={(event) => updateOffering(item.slug, { annual_pricing_model: event.target.value as PricingModel, annual_price_amount: event.target.value === "quote" || event.target.value === "free" ? null : item.annual_price_amount })}>{modelOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
                        <label>Annual amount<input type="number" min="0" step="0.01" value={item.annual_price_amount ?? ""} disabled={item.annual_pricing_model === "quote" || item.annual_pricing_model === "free"} onChange={(event) => updateOffering(item.slug, { annual_price_amount: event.target.value === "" ? null : Number(event.target.value) })} placeholder="Set confirmed annual amount" /></label>
                      </section>
                    </div>
                  ) : (
                    <>
                      <label>Pricing model<select value={item.pricing_model} onChange={(event) => { const model = event.target.value as PricingModel; updateOffering(item.slug, { pricing_model: model, price_amount: model === "quote" || model === "free" ? null : item.price_amount }); }}>{modelOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
                      <label>Billing period<select value={item.billing_period} onChange={(event) => updateOffering(item.slug, { billing_period: event.target.value as BillingPeriod })}>{periodOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
                    </>
                  )}
                  <label>Currency<select value={item.currency} onChange={(event) => updateOffering(item.slug, { currency: event.target.value as Offering["currency"] })}>{["UGX","USD","EUR","KES","TZS"].map((currency) => <option key={currency} value={currency}>{currency}</option>)}</select></label>
                  {item.offering_type === "service" && <label>Price amount<input type="number" min="0" step="0.01" value={item.price_amount ?? ""} disabled={item.pricing_model === "quote" || item.pricing_model === "free"} onChange={(event) => updateOffering(item.slug, { price_amount: event.target.value === "" ? null : Number(event.target.value) })} placeholder="Set confirmed amount" /></label>}
                  <label className="span-two">Pricing note<textarea rows={2} maxLength={800} value={item.price_note || ""} onChange={(event) => updateOffering(item.slug, { price_note: event.target.value })} placeholder="Scope, setup or support terms" /></label>
                  <label className="span-two">Features (one per line)<textarea rows={4} value={item.features.join("\n")} onChange={(event) => updateOffering(item.slug, { features: event.target.value.split("\n").map((feature) => feature.trim()).filter(Boolean).slice(0, 12) })}/></label>
                </div>
                <div className="cc-pricing-card-footer"><label className="cc-publish-toggle"><input type="checkbox" checked={item.is_published} onChange={(event) => updateOffering(item.slug, { is_published: event.target.checked })}/><span>{item.is_published ? <Eye size={16}/> : <EyeOff size={16}/>} Show on public Pricing page</span></label><button type="button" className="button button-primary cc-save-pricing" disabled={savingSlug === item.slug || invalidAmount(item) || !item.name.trim() || !item.short_description.trim()} onClick={() => void saveOffering(item)}>{savingSlug === item.slug ? <LoaderCircle size={16} className="cc-spin"/> : <Save size={16}/>} {savingSlug === item.slug ? "Saving…" : "Save pricing"}</button></div>
              </article>
            ))}
          </div>
        }
      </div>
    </AdminShell>
  );
}
