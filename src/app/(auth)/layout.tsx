import type { Metadata } from "next";
import { Logo } from "@/components/logo";

export const metadata: Metadata = { robots: { index: false, follow: false } };
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <main className="shell auth-frame"><section className="glass card auth-panel"><Logo />{children}</section></main>;
}
