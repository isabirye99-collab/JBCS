"use client";

import { useEffect, useState } from "react";
import { ArrowRight, BadgeDollarSign, CheckCircle2, CircleHelp } from "lucide-react";
import PublicSiteHeader from "@/components/PublicSiteHeader";
import PublicSiteFooter from "@/components/PublicSiteFooter";

type PricingModel = "quote" | "fixed" | "starting_at" | "free";
type Offering = {
  slug: string;
  name: string;
  offering_type: "software" | "service";
  short_description: string;
  pricing_model: PricingModel;
  price_amount: number | null;
  currency: string;
  billing_period: "one_time" | "monthly" | "annual" | "per_unit" | "per_project" | "custom";
  monthly_pricing_model: PricingModel;
  monthly_price_amount: number | null;
  annual_pricing_model: PricingModel;
  annual_price_amount: number | null;
  price_note: string | null;
  features: string[];
};

const periods: Record<Offering["billing_period"], string> = {
  one_time: "one-time payment",
  monthly: "per month",
  annual: "per year",
  per_unit: "per unit",
  per_project: "per project",
  custom: "as agreed",
};

function displayPrice(model: PricingModel, amount: number | null, currency: string) {
  if (model === "quote") return "Request a quote";
  if (model === "free") return "Free";
  if (amount === null) return "Contact us for pricing";
  const formatted = new Intl.NumberFormat("en-UG", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(Number(amount));
  return model === "starting_at" ? "From " + formatted : formatted;
}

export default function PricingPage() {
  const [offerings, setOfferings] = useState<Offering[]>([]);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/pricing", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Pricing is temporarily unavailable.");
        return data;
      })
      .then((data) => { if (active) setOfferings(Array.isArray(data.offerings) ? data.offerings : []); })
      .catch(() => { if (active) setUnavailable(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <main className="inner-page pricing-page">
      <PublicSiteHeader active="Pricing" />
      <section className="inner-hero">
        <div className="eyebrow dark-eyebrow"><span /> CLEAR PRICING, CLEAR NEXT STEPS</div>
        <h1>Choose the right <em>way forward.</em></h1>
        <p>Compare monthly and annual payment options for Johden software, alongside pricing for development services. Confirmed prices are shown where available; otherwise, request a quote.</p>
        <div className="inner-hero-visual pricing-hero-visual" role="img" aria-label="Business team reviewing a project plan and digital products" style={{ backgroundImage: "linear-gradient(180deg,rgba(38,35,38,.02) 20%,rgba(38,35,38,.78) 100%),url(https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=1400&q=90)" }}>
          <div className="inner-hero-visual-caption"><span>JOHDEN SOFTWARE &amp; DEVELOPMENT</span><strong>Clear scope. Useful outcomes.</strong></div>
        </div>
      </section>

      <section className="inner-content pricing-content">
        <div className="products-section-heading">
          <div><span className="eyebrow dark">CURRENT PRICING</span><h2>Monthly or annual payment for <em>Johden software.</em></h2></div>
          <p>Each software product has separate monthly and annual pricing settings. The website management area lets you publish confirmed prices whenever they are ready.</p>
        </div>

        {loading ? <div className="pricing-message"><span className="cc-loading-dot" /> Loading current prices…</div> :
         unavailable ? <div className="pricing-message is-error"><CircleHelp size={21} /><div><strong>Pricing is temporarily unavailable.</strong><p>Please contact Johden for a quote while we restore the pricing connection.</p></div></div> :
         !offerings.length ? <div className="pricing-message"><CircleHelp size={21} /><div><strong>No public prices are available yet.</strong><p>Contact Johden to discuss our software and development services.</p></div></div> :
         <div className="pricing-cards">
           {offerings.map((item) => (
             <article className="public-price-card" key={item.slug} id={item.slug}>
               <div className="public-price-card-top"><span className="public-price-icon"><BadgeDollarSign size={24} /></span><span className="public-price-type">{item.offering_type === "software" ? "SOFTWARE" : "DEVELOPMENT SERVICE"}</span></div>
               <h2>{item.name}</h2>
               <p className="public-price-description">{item.short_description}</p>
               {item.offering_type === "software" ? (
                 <div className="public-price-options">
                   {[
                     { label: "Monthly payment", suffix: "Billed monthly", model: item.monthly_pricing_model, amount: item.monthly_price_amount },
                     { label: "Annual payment", suffix: "Billed annually", model: item.annual_pricing_model, amount: item.annual_price_amount },
                   ].map((option) => (
                     <div className="public-price-option" key={option.label}>
                       <span>{option.label}</span>
                       <strong>{displayPrice(option.model, option.amount, item.currency)}</strong>
                       <small>{option.suffix}</small>
                     </div>
                   ))}
                 </div>
               ) : (
                 <div className="public-price-amount"><span>PRICING</span><strong>{displayPrice(item.pricing_model, item.price_amount, item.currency)}</strong>{item.pricing_model !== "quote" && item.pricing_model !== "free" && item.price_amount !== null && <small>{periods[item.billing_period]}</small>}</div>
               )}
               {item.price_note && <p className="public-price-note">{item.price_note}</p>}
               <ul>{item.features.map((feature) => <li key={feature}><CheckCircle2 size={16} />{feature}</li>)}</ul>
               <a className="button button-primary" href={"/contact?product=" + encodeURIComponent(item.slug)}>Discuss this option <ArrowRight size={16} /></a>
             </article>
           ))}
         </div>
        }
        <div className="products-contact-band pricing-contact-band"><div><span className="eyebrow dark">NEED A TAILORED SOLUTION?</span><h2>Let’s scope your requirements.</h2><p>For custom app development, final pricing follows an agreed scope, delivery plan and support expectations.</p></div><a className="button button-primary" href="/contact?product=app-development">Discuss app development <ArrowRight size={16} /></a></div>
      </section>
      <PublicSiteFooter />
    </main>
  );
}
