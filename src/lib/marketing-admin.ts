import { unstable_cache } from "next/cache";
import { Timestamp, type Query } from "firebase-admin/firestore";
import { adminDb } from "./firebase/admin";
import { MARKETING_CAMPAIGN_COLLECTION, MARKETING_PROFILE_COLLECTION, marketingSegments, VIP_LIFETIME_VALUE_MINOR, type MarketingSegmentId, type MarketingTopicId } from "./marketing";
import { eligibleForSegment, JOURNEY_SCAN_LIMIT, permitsTopic } from "./marketing-journeys";

function dayOffset(days: number) {
  return Timestamp.fromDate(new Date(Date.now() - days * 86_400_000));
}

export function marketingSegmentQuery(segment: MarketingSegmentId): Query {
  const collection = adminDb().collection(MARKETING_PROFILE_COLLECTION);
  let query: Query = collection.where("marketingEligible", "==", true);
  if (segment === "active") query = query.where("lastOrderAt", ">=", dayOffset(30));
  if (segment === "at_risk") query = query.where("lastOrderAt", ">=", dayOffset(60)).where("lastOrderAt", "<", dayOffset(30));
  if (segment === "inactive") query = query.where("lastOrderAt", ">=", dayOffset(90)).where("lastOrderAt", "<", dayOffset(60));
  if (segment === "dormant") query = query.where("lastOrderAt", "<", dayOffset(90));
  if (segment === "registered_no_order") query = query.where("completedOrderCount", "==", 0);
  if (segment === "funded_no_order") query = query.where("walletFunded", "==", true).where("completedOrderCount", "==", 0);
  if (segment === "first_order") query = query.where("completedOrderCount", "==", 1);
  if (segment === "repeat") query = query.where("completedOrderCount", ">=", 2);
  if (segment === "frequent") query = query.where("completedOrderCount", ">=", 5);
  if (segment === "unfunded") query = query.where("walletFunded", "==", false).where("completedOrderCount", "==", 0);
  if (segment === "vip") query = query.where("lifetimeOrderValueMinor", ">=", VIP_LIFETIME_VALUE_MINOR);
  if (segment === "reseller_api") query = query.where("resellerOrApi", "==", true);
  if (segment === "crypto") query = query.where("hasUsedCrypto", "==", true);
  return query;
}

export async function reviewAudience(segment: MarketingSegmentId, topic?: MarketingTopicId) {
  const db = adminDb();
  const dynamicSegment = ["new_registrations", "wallet_available", "inactive_7", "inactive_14", "inactive_30"].includes(segment);
  const query = marketingSegmentQuery(segment);
  if (!topic && !dynamicSegment) return { count: Number((await query.count().get()).data().count || 0), estimated: false };
  const sample = await query.limit(JOURNEY_SCAN_LIMIT + 1).get();
  let count = 0;
  const now = Date.now();
  for (const doc of sample.docs.slice(0, JOURNEY_SCAN_LIMIT)) {
    const p = doc.data();
    if (topic && !permitsTopic(p, topic)) continue;
    if (segment === "wallet_available") {
      const wallet = await db.collection("wallets").doc(doc.id).get();
      p.availableMinor = wallet.get("currency") === "NGN" ? wallet.get("availableMinor") : 0;
    }
    if (eligibleForSegment(p, segment, now)) count += 1;
  }
  return { count, estimated: sample.size > JOURNEY_SCAN_LIMIT };
}

async function loadMarketingOverview() {
  const db = adminDb();
  const segments = marketingSegments.map(({ id }) => id).filter((id) => !["new_registrations", "wallet_available", "inactive_7", "inactive_14", "inactive_30"].includes(id));
  const [counts, unsubscribed, suppressed, campaigns] = await Promise.all([
    Promise.all(segments.map(async (segment) => [segment, (await reviewAudience(segment)).count] as const)),
    db.collection(MARKETING_PROFILE_COLLECTION).where("marketingStatus", "==", "unsubscribed").count().get(),
    db.collection(MARKETING_PROFILE_COLLECTION).where("marketingStatus", "==", "suppressed").count().get(),
    db.collection(MARKETING_CAMPAIGN_COLLECTION).orderBy("createdAt", "desc").limit(15).get(),
  ]);
  return {
    counts: Object.fromEntries(counts) as Record<MarketingSegmentId, number>,
    unsubscribed: Number(unsubscribed.data().count || 0),
    suppressed: Number(suppressed.data().count || 0),
    campaigns: campaigns.docs.map((doc) => ({ id: doc.id, name: doc.get("name"), segment: doc.get("segment"), subject: doc.get("subject"), status: doc.get("status"), recipientCount: doc.get("recipientCount"), estimated: doc.get("audienceEstimated"), providerBroadcastId: doc.get("providerBroadcastId") || null, createdAt: doc.get("createdAt")?.toDate?.()?.toISOString() || null })),
    asOf: new Date().toISOString(),
  };
}

export const getMarketingOverview = unstable_cache(loadMarketingOverview, ["marketing-overview-v2"], { revalidate: 300, tags: ["marketing-overview"] });
