import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const verifiedSchema = z.object({ status: z.string(), data: z.object({ id: z.coerce.number().int().positive(), status: z.string(), amount: z.coerce.number().positive(), currency: z.string(), tx_ref: z.string() }) });
const VERIFICATION_TIMEOUT_MS = 8_000;
export function verifyFlutterwaveSignature(rawBody: string, signature: string | null, secret = process.env.FLUTTERWAVE_WEBHOOK_SECRET_HASH || "") {
  if (!secret || !signature) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("base64");
  return expected.length === signature.length && timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
}
export function verifyFlutterwaveLegacyHash(hash: string | null, secret = process.env.FLUTTERWAVE_WEBHOOK_SECRET_HASH || "") {
  if (!secret || !hash) return false;
  const expected = Buffer.from(secret);
  const received = Buffer.from(hash);
  return expected.length === received.length && timingSafeEqual(expected, received);
}
export function verifyFlutterwaveWebhookAuthentication(rawBody: string, headers: Pick<Headers, "get">, secret = process.env.FLUTTERWAVE_WEBHOOK_SECRET_HASH || "") {
  const signature = headers.get("flutterwave-signature"), legacyHash = headers.get("verif-hash");
  if (!signature && !legacyHash) return false;
  if (signature && !verifyFlutterwaveSignature(rawBody, signature, secret)) return false;
  if (legacyHash && !verifyFlutterwaveLegacyHash(legacyHash, secret)) return false;
  return true;
}
export async function verifyFlutterwaveTransaction(id: number) {
  const key = process.env.FLUTTERWAVE_SECRET_KEY;
  if (!key) throw new Error("Flutterwave is not configured");
  const response = await fetch(`https://api.flutterwave.com/v3/transactions/${id}/verify`, { headers: { Authorization: `Bearer ${key}` }, cache: "no-store", signal: AbortSignal.timeout(VERIFICATION_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`Flutterwave verification failed: ${response.status}`);
  const verified = verifiedSchema.parse(await response.json()).data;
  if (verified.id !== id) throw new Error("Flutterwave transaction ID mismatch");
  return verified;
}
export async function verifyFlutterwaveTransactionByReference(reference: string) {
  const key = process.env.FLUTTERWAVE_SECRET_KEY;
  if (!key) throw new Error("Flutterwave is not configured");
  const url = new URL("https://api.flutterwave.com/v3/transactions/verify_by_reference");
  url.searchParams.set("tx_ref", reference);
  const response = await fetch(url, { headers: { Authorization: `Bearer ${key}` }, cache: "no-store", signal: AbortSignal.timeout(VERIFICATION_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`Flutterwave reference verification failed: ${response.status}`);
  const verified = verifiedSchema.parse(await response.json()).data;
  if (verified.tx_ref !== reference) throw new Error("Flutterwave transaction reference mismatch");
  return verified;
}
