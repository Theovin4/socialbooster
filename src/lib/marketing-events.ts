import "server-only";
import { createHash } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "./firebase/admin";
import { normalizeEmail } from "./marketing";
import { dateMs } from "./marketing-journeys";
import { renderMarketingEmail } from "./marketing-email";

const deliveryEvents: Record<string, string> = { "email.delivered": "delivered", "email.bounced": "bounced", "email.complained": "complained", "email.clicked": "clicked", "email.opened": "opened", "email.failed": "failed", "email.suppressed": "suppressed" };

export function getMarketingSuppression(type: string, unsubscribed?: boolean) {
  if (type === "contact.unsubscribed" || (type === "contact.updated" && unsubscribed === true)) return "unsubscribed";
  return ["bounced", "complained", "suppressed"].includes(deliveryEvents[type] || "") ? deliveryEvents[type] : null;
}

export async function applyMarketingEvent(type: string, eventId: string, data: { email_id?: string; email?: string; to?: string[]; unsubscribed?: boolean }) {
  const metric = deliveryEvents[type], suppression = getMarketingSuppression(type, data.unsubscribed);
  if (!metric && !suppression) return;
  const db = adminDb();
  const message = typeof data.email_id === "string" && /^[a-zA-Z0-9-]{8,80}$/.test(data.email_id) ? db.collection("marketingDeliveryMessages").doc(data.email_id) : null;
  const emails = suppression ? [...new Set([data.email, ...(Array.isArray(data.to) ? data.to : [])].filter((v): v is string => typeof v === "string" && v.includes("@")).map(normalizeEmail))].slice(0, 3) : [];
  const recipientQueries = emails.map((email) => db.collection("marketingProfiles").where("email", "==", email).limit(5));
  return db.runTransaction(async (tx) => {
    const delivery = message ? await tx.get(message) : null;
    const profiles = await Promise.all(recipientQueries.map((query) => tx.get(query)));
    const addressRefs = emails.map((email) => db.collection("marketingAddressOptOuts").doc(createHash("sha256").update(JSON.stringify([email])).digest("hex")));
    const current = await Promise.all(addressRefs.map((ref) => tx.get(ref)));
    const campaign = delivery?.get("campaignId");
    if (metric && typeof campaign === "string" && !delivery!.get(`events.${metric}`)) {
      tx.update(delivery!.ref, { [`events.${metric}`]: true });
      tx.set(db.collection("marketingCampaignMetrics").doc(campaign), { [metric]: FieldValue.increment(1) }, { merge: true });
    }
    for (const [i, addr] of current.entries()) if (addr.get("eventId") !== eventId && addr.get("permanent") !== true) {
      tx.set(addressRefs[i], { optedOutAt: FieldValue.serverTimestamp(), eventId, ...(suppression === "unsubscribed" ? {} : { permanent: true }) });
    }
    for (const match of profiles.flatMap((list) => list.docs)) {
      if (match.get("suppressionEventId") === eventId) continue;
      const alreadyBlocked = ["bounced", "complained", "suppressed"].includes(match.get("emailStatus"));
      const unsubscribed = suppression === "unsubscribed";
      tx.update(match.ref, { marketingEligible: false, marketingStatus: unsubscribed && !alreadyBlocked ? "unsubscribed" : "suppressed", ...(unsubscribed ? { marketingConsent: false } : { emailStatus: alreadyBlocked ? match.get("emailStatus") : suppression }), suppressionEventId: eventId, suppressionSource: "resend_webhook", suppressedAt: FieldValue.serverTimestamp() });
    }
  });
}

export async function countVerifiedEmailConversion(userId: string, profile: Record<string, unknown>, event: "deposit" | "repeat_order", eventKey: string) {
  const touch = profile.lastTouch as { source?: unknown; medium?: unknown; campaign?: unknown; capturedAt?: unknown } | undefined;
  const captured = touch?.source === "resend" && touch.medium === "email" ? Date.parse(String(touch.capturedAt)) : 0;
  const now = Date.now(), expires = 7 * 86_400_000, db = adminDb();
  const receipt = db.collection("marketingEngagement").doc(userId);
  const marker = db.collection("marketingConversions").doc(createHash("sha256").update(`${event}/${eventKey}`).digest("hex"));
  await db.runTransaction(async (tx) => {
    const [r, m] = await Promise.all([tx.get(receipt), tx.get(marker)]);
    const clicked = dateMs(r.get("clickedAt")), campaign = r.get("campaignId");
    if (m.exists || typeof campaign !== "string" || clicked < now - expires || (captured > clicked && touch?.campaign !== campaign)) return;
    tx.create(marker, { expiresAt: new Date(now + 35 * 86_400_000) });
    tx.set(db.collection("marketingCampaignMetrics").doc(campaign), { [event]: FieldValue.increment(1) }, { merge: true });
  });
}

export async function clickMarketingEmail(token: string, userId: string | undefined) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(token)) return null;
  const db = adminDb(), linkRef = db.collection("marketingClickLinks").doc(token), now = Date.now();
  return db.runTransaction(async (tx) => {
    const link = await tx.get(linkRef);
    if (!link.exists || dateMs(link.get("expiresAt")) <= now) return null;
    const campaignId = String(link.get("campaignId"));
    const { ctaUrl } = renderMarketingEmail({ templateId: link.get("templateId"), campaignId, ctaUrl: link.get("ctaUrl") });
    // Public link scanners and forwarded messages never get account attribution.
    if (userId && link.get("userId") === userId && !link.get("accountClickedAt")) {
      const engagement = db.collection("marketingEngagement").doc(userId);
      const metric = db.collection("marketingCampaignMetrics").doc(campaignId);
      const recent = now - dateMs(link.get("sentAt")) <= 7 * 86_400_000;
      tx.update(linkRef, { accountClickedAt: new Date(now) });
      if (recent) tx.set(engagement, { campaignId, clickedAt: new Date(now), expiresAt: new Date(now + 8 * 86_400_000) });
      tx.set(metric, { accountClicks: FieldValue.increment(1), ...(/^journey-(?:reactivate_7|discover_14|winback_30)$/.test(campaignId) && recent ? { reactivated: FieldValue.increment(1) } : {}) }, { merge: true });
    }
    return ctaUrl;
  });
}
