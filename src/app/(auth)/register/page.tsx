import Link from "next/link";
import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Create an account" };

export default function Register() { return <><h1>Create your account</h1><p className="muted">Use your full name or continue securely with Google.</p><AuthForm mode="register" /><p className="muted auth-links">Already registered? <Link href="/login">Sign in</Link></p></>; }
