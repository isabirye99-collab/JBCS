import type { Metadata } from "next";
import {
  BrainCircuit,
  Building2,
  Boxes,
  HeartPulse,
  House,
  UsersRound,
  Wallet,
} from "lucide-react";
import PublicSiteHeader from "@/components/PublicSiteHeader";
import PublicSiteFooter from "@/components/PublicSiteFooter";

export const metadata: Metadata = {
  title: "Johden Products",
  description:
    "Explore Johden software for finance, customer relationships, AI assistance, distribution, property management, clinic workflows and household organisation.",
  alternates: { canonical: "/products" },
};

const products = [
  {
    slug: "finance",
    name: "Finance & Billing",
    category: "Business software",
    description:
      "Organise customers, invoices, expenses, payments and financial reporting in a dedicated business workspace.",
    status: "Available",
    tone: "is-available",
    features: ["Invoices & expenses", "Customer records", "Financial reports"],
    action: "Explore Finance",
    href: "/invoicing",
    icon: Wallet,
  },
  {
    slug: "crm",
    name: "Johden CRM",
    category: "Business software",
    description:
      "Manage leads, customer relationships, sales pipelines, staff follow-ups, tasks and engagement in one place.",
    status: "Integration in progress",
    tone: "is-integrating",
    features: ["Leads & customers", "Tasks & pipeline", "Team activity"],
    action: "Ask about CRM",
    href: "/contact?product=crm",
    icon: UsersRound,
  },
  {
    slug: "johdenai",
    name: "JohdenAI",
    category: "AI & automation",
    description:
      "An AI business assistant for customer support, business questions and future workflow automation.",
    status: "Access setup being verified",
    tone: "is-integrating",
    features: ["AI assistance", "Customer support", "Workflow ideas"],
    action: "Ask about JohdenAI",
    href: "/contact?product=johdenai",
    icon: BrainCircuit,
  },
  {
    slug: "distribution",
    name: "Distribution Manager",
    category: "Business operations",
    description:
      "Planned tools for stock, warehouses, purchasing, customer orders, deliveries, field sales and distributor credit.",
    status: "Planned",
    tone: "is-planned",
    features: ["Inventory & warehouses", "Orders & delivery", "Customer balances"],
    action: "Register interest",
    href: "/contact?product=distribution-manager",
    icon: Boxes,
  },
  {
    slug: "rentals",
    name: "Johden Rentals",
    category: "Property & operations",
    description:
      "Planned property management for units, tenants, leases, rent cycles, arrears, expenses and maintenance.",
    status: "Planned",
    tone: "is-planned",
    features: ["Properties & tenants", "Rent tracking", "Maintenance"],
    action: "Register interest",
    href: "/contact?product=rentals",
    icon: Building2,
  },
  {
    slug: "home",
    name: "Johden Home",
    category: "Household & personal",
    description:
      "A planned home organiser for household budgets, recurring bills, expenses, shopping lists, reminders and tasks.",
    status: "Planned",
    tone: "is-planned",
    features: ["Home budget", "Bills & reminders", "Shared lists"],
    action: "Register interest",
    href: "/contact?product=johden-home",
    icon: House,
  },
  {
    slug: "clinic",
    name: "Clinic Management",
    category: "Health operations",
    description:
      "Clinic workflows for appointments, service records and day-to-day operations; availability will be confirmed after integration checks.",
    status: "Availability being verified",
    tone: "is-verifying",
    features: ["Clinic workflow", "Appointments", "Service records"],
    action: "Ask about Clinic",
    href: "/contact?product=clinic-management",
    icon: HeartPulse,
  },
] as const;

export default function ProductsPage() {
  return (
    <main className="inner-page products-page">
      <PublicSiteHeader active="Products" />
      <section className="inner-hero">
        <div className="eyebrow dark-eyebrow"><span /> THE JOHDEN SOFTWARE FAMILY</div>
        <h1>Practical software for <em>everyday progress.</em></h1>
        <p>
          Explore tools Johden is building to help businesses, property managers and households organise work with greater clarity. Product availability is shown honestly, so you know what you can use today and what is still being developed.
        </p>
        <div
          className="inner-hero-visual products-hero-visual"
          role="img"
          aria-label="Business team reviewing digital tools and dashboards"
          style={{ backgroundImage: "linear-gradient(180deg,rgba(38,35,38,.02) 20%,rgba(38,35,38,.78) 100%),url(https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=1400&q=90)" }}
        >
          <div className="inner-hero-visual-caption">
            <span>BUILT AROUND YOUR WORK</span>
            <strong>One growing family of useful tools.</strong>
          </div>
        </div>
      </section>

      <section className="inner-content products-content">
        <div className="products-section-heading">
          <div>
            <span className="eyebrow dark">EXPLORE THE CATALOGUE</span>
            <h2>Software that grows <em>with you.</em></h2>
          </div>
          <p>
            Start with Finance today. CRM and JohdenAI access are being connected to the common platform. Distribution, Rentals and Johden Home are part of the product roadmap.
          </p>
        </div>

        <div className="products-pricing-link"><a href="/pricing">Compare monthly and annual pricing for all software and services ↗</a></div>
        <div className="product-grid">
          {products.map((product) => {
            const Icon = product.icon;
            return (
              <article className="product-card" key={product.slug}>
                <div className="product-card-top">
                  <div className="product-icon"><Icon size={23} strokeWidth={1.9} aria-hidden="true" /></div>
                  <span className={`product-status ${product.tone}`}>{product.status}</span>
                </div>
                <span className="product-card-category">{product.category}</span>
                <h2>{product.name}</h2>
                <p>{product.description}</p>
                <div className="product-feature-list">
                  {product.features.map((feature) => <span key={feature}>{feature}</span>)}
                </div>
                <div className="product-card-actions">
                  {product.slug === "finance" ? (
                    <>
                      <a className="button button-primary" href={product.href}>{product.action} <span>↗</span></a>
                      <a className="product-secondary-link" href="https://finance.johden.com/login">Sign in</a>
                    </>
                  ) : (
                    <a className="button button-secondary" href={product.href}>{product.action} <span>↗</span></a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
        <div className="products-contact-band">
          <div>
            <span className="eyebrow dark">LOOKING FOR SOMETHING SPECIFIC?</span>
            <h2>Let’s discuss what your business or household needs.</h2>
            <p>Tell us about your workflow. We can discuss current services, product availability or a tailored software solution.</p>
          </div>
          <a className="button button-primary" href="/contact">Talk to Johden <span>↗</span></a>
        </div>
      </section>
      <PublicSiteFooter />
    </main>
  );
}
