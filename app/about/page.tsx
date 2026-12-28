import PublicSiteHeader from "@/components/PublicSiteHeader";
import PublicSiteFooter from "@/components/PublicSiteFooter";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "About Johden" };

export default function Page() {
  return (
    <main className="inner-page">
      <PublicSiteHeader active="About" />
      <section className="inner-hero"><div className="eyebrow dark-eyebrow"><span /> WHO WE ARE</div><h1>About <em>Johden</em></h1><p>A multidisciplinary business consultancy focused on helping organisations turn ideas into clear plans, useful tools and meaningful progress.</p><div className="inner-hero-visual about-hero-visual" role="img" aria-label="Professional team collaborating in a bright office" style={{backgroundImage:"linear-gradient(180deg,rgba(38,35,38,.02) 20%,rgba(38,35,38,.76) 100%),url(https://images.unsplash.com/photo-1556761175-b413da4baf72?auto=format&fit=crop&w=1200&q=90)"}}><div className="inner-hero-visual-caption"><span>BUILT AROUND YOUR GOALS</span><strong>People, ideas and practical progress.</strong></div></div></section>
      <section className="inner-content">
        <div className="inner-two"><article><div className="inner-wide-photo" role="img" aria-label="Business people collaborating" style={{backgroundImage:"url(https://images.unsplash.com/photo-1556761175-b413da4baf72?auto=format&fit=crop&w=900&q=85)"}} /><h2>Our approach</h2><p>We bring business thinking, creative communication and technology together to help organisations solve practical problems and pursue sustainable growth.</p></article><article><div className="inner-wide-photo" role="img" aria-label="Professional planning meeting" style={{backgroundImage:"url(https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=900&q=85)"}} /><h2>What guides us</h2><p><strong>Listen first.</strong> Understand the real need. <strong>Keep it practical.</strong> Make recommendations that can be put to work. <strong>Focus on value.</strong> Build solutions that support meaningful progress.</p></article></div>
        <section className="purpose-section" aria-label="Our mission and vision">
          <div className="section-heading purpose-heading">
            <div><span className="eyebrow dark">OUR PURPOSE</span><h2>Clear purpose. <em>Practical impact.</em></h2></div>
            <p>Our mission and vision shape how we support every client, project and organisation.</p>
          </div>
          <div className="purpose-table" role="group" aria-label="Mission and vision">
            <article className="purpose-row">
              <div className="purpose-label"><span>01</span><strong>Our mission</strong></div>
              <div className="purpose-detail"><h3>Helping you move from ideas to action.</h3><p>To provide tailored, reliable and practical consultancy services that help individuals and organisations clarify their goals, solve challenges and make meaningful progress.</p></div>
            </article>
            <article className="purpose-row purpose-row-vision">
              <div className="purpose-label"><span>02</span><strong>Our vision</strong></div>
              <div className="purpose-detail"><h3>To be a preferred partner for your business needs.</h3><p>To be the trusted partner individuals and organisations turn to for thoughtful advice, creative solutions and dependable support throughout their growth journey.</p></div>
            </article>
          </div>
        </section>
        <section className="values-section">
          <div className="values-heading"><div><span className="eyebrow dark">OUR CORE VALUES</span><h2>How we work, every step of the way.</h2></div><p>Good consultancy is built on trust, attention to detail and a real understanding of what clients need.</p></div>
          <div className="values-grid">
            <article className="value-card"><div className="value-top"><span className="value-number">01</span><span className="value-mark">↗</span></div><h3>Integrity</h3><p>Honesty, confidentiality and clear communication.</p></article>
            <article className="value-card"><div className="value-top"><span className="value-number">02</span><span className="value-mark">◎</span></div><h3>Client focus</h3><p>Listening carefully and tailoring support to each client.</p></article>
            <article className="value-card"><div className="value-top"><span className="value-number">03</span><span className="value-mark">✳</span></div><h3>Quality</h3><p>Care, diligence and attention to detail in every assignment.</p></article>
            <article className="value-card"><div className="value-top"><span className="value-number">04</span><span className="value-mark">⌘</span></div><h3>Practical innovation</h3><p>Combining sound thinking, creativity and useful technology.</p></article>
          </div>
        </section>
        <a className="button button-secondary" href="/contact">Discuss your project ↗</a>
      </section>
      <PublicSiteFooter />
    </main>
  );
}
