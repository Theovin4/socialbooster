import { approvedCreative } from "./marketing-creative";

export type MarketingStatus = "active" | "unsubscribed" | "suppressed";
export type EmailHealth = "active" | "bounced" | "complained" | "suppressed";
export type CampaignStatus = "draft" | "scheduled" | "cancelled" | "sent";

export const marketingTopics = [
  { id: "product_updates", label: "Product updates", description: "Important improvements to Social Booster features and supported services." },
  { id: "offers", label: "Offers and promotions", description: "Optional promotions and carefully reviewed commercial offers." },
  { id: "guides", label: "Marketing guides", description: "Practical educational content for planning and measuring campaigns." },
  { id: "reseller_api", label: "Reseller and API updates", description: "API documentation, integration and reseller workflow updates." },
] as const;

export type MarketingTopicId = (typeof marketingTopics)[number]["id"];

export const MARKETING_PROFILE_COLLECTION = "marketingProfiles";
export const MARKETING_CAMPAIGN_COLLECTION = "marketingCampaigns";
export const MARKETING_STATS_DOCUMENT = "marketingStats/totals";
export const VIP_LIFETIME_VALUE_MINOR = 500_000;

export const marketingSegments = [
  { id: "eligible", label: "All marketing eligible", description: "Explicitly subscribed customers with a healthy email address." },
  { id: "new_registrations", label: "Recent registrations", description: "Consented accounts created in the past seven days." },
  { id: "unfunded", label: "Registered, never funded", description: "Consented customers with no recorded wallet funding or completed order." },
  { id: "wallet_available", label: "Available wallet balance", description: "Current NGN balance is checked at selection and before delivery; no balance amount is sent." },
  { id: "frequent", label: "Frequent buyers", description: "Consented customers with five or more completed orders." },
  { id: "inactive_7", label: "Inactive 7–13 days", description: "No recorded sign-in, funding, or completed order for 7–13 days." },
  { id: "inactive_14", label: "Inactive 14–29 days", description: "No recorded sign-in, funding, or completed order for 14–29 days." },
  { id: "inactive_30", label: "Inactive 30+ days", description: "No recorded sign-in, funding, or completed order for at least 30 days." },
  { id: "active", label: "Active customers", description: "Eligible customers who completed an order in the last 30 days." },
  { id: "at_risk", label: "At risk", description: "Eligible customers whose last completed order was 31–60 days ago." },
  { id: "inactive", label: "Inactive", description: "Eligible customers whose last completed order was 61–90 days ago." },
  { id: "dormant", label: "Dormant", description: "Eligible customers whose last completed order was more than 90 days ago." },
  { id: "registered_no_order", label: "Registered, no completed order", description: "Eligible registered customers who have not completed an order." },
  { id: "funded_no_order", label: "Funded, no completed order", description: "Eligible customers with a funded wallet and no completed order." },
  { id: "first_order", label: "First-order customers", description: "Eligible customers with exactly one completed order." },
  { id: "repeat", label: "Repeat customers", description: "Eligible customers with at least two completed orders." },
  { id: "vip", label: "VIP", description: "Eligible customers whose completed order value meets the configured VIP threshold." },
  { id: "reseller_api", label: "Reseller or API", description: "Eligible customers who use an API key or have reseller status." },
  { id: "crypto", label: "Crypto customers", description: "Eligible customers who previously funded by cryptocurrency." },
] as const;

export type MarketingSegmentId = (typeof marketingSegments)[number]["id"];

const templateNames = [
  ["announcement", "Announcement"],
  ["welcome", "Welcome"],
  ["first_deposit", "First deposit"],
  ["funded_engagement", "Wallet engagement"],
  ["post_delivery", "Post-delivery follow-up"],
  ["winback", "30-day win-back"],
  ["loyalty", "Customer loyalty"],
  ["new_services", "New service announcement"],
  ["newsletter", "Weekly newsletter"],
  ["seasonal", "Seasonal campaign"],
  ["first_order", "First-order guide"],
  ["funded_no_order", "Funded wallet reminder"],
  ["order_planning", "Campaign planning"],
  ["education", "Educational guide"],
  ["measurement", "Measurement guide"],
  ["reactivation", "Reactivation"],
  ["product_update", "Product update"],
  ["service_discovery", "Service discovery"],
  ["reseller", "Reseller and API"],
  ["api_onboarding", "API onboarding"],
  ["crypto_guide", "Crypto payment guide"],
  ["security", "Account security"],
  ["support", "Support guidance"],
  ["responsible_use", "Responsible use"],
] as const;
export const marketingTemplates = templateNames.map(([id, name]) => ({ id, name, ...approvedCreative[id] }));

