import PublicSiteHeader from "@/components/PublicSiteHeader";
import PublicSiteFooter from "@/components/PublicSiteFooter";
import { ArrowUpRight, BrainCircuit, UsersRound, Wallet } from "lucide-react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

export default async function Home() {
  const host = (await headers()).get("host")?.split(":")[0].toLowerCase();
  if (host === "finance.johden.com") {
    redirect("/login?next=%2Fworkspace%2Ffinance");
  }

  return (
    <main className="home-page">
      <PublicSiteHeader active="Home" />

      <section className="hero home-hero">
        <div className="hero-content">
          <span className="eyebrow"><i /> YOUR PARTNER IN PROGRESS</span>
          <h1>Good ideas deserve <em>great execution.</em></h1>
          <p className="hero-lede">Practical academic and business solutions to help you move forward with clarity, confidence and the right support.</p>
          <div className="hero-actions"><a className="button button-primary" href="/products">Explore our products <span>↗</span></a><a className="button button-secondary" href="/contact">Make an inquiry</a></div>
          <div className="hero-assurance"><span className="assurance-icon">✓</span><p><strong>One partner. Multiple capabilities.</strong><br/>Consultancy, creativity and technology working together.</p></div>
        </div>
        <div className="hero-visual">
          <div className="hero-visual-shape">
            <div className="hero-photo-caption"><span>JOHDEN BUSINESS CONSULTANCY SERVICES</span><strong>Strategy. Growth.<br/>Technology.</strong></div>
          </div>
          <div className="hero-image-badge"><span className="hero-image-badge-icon">↗</span><div><small>BUILT AROUND YOU</small><strong>Practical solutions. Real progress.</strong></div></div>
        </div>
      </section>

      <section className="home-intro">
        <span className="eyebrow dark"><i/> A GOOD PLACE TO START</span>
        <h2>What are you looking to <em>achieve?</em></h2>
        <p>Explore our services to find the right support for your organisation, your research or your next big idea. We’ll help you turn your goals into practical next steps.</p>
        <div className="home-intro-actions"><a className="button button-primary" href="/services">View all services <span>↗</span></a><a className="text-link" href="/about">Get to know Johden <span>→</span></a></div>
      </section>

      <section className="home-products-section">
        <div className="home-products-heading">
          <div><span className="eyebrow dark"><i /> SOFTWARE FROM JOHDEN</span><h2>Practical tools for <em>everyday work.</em></h2></div>
          <p>Explore our current software and see what we are building next for businesses, property managers and households.</p>
        </div>
        <div className="home-products-grid">
          <article className="home-product-card">
            <div className="home-product-icon"><Wallet size={23} aria-hidden="true" /></div>
            <span className="home-product-status is-available">Available</span>
            <h3>Finance &amp; Billing</h3><p>Keep customers, invoices, expenses and financial reports organised.</p>
            <a href="/invoicing">Explore Finance <ArrowUpRight size={15} aria-hidden="true" /></a>
          </article>
          <article className="home-product-card">
            <div className="home-product-icon"><UsersRound size={23} aria-hidden="true" /></div>
            <span className="home-product-status is-integrating">Integration in progress</span>
            <h3>Johden CRM</h3><p>Manage leads, customer relationships, sales pipelines and follow-ups.</p>
            <a href="/products">View product status <ArrowUpRight size={15} aria-hidden="true" /></a>
          </article>
          <article className="home-product-card">
            <div className="home-product-icon"><BrainCircuit size={23} aria-hidden="true" /></div>
            <span className="home-product-status is-integrating">Access being verified</span>
            <h3>JohdenAI</h3><p>Explore AI assistance for customer support and business workflows.</p>
            <a href="/products">View product status <ArrowUpRight size={15} aria-hidden="true" /></a>
          </article>
        </div>
        <div className="home-products-footer"><span>Distribution, Rentals, Clinic and Johden Home are included in the wider product roadmap.</span><a href="/products">View all Johden products ↗</a></div>
      </section>

      <section className="home-contact-band">
        <div><span className="eyebrow"><i/> READY WHEN YOU ARE</span><h2>Let’s talk about<br/><em>what comes next.</em></h2><p>Have a project in mind or need a little guidance? Start a conversation with our team.</p></div>
        <div className="home-contact-actions"><a className="button button-light" href="/contact">Make an inquiry <span>↗</span></a><a className="home-whatsapp" href="https://wa.me/256702846597" target="_blank" rel="noopener noreferrer">Or chat with us on WhatsApp ↗</a></div>
      </section>
      <PublicSiteFooter />
      <a className="floating-contact" href="https://wa.me/256702846597" target="_blank" rel="noopener noreferrer" aria-label="Chat with Johden on WhatsApp"><span>↗</span><b>Talk to us</b></a>
    </main>
  );
}
