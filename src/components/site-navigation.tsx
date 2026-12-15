"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";

const destinations = [
  ["Services", "/services"], ["Pricing", "/pricing"], ["Payments", "/payments"],
  ["Guides", "/blog"], ["API docs", "/api-docs"],
] as const;

export function SiteNavLinks({ mobile = false, dismiss }: { mobile?: boolean; dismiss?: () => void }) {
  const pathname = usePathname();
  return <nav aria-label={mobile ? "Mobile site navigation" : "Public navigation"} className={mobile ? "site-mobile-links" : "site-desktop-nav"}>
    {destinations.map(([label, href]) => <Link key={href} href={href} onClick={dismiss} aria-current={pathname === href || pathname.startsWith(`${href}/`) ? "page" : undefined}>{label}</Link>)}
    {mobile && <Link href="/login" onClick={dismiss}>Log in</Link>}
  </nav>;
}

export function MobileSiteNav() {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return <div className="site-mobile-menu" onKeyDown={(event) => {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus();
    }
  }} onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }}>
    <button className="icon-button" ref={trigger} type="button" aria-label="Open site menu" aria-expanded={open} aria-controls="mobile-site-links" onClick={() => setOpen(!open)}><Menu size={20} aria-hidden="true" /></button>
    <div className="site-mobile-panel" id="mobile-site-links" hidden={!open}><SiteNavLinks mobile dismiss={() => setOpen(false)} /></div>
  </div>;
}