export type MarketingTemplateId = (typeof marketingTemplates)[number]["id"];

export function isMarketingSegment(value: string): value is MarketingSegmentId {
  return marketingSegments.some((segment) => segment.id === value);
}

export function isMarketingTemplate(value: string): value is MarketingTemplateId {
  return marketingTemplates.some((template) => template.id === value);
}

export function isMarketingTopic(value: string): value is MarketingTopicId {
  return marketingTopics.some((topic) => topic.id === value);
}

export function marketingSegmentMemberships(profile: Record<string, unknown>, now = new Date()): MarketingSegmentId[] {
  if (!canReceiveMarketing(profile)) return [];
  const memberships = new Set<MarketingSegmentId>(["eligible"]);
  const completed = Number(profile.completedOrderCount || 0);
  const timestamp = (value: unknown) => value instanceof Date ? value.getTime() : (value as { toMillis?: () => number } | null)?.toMillis?.() || 0;
  const created = timestamp(profile.createdAt), activity = Math.max(created, timestamp(profile.lastLoginAt), timestamp(profile.lastFundedAt), timestamp(profile.lastOrderAt));
  const sinceActivity = activity ? Math.floor((now.getTime() - activity) / 86_400_000) : -1;
  if (created && now.getTime() >= created && now.getTime() - created < 7 * 86_400_000) memberships.add("new_registrations");
  if (profile.walletFunded === false && completed === 0) memberships.add("unfunded");
  if (Number(profile.availableMinor || 0) > 0) memberships.add("wallet_available");
  if (completed >= 5) memberships.add("frequent");
  if (sinceActivity >= 7 && sinceActivity < 14) memberships.add("inactive_7");
  if (sinceActivity >= 14 && sinceActivity < 30) memberships.add("inactive_14");
  if (sinceActivity >= 30) memberships.add("inactive_30");
  const lastOrderAt = (profile.lastOrderAt as { toDate?: () => Date } | undefined)?.toDate?.() ??
    (profile.lastOrderAt instanceof Date ? profile.lastOrderAt : null);
  const daysSinceOrder = lastOrderAt ? Math.floor((now.getTime() - lastOrderAt.getTime()) / 86_400_000) : null;
  if (daysSinceOrder !== null && daysSinceOrder <= 30) memberships.add("active");
  if (daysSinceOrder !== null && daysSinceOrder >= 31 && daysSinceOrder <= 60) memberships.add("at_risk");
  if (daysSinceOrder !== null && daysSinceOrder >= 61 && daysSinceOrder <= 90) memberships.add("inactive");
  if (daysSinceOrder !== null && daysSinceOrder > 90) memberships.add("dormant");
  if (completed === 0) memberships.add("registered_no_order");
  if (profile.walletFunded === true && completed === 0) memberships.add("funded_no_order");
  if (completed === 1) memberships.add("first_order");
  if (completed >= 2) memberships.add("repeat");
  if (Number(profile.lifetimeOrderValueMinor || 0) >= VIP_LIFETIME_VALUE_MINOR) memberships.add("vip");
  if (profile.resellerOrApi === true) memberships.add("reseller_api");
  if (profile.hasUsedCrypto === true) memberships.add("crypto");
  return [...memberships];
}

export function marketingSendingEnabled() {
  return process.env.MARKETING_EMAIL_ENABLED === "true";
}

export function canReceiveMarketing(profile: Record<string, unknown> | null | undefined) {
  return Boolean(profile?.marketingConsent === true && profile?.marketingEligible === true && profile?.marketingStatus === "active" && profile?.emailStatus === "active");
}

export function campaignCanSend(input: { status: CampaignStatus; recipientCount: number; sendingEnabled: boolean }) {
  return input.status === "scheduled" && input.recipientCount > 0 && input.sendingEnabled;
}

export function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}
