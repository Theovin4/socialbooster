import "server-only";

const DAY_CAP = 100;
const MONTH_CAP = 3_000;
const DAY_RESERVE = 50;
const MONTH_RESERVE = 1_000;
type TransportFetch = (url: string, init?: RequestInit) => Promise<Response>;

export function marketingTransportReady() {
  return process.env.VERCEL_ENV === "production" && !process.env.FIRESTORE_EMULATOR_HOST && process.env.MARKETING_QUEUE_ENABLED === "true" && process.env.MARKETING_EMAIL_ENABLED === "true" &&
    Boolean(process.env.EMAIL_MARKETING_FROM && process.env.RESEND_API_KEY && (process.env.RESEND_SECRET_KEY || process.env.RESEND_WEBHOOK_SECRET));
}

export function quotaHeadroom(value: unknown) {
  const data = value as { emails?: { daily?: { used?: unknown; limit?: unknown }; monthly?: { used?: unknown; limit?: unknown } } } | null;
  const daily = data?.emails?.daily, monthly = data?.emails?.monthly;
  const count = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
  if (!daily || !monthly || !count(daily.used) || !count(monthly.used) || !(daily.limit === null || count(daily.limit)) || !count(monthly.limit)) return null;
  const dailyLimit = Math.min(daily.limit ?? DAY_CAP, DAY_CAP), monthlyLimit = Math.min(monthly.limit, MONTH_CAP);
  return { dailyUsed: daily.used, dailyLimit, monthlyUsed: monthly.used, monthlyLimit, available: Math.max(0, Math.min(dailyLimit - daily.used - DAY_RESERVE, monthlyLimit - monthly.used - MONTH_RESERVE)) };
}

async function resendRead(path: string, fetcher: TransportFetch = fetch) {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return null;
  try {
    const r = await fetcher(`https://api.resend.com${path}`, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(3_000), cache: "no-store" });
    return r.ok ? await r.json() as unknown : null;
  } catch { return null; }
}

export async function inspectMarketingCapacity(fetcher: TransportFetch = fetch) {
  const from = process.env.EMAIL_MARKETING_FROM?.trim() || "";
  const domain = from.match(/@([a-z0-9.-]+)>?$/i)?.[1]?.toLowerCase();
  if (!domain || !/^(?:[a-z0-9-]+\.)*socialbooster\.net\.ng$/.test(domain)) return { domainVerified: false, quota: null };
  // Sequential reads leave more room for shared transactional traffic.
  const quota = quotaHeadroom(await resendRead("/usage", fetcher));
  const domains = await resendRead("/domains?limit=50", fetcher) as { data?: { name?: string; status?: string; capabilities?: { sending?: string } }[] } | null;
  const domainVerified = Array.isArray(domains?.data) && domains.data.some((d) => d.name?.toLowerCase() === domain && d.status === "verified" && d.capabilities?.sending !== "disabled");
  return { domainVerified, quota };
}

export type DeliveryResult = { ok: true; id: string } | { ok: false; temporary: boolean; definite: boolean; reason: string; quota?: "day" | "month" };

export async function deliverMarketing(input: { to: string; subject: string; html: string; text: string; key: string; unsubscribe?: string }, fetcher: TransportFetch = fetch): Promise<DeliveryResult> {
  if (!marketingTransportReady()) return { ok: false, temporary: false, definite: true, reason: "disabled" };
  const headers = input.unsubscribe ? { "List-Unsubscribe": `<${input.unsubscribe}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } : undefined;
  try {
    const response = await fetcher("https://api.resend.com/emails", { method: "POST", cache: "no-store", signal: AbortSignal.timeout(5_000),
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`, "content-type": "application/json", "idempotency-key": input.key },
      body: JSON.stringify({ from: process.env.EMAIL_MARKETING_FROM!.trim(), to: [input.to], subject: input.subject, html: input.html, text: input.text, headers }) });
    const json = await response.json().catch(() => ({})) as { id?: string; name?: string };
    if (response.ok && typeof json.id === "string" && /^[a-zA-Z0-9-]{8,80}$/.test(json.id)) return { ok: true, id: json.id };
    if (response.status === 429) return { ok: false, temporary: true, definite: true, reason: "rate_limited", ...(json.name === "daily_quota_exceeded" ? { quota: "day" as const } : json.name === "monthly_quota_exceeded" ? { quota: "month" as const } : {}) };
    if (response.status >= 500 || response.ok || response.status === 409) return { ok: false, temporary: true, definite: false, reason: "delivery_uncertain" };
    return { ok: false, temporary: false, definite: true, reason: "provider_rejected" };
  } catch { return { ok: false, temporary: true, definite: false, reason: "delivery_uncertain" }; }
}
