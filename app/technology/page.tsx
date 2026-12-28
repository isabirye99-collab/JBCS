import PublicSiteHeader from "@/components/PublicSiteHeader";
import PublicSiteFooter from "@/components/PublicSiteFooter";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Technology Solutions" };

export default function Page() {
  return (
    <main className="inner-page">
      <PublicSiteHeader active="Technology" />
      <section className="inner-hero"><div className="eyebrow dark-eyebrow"><span /> TECHNOLOGY THAT WORKS FOR YOU</div><h1>Technology <em>Solutions</em></h1><p>Digital experiences and business systems designed around the way your organisation actually works.</p><div className="inner-hero-visual technology-hero-visual" role="img" aria-label="Technology professionals working with digital tools" style={{backgroundImage:"linear-gradient(180deg,rgba(38,35,38,.02) 20%,rgba(38,35,38,.76) 100%),url(https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1200&q=90)"}}><div className="inner-hero-visual-caption"><span>SMARTER WAYS TO WORK</span><strong>Technology that moves business forward.</strong></div></div></section>
      <section className="inner-content">
        <div className="inner-cards technology-service-grid">
          <article><div className="inner-card-photo" role="img" aria-label="Website design and development" style={{backgroundImage:"url(https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=800&q=85)"}} /><b>01</b><h2>Website Design &amp; Development</h2><p>Responsive websites that communicate your value, build trust and help customers take action.</p></article>
          <article><div className="inner-card-photo" role="img" aria-label="Custom business software" style={{backgroundImage:"url(https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=800&q=85)"}} /><b>02</b><h2>App Development</h2><p>Plan and build web and mobile applications around your users, business processes, integrations and support needs.</p></article>
          <article><div className="inner-card-photo" role="img" aria-label="AI and business automation" style={{backgroundImage:"url(https://images.unsplash.com/photo-1677442136019-21780ecad995?auto=format&fit=crop&w=800&q=85)"}} /><b>03</b><h2>AI &amp; Workflow Automation</h2><p>Reduce repetitive work, support customer service and help teams use information more effectively.</p></article>
          <article><div className="inner-card-photo" role="img" aria-label="Software integrations" style={{backgroundImage:"url(https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=800&q=85)"}} /><b>04</b><h2>System Integration</h2><p>Connect tools and data flows where a secure, well-tested integration makes sense.</p></article>
          <article><div className="inner-card-photo" role="img" aria-label="Analytics dashboards" style={{backgroundImage:"url(https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=800&q=85)"}} /><b>05</b><h2>Data &amp; Reporting</h2><p>Turn reliable business data into dashboards, reporting and clearer operational insight.</p></article>
          <article><div className="inner-card-photo" role="img" aria-label="Technical implementation and support" style={{backgroundImage:"url(https://images.unsplash.com/photo-1521737711867-e3b97375f902?auto=format&fit=crop&w=800&q=85)"}} /><b>06</b><h2>Implementation &amp; Support</h2><p>Help with setup, training, improvement and ongoing support for adopted digital tools.</p></article>
        </div>
        <a className="button button-primary" href="/products">Explore Johden products ↗</a>
      </section>
      <PublicSiteFooter />
    </main>
  );
}
