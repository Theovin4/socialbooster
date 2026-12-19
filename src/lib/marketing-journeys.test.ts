import { afterEach, describe, expect, it, vi } from "vitest";
import { deliverMarketing, inspectMarketingCapacity, marketingTransportReady, quotaHeadroom } from "./marketing-delivery";
import { customerJourneys, frequencyReservation, journeyOccurrence, sendRetry } from "./marketing-journeys";
import { marketingSegmentMemberships, marketingTemplates } from "./marketing";
import { renderMarketingEmail } from "./marketing-email";
import { getMarketingSuppression } from "./marketing-events";

const DAY = 86_400_000, now = Date.parse("2026-12-18T12:00:00Z");
const base = { marketingConsent: true, marketingEligible: true, marketingStatus: "active", emailStatus: "active", topicPreferences: { guides: true, product_updates: true, reseller_api: true }, createdAt: new Date(now - 3 * DAY), walletFunded: false, completedOrderCount: 0 };
afterEach(() => vi.unstubAllEnvs());

describe("marketing journeys and consent", () => {
  it("prioritizes onboarding, exits after funding or ordering, and requires the selected topic", () => {
    expect(customerJourneys(base, { first_deposit: true, welcome: true }, now, 0).map(({ journey }) => journey.id)).toEqual(["welcome", "first_deposit"]);
    expect(journeyOccurrence("first_deposit", { ...base, walletFunded: true }, now)).toBeNull();
    expect(journeyOccurrence("first_deposit", { ...base, topicPreferences: {} }, now)).toBeNull();
    expect(journeyOccurrence("first_deposit", { ...base, emailStatus: "complained" }, now)).toBeNull();
    const funded = { ...base, walletFunded: true, lastFundedAt: new Date(now - 2 * DAY) };
    expect(journeyOccurrence("first_order", funded, now, 100)).toBe("once");
    expect(journeyOccurrence("first_order", funded, now, 0)).toBeNull();
    expect(journeyOccurrence("first_order", { ...funded, completedOrderCount: 1 }, now, 100)).toBeNull();
  });

  it.each([[7, "reactivate_7"], [14, "discover_14"], [30, "winback_30"]] as const)("picks only the %d-day journey and exits after customer activity", (days, id) => {
    const p = { ...base, createdAt: new Date(now - days * DAY - 1) };
    expect(customerJourneys(p, { reactivate_7: true, discover_14: true, winback_30: true }, now, 0).map(({ journey }) => journey.id)).toEqual([id]);
    expect(journeyOccurrence(id, { ...p, lastLoginAt: new Date(now - DAY) }, now)).toBeNull();
  });

  it("identifies recent, unfunded, funded available and frequent customers without assuming a balance", () => {
    expect(marketingSegmentMemberships(base, new Date(now))).toEqual(expect.arrayContaining(["new_registrations", "unfunded"]));
    expect(marketingSegmentMemberships(base, new Date(now))).not.toContain("wallet_available");
    expect(marketingSegmentMemberships({ ...base, availableMinor: 1, completedOrderCount: 5 }, new Date(now))).toEqual(expect.arrayContaining(["wallet_available", "frequent", "repeat"]));
  });

  it("counts uncertain attempts against the rolling cap and never retries an uncertain send outside idempotency retention", () => {
    const a = frequencyReservation([], "one", now);
    expect(a.allowed).toBe(true); if (!a.allowed) return;
    expect(frequencyReservation(a.recent, "one", now + 1).allowed).toBe(true);
    expect(frequencyReservation(a.recent, "two", now + 1)).toEqual({ allowed: false, retryAt: now + DAY });
    const b = frequencyReservation(a.recent, "two", now + DAY); if (!b.allowed) throw new Error("Expected capacity after one day");
    expect(frequencyReservation(b.recent, "three", now + 3 * DAY)).toEqual({ allowed: false, retryAt: now + 7 * DAY });
    expect(sendRetry({ attempts: 2, firstAttemptAt: now, now, definite: false, temporary: true })).toBe(now + 240_000);
    expect(sendRetry({ attempts: 2, firstAttemptAt: now - DAY, now, definite: false, temporary: true })).toBeNull();
    expect(sendRetry({ attempts: 4, firstAttemptAt: now, now, definite: true, temporary: true })).toBeNull();
  });
});

