import Link from "next/link";
import { Logo } from "@/components/logo";

export default function NotFound() {
  return <main className="shell auth-frame"><section className="glass card recovery-panel">
    <Logo />
    <p className="eyebrow">Error 404</p>
    <h1>Page not found</h1>
    <p className="muted">The link may be out of date. You can go back to the homepage or look for a service.</p>
    <div className="recovery-actions"><Link className="btn primary" href="/">Back to homepage</Link><Link className="btn" href="/services">Browse services</Link></div>
  </section></main>;
}
