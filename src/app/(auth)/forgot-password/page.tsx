import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return <><h1>Reset password</h1><p className="muted">Enter your account email. Check Spam or Promotions if the message does not arrive.</p><AuthForm mode="reset" /><p className="auth-links"><Link href="/login">Back to sign in</Link></p></>;
}
