import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { evergreenSlugs, guides } from "@/lib/content";

export function generateStaticParams() {
  return Object.keys(guides).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const item = guides[slug];
  return item ? {
    title: item.title,
    description: item.description,
    alternates: { canonical: `/blog/${slug}` },
    openGraph: { type: "article", title: item.title, description: item.description, url: `/blog/${slug}`, siteName: "Social Booster", locale: "en_NG", publishedTime: "2026-08-25T00:00:00+01:00", modifiedTime: "2026-08-29T00:00:00+01:00" },
  } : { title: "Guide not found", robots: { index: false } };
}

export default async function Post({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const item = guides[slug];
  if (!item) notFound();
  const evergreen = (evergreenSlugs as readonly string[]).includes(slug);
  const related = item.related.map((relatedSlug) => [relatedSlug, guides[relatedSlug]] as const).filter((entry) => entry[1]);
  return <><SiteHeader skipToMain /><main id="main-content" tabIndex={-1} className="shell" style={{ minHeight: "65vh", padding: "90px 0", maxWidth: 900 }}>
    <Link href="/blog" className="muted">← All guides</Link>
    <p className="eyebrow" style={{ marginTop: 36 }}>{item.category} · Nigeria{evergreen ? " · Evergreen guide" : ""}</p>
    <h1 style={{ fontSize: "clamp(2.6rem,7vw,5rem)", letterSpacing: "-.055em" }}>{item.title}</h1>
    <p className="muted" style={{ fontSize: 20, lineHeight: 1.8 }}>{item.description}</p>
    <p className="muted" style={{ fontSize: 14 }}>Published by <Link href="/about">Social Booster</Link> · Reviewed 29 August 2026 · <Link href="/editorial-policy">Editorial policy</Link></p>
    {evergreen ? <nav className="glass card" aria-label="Article contents" style={{ marginTop: 30 }}><strong>In this guide</strong><ol>{item.sections.map((section, index) => <li key={section.heading}><a href={`#guide-section-${index + 1}`}>{section.heading}</a></li>)}</ol></nav> : null}
    {item.sections.map((section, index) => <section id={`guide-section-${index + 1}`} key={section.heading} style={{ marginTop: 42, scrollMarginTop: 100 }}>
      <h2 style={{ fontSize: "clamp(1.65rem,4vw,2rem)" }}>{section.heading}</h2>
      <p className="muted" style={{ fontSize: 18, lineHeight: 1.9 }}>{section.body}</p>
    </section>)}
    <section className="glass card" style={{ marginTop: 50 }}>
      <span className="eyebrow">Continue learning</span><h2>Related marketing guides</h2>
      <div style={{ display: "grid", gap: 12 }}>{related.map(([relatedSlug, relatedGuide]) => <Link key={relatedSlug} href={`/blog/${relatedSlug}`}>{relatedGuide.title} →</Link>)}</div>
    </section>
    <div className="glass card" style={{ marginTop: 18 }}>
      <h2>Explore services in naira</h2>
      <p className="muted">Browse available social media services and review the current NGN price, minimum order and service details before ordering.</p>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}><Link className="btn primary" href="/services">View services</Link><Link className="btn" href="/pricing">How pricing works</Link></div>
    </div>
    <nav className="glass card" aria-label="Social Booster product resources" style={{ marginTop: 18 }}><h2>Social Booster resources</h2><p className="muted">Continue from the guide to the relevant platform, professional workflow or account resource.</p><div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}><Link href="/instagram">Instagram</Link><Link href="/tiktok">TikTok</Link><Link href="/facebook">Facebook</Link><Link href="/youtube">YouTube</Link><Link href="/pricing">Pricing</Link><Link href="/resellers">Resellers</Link><Link href="/api-docs">API docs</Link><Link href="/payments/crypto">Crypto payments</Link><Link href="/register">Create an account</Link></div></nav>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@graph": [{ "@type": "Article", headline: item.title, description: item.description, datePublished: "2026-08-25", dateModified: "2026-08-29", inLanguage: "en-NG", author: { "@id": "https://www.socialbooster.net.ng/#organization" }, publisher: { "@id": "https://www.socialbooster.net.ng/#organization" }, mainEntityOfPage: `https://www.socialbooster.net.ng/blog/${slug}`, isPartOf: { "@id": "https://www.socialbooster.net.ng/#website" }, about: item.category }, { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: "https://www.socialbooster.net.ng/" }, { "@type": "ListItem", position: 2, name: "Marketing guides", item: "https://www.socialbooster.net.ng/blog" }, { "@type": "ListItem", position: 3, name: item.title, item: `https://www.socialbooster.net.ng/blog/${slug}` }] }] }).replace(/</g, "\\u003c") }} />
  </main><SiteFooter /></>;
}
