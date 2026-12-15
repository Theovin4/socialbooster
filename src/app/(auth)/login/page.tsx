import Link from "next/link";
import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function Login({ searchParams }: { searchParams: Promise<{ notice?: string; next?: string }> }) {
  const { notice, next } = await searchParams;
  const initialNotice = notice === "email-verified" ? { kind: "success" as const, title: "Email verified", message: "Your email is confirmed. Sign in to continue to your account." } : notice === "verify-email" ? { kind: "success" as const, title: "Email verification sent", message: "Your account is active. Sign in now, and verify your email from the reminder in your dashboard." } : notice === "reset-sent" ? { kind: "success" as const, title: "Check your email", message: "If the address matches an account, a reset link was sent. Check Spam, Junk or Promotions if it is not in your Inbox." } : notice === "signed-out" ? { kind: "success" as const, title: "Signed out", message: "You have been signed out securely." } : undefined;
  return <><h1>Welcome back</h1><p className="muted">Sign in to manage your orders and wallet.</p><AuthForm mode="login" initialNotice={initialNotice} returnTo={next} /><nav className="auth-links" aria-label="Account help"><Link href="/forgot-password">Forgot password?</Link><Link href="/register">Create an account</Link></nav></>;
}
