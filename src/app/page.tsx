import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export const metadata: Metadata = {
  title: "Social Media Marketing Services in Nigeria",
  description: "Discover Instagram, TikTok, YouTube and Facebook marketing services with secure card, bank and cryptocurrency payments plus live order tracking.",
  alternates: { canonical: "/", languages: { "en-NG": "/", "x-default": "/" } },
  openGraph: { title: "Social Media Marketing Services in Nigeria", description: "Professional social media services, flexible payments and accountable order tracking for Nigeria and Africa.", url: "/" },
};

const platforms = [
  { name: "Instagram", href: "/instagram" },
  { name: "TikTok", href: "/tiktok" },
  { name: "YouTube", href: "/youtube" },
  { name: "Facebook", href: "/facebook" },
  { name: "X / Twitter", href: "/blog/x-twitter-marketing-nigeria" },
  { name: "WhatsApp", href: "/blog/whatsapp-business-marketing-nigeria" },
];
const benefits = [
  { title: "Clear pricing", text: "See prices, limits and support options before ordering." },
  { title: "Flexible payments", text: "Pay securely by card, bank transfer or supported cryptocurrencies." },
  { title: "Live order tracking", text: "Track progress and manage support from your dashboard." },
];
const faqs = [
  { question: "How can I fund my account?", answer: "You can use the available card, bank-transfer or supported cryptocurrency options shown in your wallet. Every payment is verified before your balance is credited." },
  { question: "Can customers outside Nigeria use Social Booster?", answer: "Customers in supported African countries can create an account and browse services. Available payment methods depend on location and the options shown at checkout." },
  { question: "How can I track an order?", answer: "Every signed-in customer can open the order dashboard to review the live status, starting count, ordered quantity and remaining quantity when those details are available." },
  { question: "Does every service include refill or cancellation?", answer: "No. Refill and cancellation availability varies by service. Review the individual service description and support options before ordering." },
];

export default function Home() {
  const faqSchema = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faqs.map((item) => ({ "@type": "Question", name: item.question, acceptedAnswer: { "@type": "Answer", text: item.answer } })) };
  return <><SiteHeader skipToMain /><main id="main-content" tabIndex={-1}>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema).replace(/</g, "\\u003c") }} />
    <section className="shell home-hero">
      <div className="home-hero-copy">
        <span className="eyebrow">Social media marketing services for Nigeria and Africa</span>
        <h1>Build a stronger social presence <span className="home-hero-accent">with confidence.</span></h1>
        <p className="muted">Professional social media services, flexible payments and live order tracking in one secure platform.</p>
        <div className="home-actions"><Link className="btn primary" href="/register">Create your free account</Link><Link className="btn" href="/services">Browse services and prices</Link></div>
      </div>
      <form action="/services" className="glass home-search" role="search" aria-label="Service catalogue">
        <span className="eyebrow">Service catalogue</span>
        <p className="muted">Find a service and compare prices before you order.</p>
        <label htmlFor="home-catalogue-search">Search social media services</label>
        <input id="home-catalogue-search" className="field" type="search" name="q" placeholder="Instagram, TikTok, YouTube…" />
        <button type="submit" className="btn">Search services</button>
      </form>
    </section>
    <section className="shell home-section"><h2>Learn how to market on leading social platforms</h2><div className="home-platforms">{platforms.map((platform) => <Link key={platform.name} href={platform.href} className="btn">{platform.name}</Link>)}</div></section>
    <section className="shell home-section"><span className="eyebrow">Simple from start to finish</span><h2 className="home-section-title">Choose confidently. Pay securely. Follow every order.</h2><div className="home-steps">{benefits.map((benefit, index) => <article key={benefit.title}><span className="eyebrow" aria-hidden="true">0{index + 1}</span><h3>{benefit.title}</h3><p className="muted">{benefit.text}</p></article>)}</div></section>
    <section className="shell glass" style={{ padding: "clamp(32px,6vw,70px)", borderRadius: 28, textAlign: "center" }}><span className="eyebrow">Built in Lagos, available across supported African markets</span><h2 style={{ fontSize: "clamp(2rem,5vw,3.8rem)", margin: 14 }}>One platform for ambitious African businesses.</h2><p className="muted" style={{ maxWidth: 760, marginInline: "auto", lineHeight: 1.7 }}>Creators, businesses, agencies and resellers can compare services, fund their accounts with available local or cryptocurrency options, and manage orders on any device.</p><Link className="btn primary" style={{ marginTop: 20 }} href="/africa">Explore availability across Africa</Link></section>
    <section className="shell" style={{ padding: "90px 0 20px" }}><span className="eyebrow">Frequently asked questions</span><h2 style={{ fontSize: "clamp(2.2rem,5vw,4rem)", letterSpacing: "-.04em" }}>What customers should know.</h2><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 360px), 1fr))", gap: 18 }}>{faqs.map((item) => <article className="glass card" key={item.question}><h3>{item.question}</h3><p className="muted" style={{ lineHeight: 1.75 }}>{item.answer}</p></article>)}</div><p style={{ marginTop: 24 }}><Link className="btn" href="/faq">Read all frequently asked questions</Link></p></section>
    <section className="shell" style={{ padding: "90px 0 20px", textAlign: "center" }}><h2 style={{ fontSize: "clamp(2.2rem,5vw,4rem)", letterSpacing: "-.04em" }}>Ready to begin?</h2><p className="muted">Compare services and see the exact charge before ordering.</p><Link className="btn primary" href="/register" style={{ marginTop: 20 }}>Create account</Link></section>
  </main><SiteFooter /></>;
}
