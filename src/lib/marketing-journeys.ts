import { canReceiveMarketing, marketingSegmentMemberships, type MarketingSegmentId, type MarketingTemplateId, type MarketingTopicId } from "./marketing";

const DAY = 86_400_000;
export const MARKETING_WEEK = 7 * DAY;
export const MARKETING_FREQUENCY_CAP = 2;
export const JOURNEY_SCAN_LIMIT = 60;
export const MARKETING_SEND_BATCH = 6;

export const retentionJourneys = [
  { id: "welcome", label: "Welcome and onboarding", templateId: "welcome", topic: "product_updates" },
  { id: "first_deposit", label: "First deposit", templateId: "first_deposit", topic: "guides" },
  { id: "first_order", label: "First order", templateId: "first_order", topic: "guides" },
  { id: "funded_wallet", label: "Funded wallet engagement", templateId: "funded_engagement", topic: "guides" },
  { id: "post_delivery", label: "Post-delivery repeat purchase", templateId: "post_delivery", topic: "guides" },
  { id: "reactivate_7", label: "7-day reactivation", templateId: "reactivation", topic: "guides" },
  { id: "discover_14", label: "14-day service discovery", templateId: "service_discovery", topic: "guides" },
  { id: "winback_30", label: "30-day win-back", templateId: "winback", topic: "guides" },
  { id: "loyalty", label: "Customer loyalty", templateId: "loyalty", topic: "product_updates" },
  { id: "reseller", label: "Reseller growth", templateId: "reseller", topic: "reseller_api" },
] as const satisfies ReadonlyArray<{ id: string; label: string; templateId: MarketingTemplateId; topic: MarketingTopicId }>;

export type JourneyId = typeof retentionJourneys[number]["id"];
export function findJourney(id: unknown) { return retentionJourneys.find((journey) => journey.id === id); }

export function dateMs(value: unknown) {
  const raw = value instanceof Date ? value.getTime() : typeof value === "number" ? value :
    typeof (value as { toMillis?: unknown } | null)?.toMillis === "function" ? (value as { toMillis: () => number }).toMillis() : 0;
  return Number.isFinite(raw) && raw > 0 ? raw : 0;
}

export function permitsTopic(profile: Record<string, unknown>, topic: MarketingTopicId) {
  return canReceiveMarketing(profile) && (profile.topicPreferences as Record<string, unknown> | undefined)?.[topic] === true;
}

export function journeyOccurrence(id: JourneyId, p: Record<string, unknown>, now: number, availableMinor = 0): string | null {
  const journey = findJourney(id)!;
  if (!permitsTopic(p, journey.topic)) return null;
  const created = dateMs(p.createdAt), funded = dateMs(p.lastFundedAt), ordered = dateMs(p.lastOrderAt);
  const login = dateMs(p.lastLoginAt), consent = dateMs(p.consentUpdatedAt);
  const activity = Math.max(login, ordered, created, funded);
  const count = Number(p.completedOrderCount || 0);
  const within = (time: number, low: number, high: number) => time > 0 && now - time >= low * DAY && now - time < high * DAY;
  switch (id) {
    case "welcome": return within(created, 0, 7) && count === 0 && p.walletFunded !== true ? "once" : null;
    case "first_deposit": return within(created, 2, 16) && p.walletFunded === false && count === 0 && availableMinor <= 0 ? "once" : null;
    case "first_order": return within(funded, 1, 9) && count === 0 && availableMinor > 0 ? "once" : null;
    case "funded_wallet": return within(funded, 9, 31) && count === 0 && availableMinor > 0 ? "once" : null;
    case "post_delivery": return within(ordered, 2, 7) && count >= 1 ? String(ordered) : null;
    case "reactivate_7": return within(activity, 7, 14) ? String(activity) : null;
    case "discover_14": return within(activity, 14, 30) ? String(activity) : null;
    case "winback_30": return within(activity, 30, 60) ? String(activity) : null;
    case "loyalty": return count >= 5 && within(ordered, 7, 30) ? "once" : null;
    case "reseller": return (p.resellerStatus === true || p.apiUser === true || p.resellerInterest === true) && within(Math.max(consent, login), 1, 30) ? "once" : null;
  }
}

const priority: JourneyId[] = ["welcome", "first_order", "first_deposit", "funded_wallet", "post_delivery", "reseller", "loyalty", "winback_30", "discover_14", "reactivate_7"];
export function customerJourneys(profile: Record<string, unknown>, enabled: Record<string, unknown>, now: number, availableMinor: number) {
  return priority.flatMap((id) => {
    const occurrence = enabled[id] === true ? journeyOccurrence(id, profile, now, availableMinor) : null;
    return occurrence ? [{ journey: findJourney(id)!, occurrence }] : [];
  });
}

export function eligibleForSegment(profile: Record<string, unknown>, segment: MarketingSegmentId, now: number) {
  return marketingSegmentMemberships(profile, new Date(now)).includes(segment);
}

// Reserve before contacting Resend; a lost response still occupies its slot.
export function frequencyReservation(history: unknown, job: string, now: number) {
  const recent = Array.isArray(history) ? (history as { job: string; at: number }[]).filter((entry) => entry.at > now - MARKETING_WEEK) : [];
  if (recent.some((entry) => entry.job === job)) return { allowed: true as const, recent };
  const next = Math.max(...recent.map((entry) => entry.at + DAY), recent.length >= MARKETING_FREQUENCY_CAP ? Math.min(...recent.map((entry) => entry.at)) + MARKETING_WEEK : 0);
  return next > now ? { allowed: false as const, retryAt: next } : { allowed: true as const, recent: [...recent, { job, at: now }] };
}

export function sendRetry(input: { attempts: number; firstAttemptAt: number; now: number; definite: boolean; temporary: boolean; quotaReset?: number }) {
  if (!input.temporary || input.attempts >= 4) return null;
  const next = Math.max(input.now + 60_000 * 2 ** input.attempts, input.quotaReset || 0);
  // Resend's idempotency keys expire at 24 hours. Leave a safety margin.
  return !input.definite && next >= input.firstAttemptAt + 20 * 3_600_000 ? null : next;
}
