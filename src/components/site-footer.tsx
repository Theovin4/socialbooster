import Link from "next/link";
import { Logo } from "./logo";

const groups = [
  { name: "Explore", links: [["services", "Services"], ["pricing", "Pricing"], ["instagram", "Instagram"], ["tiktok", "TikTok"], ["facebook", "Facebook"], ["youtube", "YouTube"], ["telegram", "Telegram"], ["africa", "African markets"]] },
  { name: "Resources", links: [["how-it-works", "How it works"], ["payments", "Payment options"], ["payments/crypto", "Crypto payments"], ["resellers", "Resellers"], ["api-docs", "API documentation"], ["blog", "Guides"], ["faq", "Frequently asked questions"], ["contact", "Contact"]] },
  { name: "Company and policies", links: [["about", "About"], ["editorial-policy", "Editorial policy"], ["terms", "Terms"], ["privacy", "Privacy"], ["refund-policy", "Refund policy"], ["acceptable-use", "Acceptable use"], ["cookie-policy", "Cookie policy"]] },
];
export function SiteFooter() {
  return <footer className="site-footer"><div className="shell">
    <div className="site-footer-layout">
      <div className="site-footer-brand"><Logo /><p className="muted">A secure social media services marketplace for creators, growing brands, agencies and resellers across Nigeria and Africa.</p></div>
      {groups.map(({ name, links }) => <nav key={name} className="site-footer-nav" aria-label={name}><h2>{name}</h2><ul>{links.map(([href, label]) => <li key={href}><Link href={`/${href}`}>{label}</Link></li>)}</ul></nav>)}
    </div>
    <p className="muted site-footer-legal">© {new Date().getFullYear()} Social Booster. Service and payment availability varies by location and platform rules.</p>
  </div></footer>;
}
