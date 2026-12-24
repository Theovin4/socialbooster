import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { requireAdmin } from "@/lib/firebase/session";
import "./email-admin.css";

const links = [
  ["Overview", "/admin/email-marketing"], ["Campaigns", "/admin/email-marketing/campaigns"], ["Create", "/admin/email-marketing/create"], ["Templates", "/admin/email-marketing/templates"], ["Audiences", "/admin/email-marketing/audiences"], ["Automations", "/admin/email-marketing/automations"], ["Analytics", "/admin/email-marketing/analytics"], ["Suppression", "/admin/email-marketing/suppression"], ["Preferences", "/admin/email-marketing/preferences"], ["Settings", "/admin/email-marketing/settings"],
] as const;

export default async function EmailMarketingLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return <AppShell admin>
    <div className="email-admin">
      <nav className="glass email-nav" aria-label="Email marketing sections">
        {links.map(([label, href]) => <Link className="btn" href={href} key={href}>{label}</Link>)}
      </nav>
      {children}
    </div>
  </AppShell>;
}
