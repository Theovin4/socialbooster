import Link from "next/link";
import { Logo } from "./logo";
import { MobileSiteNav, SiteNavLinks } from "./site-navigation";

export function SiteHeader({ skipToMain = false }: { skipToMain?: boolean }) {
  return <header className="site-header">
    {skipToMain ? <a className="skip-link" href="#main-content">Skip to content</a> : null}
    <div className="shell site-header-row">
      <Logo />
      <SiteNavLinks />
      <div className="site-header-actions"><Link className="btn site-sign-in" href="/login">Log in</Link><Link className="btn primary" href="/register">Get started</Link><MobileSiteNav /></div>
    </div>
  </header>;
}
