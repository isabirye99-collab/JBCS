import Image from "next/image";

export default function PublicSiteFooter() {
  return (
    <footer className="johden-footer">
      <div className="footer-service-strip" aria-label="Johden core service areas">
        <span>BUSINESS STRATEGY</span><i aria-hidden="true" />
        <span>BRAND &amp; MARKETING</span><i aria-hidden="true" />
        <span>SOFTWARE SOLUTIONS</span><i aria-hidden="true" />
        <span>RESEARCH &amp; INSIGHT</span>
      </div>
      <div className="johden-footer-main">
        <div className="johden-footer-brand">
          <a href="/" aria-label="Johden home">
            <Image src="/johden-logo.svg" alt="Johden Business Consultancy Services" width={245} height={83} />
          </a>
          <p>Practical consultancy, creative thinking and software built around your goals.</p>
        </div>
        <nav className="johden-footer-column" aria-label="Company links">
          <strong>Company</strong>
          <a href="/about">About Johden</a>
          <a href="/services">Our services</a>
          <a href="/technology">Technology</a>
          <a href="/contact">Contact</a>
        </nav>
        <nav className="johden-footer-column" aria-label="Product links">
          <strong>Products</strong>
          <a href="/products">All products</a>
          <a href="/invoicing">Finance &amp; Billing</a>
          <a href="/contact?product=crm">Johden CRM</a>
          <a href="/contact?product=johdenai">JohdenAI</a>
        </nav>
        <div className="johden-footer-column">
          <strong>Support</strong>
          <a href="/contact">Make an inquiry</a>
          <a href="/feedback">Customer feedback</a>
          <a href="https://wa.me/256702846597" target="_blank" rel="noopener noreferrer">WhatsApp support ↗</a>
        </div>
      </div>
      <div className="johden-footer-bottom">
        <span>© {new Date().getFullYear()} Johden Business Consultancy Services. All rights reserved.</span>
        <span>Strategy. Growth. Technology.</span>
      </div>
    </footer>
  );
}
