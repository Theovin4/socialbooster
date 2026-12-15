"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Activity, BadgeDollarSign, Bell, Bitcoin, Braces, ChartNoAxesCombined, ClipboardList, Gauge, Headphones, Home, Layers3, LogOut, Mail, Menu, PlusCircle, ReceiptText, RefreshCcw, SearchCheck, Settings, ShieldCheck, TrendingUp, UsersRound, WalletCards, X } from "lucide-react";
import { Logo } from "./logo";

const customerLinks = [
  { label: "Overview", href: "/dashboard", icon: Home },
  { label: "New order", href: "/dashboard/new-order", icon: PlusCircle },
  { label: "Orders", href: "/dashboard/orders", icon: ClipboardList },
  { label: "Fund wallet", href: "/dashboard/wallet", icon: WalletCards },
  { label: "Transactions", href: "/dashboard/transactions", icon: ReceiptText },
  { label: "Mass order", href: "/dashboard/mass-order", icon: Layers3 },
  { label: "Refills", href: "/dashboard/refills", icon: RefreshCcw },
  { label: "Notifications", href: "/dashboard/notifications", icon: Bell },
  { label: "Support", href: "/dashboard/support", icon: Headphones },
  { label: "API", href: "/dashboard/api", icon: Braces },
  { label: "Referrals", href: "/dashboard/referrals", icon: UsersRound },
  { label: "Email preferences", href: "/dashboard/preferences", icon: Settings },
];

const adminLinks = [
  { label: "Overview", href: "/admin", icon: ShieldCheck },
  { label: "Services", href: "/admin/services", icon: Layers3 },
  { label: "Transactions", href: "/admin/transactions", icon: ReceiptText },
  { label: "Wallets", href: "/admin/wallets", icon: BadgeDollarSign },
  { label: "Finance", href: "/admin/finance", icon: ChartNoAxesCombined },
  { label: "Acquisition", href: "/admin/acquisition", icon: TrendingUp },
  { label: "Crypto payments", href: "/admin/crypto", icon: Bitcoin },
  { label: "Support", href: "/admin/support", icon: Headphones },
  { label: "Live orders", href: "/admin/provider", icon: Activity },
  { label: "Cost report", href: "/admin/operations", icon: Gauge },
  { label: "Data quality", href: "/admin/data-quality", icon: ClipboardList },
  { label: "Search health", href: "/admin/seo", icon: SearchCheck },
  { label: "Email marketing", href: "/admin/email-marketing", icon: Mail },
];

const customerGroups = [
  { heading: "Workspace", links: [0, 1, 2, 5, 6] },
  { heading: "Wallet", links: [3, 4] },
  { heading: "Account", links: [7, 8, 9, 10, 11] },
];
const adminGroups = [
  { heading: "Operations", links: [0, 1, 8, 7, 9, 10, 11] },
  { heading: "Finance", links: [2, 3, 4, 6] },
  { heading: "Growth", links: [5, 12] },
];

export function AppShell({ admin = false, children }: { admin?: boolean; children: React.ReactNode }) {
  const pathname = usePathname(), router = useRouter(), [open, setOpen] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const links = admin ? adminLinks : customerLinks;
  const groups = admin ? adminGroups : customerGroups;
  async function logout() { await fetch("/api/auth/session", { method: "DELETE" }); router.replace("/login?notice=signed-out"); router.refresh(); }
  const navigationName = admin ? "Admin navigation" : "Customer navigation";
  const navigation = (mobile: boolean) => <>
    <div className="portal-brand"><Logo /><span className="portal-role">{admin ? "Administration" : "Customer portal"}</span></div>
    <nav className="portal-nav" aria-label={navigationName}>{groups.map((group) => <section className="portal-nav-group" key={group.heading} aria-label={group.heading}><p>{group.heading}</p>{group.links.map((index) => {
      const { label, href, icon: Icon } = links[index];
      const active = pathname === href || (href !== (admin ? "/admin" : "/dashboard") && pathname.startsWith(`${href}/`));
      return <Link key={href} href={href} onClick={mobile ? () => drawer.current?.close() : undefined} aria-current={active ? "page" : undefined} className={`portal-link${active ? " active" : ""}`}><Icon size={18} strokeWidth={1.8} aria-hidden="true" /><span>{label}</span></Link>;
    })}</section>)}</nav>
    <div className="portal-sidebar-footer"><button type="button" className="portal-link portal-logout" onClick={logout}><LogOut size={18} aria-hidden="true" /><span>Sign out</span></button></div>
  </>;

  return <div className="portal-layout" data-portal={admin ? "admin" : "customer"}>
    <a className="skip-link" href="#portal-main">Skip to main content</a>
    <aside className="portal-sidebar">{navigation(false)}</aside>
    <header className="portal-mobile-header"><Logo /><button ref={trigger} type="button" className="icon-button" aria-label="Open navigation" aria-haspopup="dialog" aria-controls="portal-mobile-nav" aria-expanded={open} onClick={() => { drawer.current?.showModal(); setOpen(true); }}><Menu size={20} aria-hidden="true" /></button></header>
    <dialog id="portal-mobile-nav" ref={drawer} className="portal-native-drawer" aria-label={navigationName} onClose={() => { setOpen(false); trigger.current?.focus(); }}>
      <button autoFocus type="button" className="icon-button portal-drawer-close" onClick={() => drawer.current?.close()} aria-label="Close navigation"><X size={20} aria-hidden="true" /></button>{navigation(true)}
    </dialog>
    <main id="portal-main" tabIndex={-1} className="portal-content">{children}</main>
  </div>;
}