describe("Resend capacity and rendering", () => {
  it("honors the tighter of both shared quotas, reserves transactional space, and rejects missing data", () => {
    expect(quotaHeadroom({ emails: { daily: { used: 49, limit: 100 }, monthly: { used: 300, limit: 3000 } } })?.available).toBe(1);
    expect(quotaHeadroom({ emails: { daily: { used: 0, limit: null }, monthly: { used: 2000, limit: 50000 } } })?.available).toBe(0);
    expect(quotaHeadroom({ emails: { daily: { used: 0, limit: 100 } } })).toBeNull();
  });

  it("reads verified sender and headroom without sending, and fails closed outside Production", async () => {
    vi.stubEnv("RESEND_API_KEY", "unit-test-fixture"); vi.stubEnv("EMAIL_MARKETING_FROM", "Social Booster <updates@socialbooster.net.ng>");
    vi.stubEnv("RESEND_WEBHOOK_SECRET", "unit-test-fixture"); vi.stubEnv("MARKETING_EMAIL_ENABLED", "true"); vi.stubEnv("MARKETING_QUEUE_ENABLED", "true"); vi.stubEnv("VERCEL_ENV", "preview");
    const fake = vi.fn(async (url: string) => Response.json(url.endsWith("/usage") ? { emails: { daily: { used: 1, limit: 100 }, monthly: { used: 2, limit: 3000 } } } : { data: [{ name: "socialbooster.net.ng", status: "verified", capabilities: { sending: "enabled" } }] }));
    expect(await inspectMarketingCapacity(fake)).toMatchObject({ domainVerified: true, quota: { available: 49 } });
    expect(marketingTransportReady()).toBe(false);
    fake.mockClear();
    expect(await deliverMarketing({ to: "test@example.test", subject: "Test", html: "", text: "", key: "fixture" }, fake)).toMatchObject({ ok: false, reason: "disabled" });
    expect(fake).not.toHaveBeenCalled();
  });

  it("sends a single recipient, stable idempotency and RFC one-click headers; classifies quota failure", async () => {
    vi.stubEnv("RESEND_API_KEY", "unit-test-fixture"); vi.stubEnv("EMAIL_MARKETING_FROM", "updates@socialbooster.net.ng"); vi.stubEnv("RESEND_WEBHOOK_SECRET", "unit-test-fixture");
    vi.stubEnv("MARKETING_EMAIL_ENABLED", "true"); vi.stubEnv("MARKETING_QUEUE_ENABLED", "true"); vi.stubEnv("VERCEL_ENV", "production"); vi.stubEnv("FIRESTORE_EMULATOR_HOST", undefined);
    const fake = vi.fn(async (_url: string, init?: RequestInit) => {
      expect(init?.headers).toMatchObject({ "idempotency-key": "one-attempt" });
      expect(JSON.parse(String(init?.body))).toMatchObject({ to: ["test@example.test"], text: "Plain text", headers: { "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } });
      return Response.json({ name: "daily_quota_exceeded" }, { status: 429 });
    });
    expect(await deliverMarketing({ to: "test@example.test", subject: "Test", html: "<p>Plain text</p>", text: "Plain text", key: "one-attempt", unsubscribe: "https://www.socialbooster.net.ng/email/unsubscribe/example" }, fake)).toMatchObject({ ok: false, definite: true, quota: "day" });
  });

  it("renders the whole catalogue of templates with safe CTA, copy and text fallbacks", () => {
    for (const t of marketingTemplates) {
      const message = renderMarketingEmail({ templateId: t.id, campaignId: "qa", firstName: "<Customer>" });
      expect(message.html).toContain("&lt;Customer&gt;");
      expect(message.html).toContain('alt="Social Booster logo"');
      expect(message.text).toContain(message.ctaUrl);
      expect(new URL(message.ctaUrl).hostname).toBe("www.socialbooster.net.ng");
    }
    expect(() => renderMarketingEmail({ templateId: "education", campaignId: "qa", ctaUrl: "/api/payments/flutterwave/callback" })).toThrow();
    expect(getMarketingSuppression("contact.updated", false)).toBeNull();
    expect(getMarketingSuppression("contact.updated", true)).toBe("unsubscribed");
    expect(getMarketingSuppression("email.complained")).toBe("complained");
  });
});
