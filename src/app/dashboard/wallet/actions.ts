"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/firebase/session";
import { reconcilePendingFlutterwavePayment } from "@/lib/payments/credit";

export async function recheckFlutterwavePayment(form: FormData) {
  const user = await requireUser();
  const reference = String(form.get("reference") ?? "").trim();
  const result = await reconcilePendingFlutterwavePayment(user.uid, reference);
  // A verified wallet return can show the canonical ledger result. Nonmatches,
  // repeats and provider errors must not disclose another customer's intent.
  if (result.credited) redirect(`/dashboard/wallet?payment=success&reference=${encodeURIComponent(reference)}`);
  redirect("/dashboard/wallet?payment=not_confirmed");
}
