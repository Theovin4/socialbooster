import type { Metadata } from "next";
import { VerifyEmailClient } from "@/components/verify-email-client";

export const metadata: Metadata = { title: "Verify your email" };

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ oobCode?: string }> }) {
  const { oobCode } = await searchParams;
  return <VerifyEmailClient code={oobCode} />;
}
