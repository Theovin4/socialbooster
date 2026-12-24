import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { FieldPath, FieldValue, Timestamp, type DocumentData, type Firestore } from "firebase-admin/firestore";
import { adminAuth, adminDb } from "./firebase/admin";
import { MARKETING_CAMPAIGN_COLLECTION, MARKETING_PROFILE_COLLECTION, isMarketingSegment, isMarketingTemplate, isMarketingTopic, normalizeEmail } from "./marketing";
import { renderMarketingEmail } from "./marketing-email";
import { customerJourneys, dateMs, eligibleForSegment, findJourney, frequencyReservation, JOURNEY_SCAN_LIMIT, journeyOccurrence, MARKETING_SEND_BATCH, permitsTopic, sendRetry } from "./marketing-journeys";
import { deliverMarketing, inspectMarketingCapacity, marketingTransportReady } from "./marketing-delivery";
import { marketingSegmentQuery } from "./marketing-admin";
import { CREATIVE_RELEASE, creativeRevision, loadCreative, MARKETING_CONTROL } from "./marketing-template-store";

export { MARKETING_CONTROL };
const queue = "marketingDeliveryQueue", messages = "marketingDeliveryMessages";
const day = 86_400_000, minute = 60_000;
const app = "https://www.socialbooster.net.ng";
const validEmail = (value: string) => /^[^@\s]{1,64}@[^@\s]{1,189}$/.test(value);
const openOrderStatuses = ["submitting", "pending", "processing", "in_progress", "provider_confirmation_required"];
const key = (...parts: string[]) => createHash("sha256").update(JSON.stringify(parts)).digest("hex");
const stamp = (ms: number) => Timestamp.fromMillis(ms);
const logoPreviewUnsubscribe = `${app}/dashboard/preferences`;

async function facts(db: Firestore, userId: string, profile: DocumentData, wallet: boolean) {
  if (!wallet) return profile;
  const doc = await db.collection("wallets").doc(userId).get();
  const available = Number(doc.get("availableMinor") || 0);
  return { ...profile, availableMinor: doc.get("currency") === "NGN" && Number.isSafeInteger(available) ? Math.max(0, available) : 0 };
}

function matchesScheduled(campaign: DocumentData, profile: DocumentData, now: number) {
  return isMarketingSegment(campaign.segment) && isMarketingTopic(campaign.topic) && permitsTopic(profile, campaign.topic) && eligibleForSegment(profile, campaign.segment, now);
}

async function queueOne(db: Firestore, userId: string, data: DocumentData, now: number) {
  const id = key(userId, data.campaignId, data.occurrence);
  const batch = db.batch();
  // A once-only lifecycle journey stays deduplicated after queue TTL cleanup.
  if (data.kind === "journey" && data.occurrence === "once") batch.create(db.collection("marketingJourneyMarkers").doc(id), { createdAt: stamp(now) });
  batch.create(db.collection(queue).doc(id), { ...data, userId, status: "pending", wakeAt: stamp(now), createdAt: stamp(now), expiresAt: stamp(now + 28 * day), attempts: 0 });
  return batch.commit()
    .then(() => true).catch((error: { code?: unknown }) => { if (error.code === 6 || error.code === "already-exists") return false; throw error; });
}

async function enqueueJourneys(db: Firestore, control: DocumentData, now: number) {
  const flags = control.journeys || {};
  if (!Object.values(flags).includes(true)) return 0;
  const base = db.collection(MARKETING_PROFILE_COLLECTION).where("marketingEligible", "==", true).orderBy(FieldPath.documentId()).limit(JOURNEY_SCAN_LIMIT);
  const docs = await (control.journeyCursor ? base.startAfter(control.journeyCursor) : base).get();
  let added = 0;
  let lastId: string | null = null, scanned = 0;
  for (const doc of docs.docs) {
    lastId = doc.id;
    scanned += 1;
    const p = doc.data();
    const walletJourneys = p.completedOrderCount === 0 && ((p.walletFunded === true && (flags.first_order || flags.funded_wallet)) || (p.walletFunded === false && flags.first_deposit));
    const full = await facts(db, doc.id, p, Boolean(walletJourneys));
    const options = customerJourneys(full, flags, now, Number(full.availableMinor || 0));
    // One new job per profile per pass, even when several journeys overlap.
    for (const { journey, occurrence } of options) {
      const campaignId = `journey-${journey.id}`;
      if (await queueOne(db, doc.id, { kind: "journey", campaignId, journey: journey.id, occurrence }, now)) { added += 1; break; }
    }
    if (added >= MARKETING_SEND_BATCH) break;
  }
  const next = docs.size > scanned || docs.size === JOURNEY_SCAN_LIMIT ? lastId : null;
  if (control.journeyCursor !== next) await db.doc(MARKETING_CONTROL).set({ journeyCursor: next }, { merge: true });
  return added;
}

async function enqueueManual(db: Firestore, now: number) {
  const due = await db.collection(MARKETING_CAMPAIGN_COLLECTION).where("status", "==", "queue_scheduled").where("scheduledAt", "<=", stamp(now)).orderBy("scheduledAt").limit(2).get();
  let added = 0;
  for (const campaign of due.docs) {
    const c = campaign.data();
    if (c.deliveryEngine !== "queue-v1") continue; // Never replay old provider broadcasts.
    const base = c.segment === "new_registrations" || ["active", "at_risk", "inactive", "dormant", "inactive_7", "inactive_14", "inactive_30", "vip", "repeat", "frequent"].includes(c.segment) ? db.collection(MARKETING_PROFILE_COLLECTION).where("marketingEligible", "==", true) : marketingSegmentQuery(c.segment);
    const query = base.orderBy(FieldPath.documentId()).limit(JOURNEY_SCAN_LIMIT);
    const docs = await (c.cursor ? query.startAfter(c.cursor) : query).get();
    let lastId: string | null = null, scanned = 0;
    for (const doc of docs.docs) {
      lastId = doc.id;
      scanned += 1;
      const p = await facts(db, doc.id, doc.data(), c.segment === "wallet_available");
      if (matchesScheduled(c, p, now) && await queueOne(db, doc.id, { kind: "manual", campaignId: campaign.id, occurrence: String(dateMs(c.scheduledAt)), scheduledAt: c.scheduledAt }, now)) added += 1;
      if (added >= MARKETING_SEND_BATCH) break;
    }
    await db.runTransaction(async (tx) => {
      const fresh = await tx.get(campaign.ref);
      if (fresh.get("status") !== "queue_scheduled" || dateMs(fresh.get("scheduledAt")) !== dateMs(c.scheduledAt)) return;
      if (docs.size > scanned || docs.size === JOURNEY_SCAN_LIMIT) tx.update(campaign.ref, { cursor: lastId });
      else if (c.recurring === "weekly") tx.update(campaign.ref, { cursor: null, scheduledAt: stamp(Math.max(now + day, dateMs(c.scheduledAt) + 7 * day)), audienceQueuedAt: stamp(now) });
      else tx.update(campaign.ref, { cursor: null, status: "queued", audienceQueuedAt: stamp(now) });
    });
    if (added >= MARKETING_SEND_BATCH) break;
  }
  return added;
}

async function prepare(db: Firestore, docId: string, now: number) {
  const ref = db.collection(queue).doc(docId);
  return db.runTransaction(async (tx) => {
    const [job, ctrl] = await Promise.all([tx.get(ref), tx.get(db.doc(MARKETING_CONTROL))]);
    const j = job.data();
    if (!j || dateMs(j.wakeAt) > now || !["pending", "sending"].includes(j.status) || ctrl.get("enabled") !== true || ctrl.get("creativeRelease") !== CREATIVE_RELEASE) return null;
    const campaign = j.kind === "manual" ? await tx.get(db.collection(MARKETING_CAMPAIGN_COLLECTION).doc(j.campaignId)) : null;
    const profileRef = db.collection(MARKETING_PROFILE_COLLECTION).doc(j.userId);
    const profile = (await tx.get(profileRef)).data() || {};
    const journey = findJourney(j.journey);
    const c = campaign?.data();
    const templateId = journey?.templateId || c?.templateId;
    if (!isMarketingTemplate(templateId)) return null;
    const creative = journey ? await loadCreative(db, templateId, tx) : null;
    let revision: string;
    try { revision = creative?.revision || creativeRevision(templateId, c); } catch { return null; }
    const reviewed = journey ? ctrl.get(`reviewedCreatives.${journey.id}`) === revision : c?.creativeRevision === revision;
    if (!reviewed) {
      tx.update(ref, { wakeAt: stamp(now + day), reason: "awaiting_creative_review" });
      return null;
    }
    const needsWallet = c?.segment === "wallet_available" || ["first_deposit", "first_order", "funded_wallet"].includes(j.journey);
    const wallet = needsWallet ? await tx.get(db.collection("wallets").doc(j.userId)) : null;
    const available = wallet?.get("currency") === "NGN" ? Number(wallet.get("availableMinor") || 0) : 0;
    const noOrderJourney = ["welcome", "first_deposit", "first_order", "funded_wallet", "post_delivery"].includes(j.journey);
    const openOrder = noOrderJourney ? await tx.get(db.collection("orders").where("userId", "==", j.userId).where("status", "in", openOrderStatuses).limit(1)) : null;
    const email = typeof profile.email === "string" ? normalizeEmail(profile.email) : "";
    const addressOptOut = email ? await tx.get(db.collection("marketingAddressOptOuts").doc(key(email))) : null;
    const stillEligible = j.kind === "journey" ? journey && ctrl.get("journeys")?.[journey.id] === true && journeyOccurrence(journey.id, profile, now, available) === j.occurrence :
      c && ["queued", "queue_scheduled"].includes(c.status) && c.deliveryEngine === "queue-v1" && matchesScheduled(c, { ...profile, availableMinor: available }, now);
    const attempts = Number(j.attempts || 0), firstAttemptAt = dateMs(j.firstAttemptAt) || now;
    const stop = (reason: string) => { tx.update(ref, { status: "skipped", reason, firstName: FieldValue.delete(), wakeAt: FieldValue.delete(), finishedAt: stamp(now) }); return null; };
    if (!stillEligible || !validEmail(email) || addressOptOut?.exists || dateMs(j.expiresAt) <= now || (openOrder && !openOrder.empty)) return stop("not_eligible");
    if (j.emailKey && j.emailKey !== key(email)) return stop("address_changed");
    if ((j.status === "sending" || j.uncertain === true) && now >= firstAttemptAt + 20 * 60 * minute) return stop("unknown_delivery_no_resend");
    if (attempts >= 4) return stop("attempt_limit");
    const frequency = db.collection("marketingFrequency").doc(key(email));
    const f = await tx.get(frequency);
    const limit = frequencyReservation(f.get("history"), docId, now);
    if (!limit.allowed) { tx.update(ref, { wakeAt: stamp(limit.retryAt) }); return null; }
    const token = typeof j.unsubscribeToken === "string" ? j.unsubscribeToken : randomUUID();
    const clickToken = typeof j.clickToken === "string" ? j.clickToken : randomUUID();
    const firstName = String(j.firstName ?? profile.firstName ?? "").slice(0, 60);
    if (j.creativeRevision && j.creativeRevision !== revision) return stop("creative_changed_after_attempt");
    tx.set(frequency, { history: limit.recent, expiresAt: stamp(now + 8 * day) });
    if (!j.unsubscribeToken) tx.create(db.collection("marketingUnsubscribe").doc(token), { userId: j.userId, emailKey: key(email), campaignId: j.campaignId, expiresAt: stamp(now + 365 * day) });
    tx.update(ref, { status: "sending", attempts: attempts + 1, firstAttemptAt: stamp(firstAttemptAt), firstName, unsubscribeToken: token, clickToken, emailKey: key(email), creativeRevision: revision, wakeAt: stamp(now + 5 * minute) });
    return { ...j, email, firstName, token, clickToken, firstAttemptAt, attempts: attempts + 1, templateId, c, revision, content: creative?.template || c } as DocumentData & { email: string; firstName: string; token: string; clickToken: string; firstAttemptAt: number; attempts: number; templateId: typeof templateId };
  });
}

async function sendPrepared(db: Firestore, docId: string, now: number, deliver: typeof deliverMarketing) {
  const prepared = await prepare(db, docId, now);
  if (!prepared) return "skipped";
  const ref = db.collection(queue).doc(docId);
  // Recheck the verified auth address and account immediately before delivery.
  let user;
  try { user = await adminAuth().getUser(prepared.userId); }
  catch (error) { if ((error as { code?: string }).code !== "auth/user-not-found") throw error; }
  if (!user?.emailVerified || user.disabled || user.customClaims?.admin === true || normalizeEmail(user.email || "") !== prepared.email) {
    await ref.update({ status: "skipped", reason: "identity_unverified", firstName: FieldValue.delete(), wakeAt: FieldValue.delete(), finishedAt: stamp(now) }); return "skipped";
  }
  const [ctrl, profile, currentCampaign, addressOptOut] = await Promise.all([db.doc(MARKETING_CONTROL).get(), db.collection(MARKETING_PROFILE_COLLECTION).doc(user.uid).get(), prepared.kind === "manual" ? db.collection(MARKETING_CAMPAIGN_COLLECTION).doc(prepared.campaignId).get() : null, db.collection("marketingAddressOptOuts").doc(key(prepared.email)).get()]);
  const journey = findJourney(prepared.journey);
  const topic = journey?.topic || prepared.c?.topic;
  if (ctrl.get("enabled") !== true || ctrl.get("creativeRelease") !== CREATIVE_RELEASE) { await ref.update({ status: "pending", wakeAt: stamp(now + minute) }); return "skipped"; }
  if (addressOptOut.exists || !isMarketingTopic(topic) || !permitsTopic(profile.data() || {}, topic) || profile.get("email") !== prepared.email || (journey && (ctrl.get("journeys")?.[journey.id] !== true || ctrl.get(`reviewedCreatives.${journey.id}`) !== prepared.revision)) || (currentCampaign && (currentCampaign.get("status") === "cancelled" || currentCampaign.get("creativeRevision") !== prepared.revision))) {
    await ref.update({ status: "skipped", reason: "stopped_before_delivery", wakeAt: FieldValue.delete(), firstName: FieldValue.delete(), finishedAt: stamp(now) }); return "skipped";
  }
  const unsubscribe = `${app}/email/unsubscribe/${prepared.token}`;
  const result = renderMarketingEmail({ ...prepared.content, templateId: prepared.templateId, campaignId: prepared.campaignId, firstName: prepared.firstName, unsubscribeUrl: unsubscribe, clickUrl: `${app}/email/click/${prepared.clickToken}` });
  const sent = await deliver({ ...result, to: prepared.email, key: `sb-marketing-${docId}`, unsubscribe });
  if (sent.ok) {
    const batch = db.batch();
    batch.update(ref, { status: "sent", wakeAt: FieldValue.delete(), finishedAt: stamp(now), firstName: FieldValue.delete() });
    batch.set(db.collection(messages).doc(sent.id), { campaignId: prepared.campaignId, expiresAt: stamp(now + 90 * day) });
    batch.set(db.collection("marketingClickLinks").doc(prepared.clickToken), { userId: prepared.userId, campaignId: prepared.campaignId, templateId: prepared.templateId, ctaUrl: result.ctaUrl, sentAt: stamp(prepared.firstAttemptAt), expiresAt: stamp(now + 35 * day) });
    batch.set(db.collection("marketingCampaignMetrics").doc(prepared.campaignId), { sent: FieldValue.increment(1), updatedAt: stamp(now) }, { merge: true });
    await batch.commit();
    return "sent";
  }
  const utc = new Date(now);
  const reset = sent.quota === "month" ? Date.UTC(utc.getUTCFullYear(), utc.getUTCMonth() + 1, 1) : sent.quota === "day" ? Math.floor(now / day) * day + day : undefined;
  const retry = sendRetry({ ...sent, attempts: prepared.attempts, firstAttemptAt: prepared.firstAttemptAt, now, quotaReset: reset, definite: sent.definite && prepared.uncertain !== true });
  await ref.update({ status: retry ? "pending" : "failed", uncertain: prepared.uncertain === true || !sent.definite, reason: sent.reason, wakeAt: retry ? stamp(retry) : FieldValue.delete(), ...(retry ? {} : { finishedAt: stamp(now), firstName: FieldValue.delete() }) });
  return sent.quota || sent.reason === "rate_limited" ? "limited" : retry ? "retry" : "failed";
}

export async function runMarketingQueue(now = Date.now(), sandbox?: { deliver: typeof deliverMarketing; capacity: typeof inspectMarketingCapacity }) {
  const emulator = process.env.FIREBASE_PROJECT_ID === "demo-socialbooster-email-release" && process.env.FIRESTORE_EMULATOR_HOST === "127.0.0.1:8086" && process.env.FIREBASE_AUTH_EMULATOR_HOST === "127.0.0.1:9099" && !process.env.VERCEL_ENV && !process.env.FIREBASE_PRIVATE_KEY && !process.env.RESEND_API_KEY;
  if (sandbox ? !emulator : !marketingTransportReady()) return { state: "disabled" };
  const db = adminDb(), control = db.doc(MARKETING_CONTROL);
  const lock = db.doc("marketingSettings/lease"), owner = randomUUID();
  const settings = await db.runTransaction(async (tx) => {
    const [l, c] = await Promise.all([tx.get(lock), tx.get(control)]);
    if (c.get("enabled") !== true || c.get("creativeRelease") !== CREATIVE_RELEASE || dateMs(l.get("until")) > now) return null;
    tx.set(lock, { owner, until: stamp(now + 2 * minute) });
    return c.data()!;
  });
  if (!settings) return { state: "paused_or_busy" };
  try {
    const pending = await db.collection(queue).where("wakeAt", "<=", stamp(now)).orderBy("wakeAt").limit(MARKETING_SEND_BATCH).get();
    const added = pending.empty ? (now % (2 * day) >= day ? await enqueueManual(db, now) + await enqueueJourneys(db, settings, now) : await enqueueJourneys(db, settings, now) + await enqueueManual(db, now)) : 0;
    const jobs = added ? await db.collection(queue).where("wakeAt", "<=", stamp(now)).orderBy("wakeAt").limit(MARKETING_SEND_BATCH).get() : pending;
    if (jobs.empty) return { state: "empty" };
    const { domainVerified, quota } = await (sandbox?.capacity || inspectMarketingCapacity)();
    if (!domainVerified || !quota || !quota.available) return { state: "capacity_blocked" };
    let count = 0;
    for (const job of jobs.docs.slice(0, quota.available)) {
      if (Date.now() >= now + 40_000) break;
      const status = await sendPrepared(db, job.id, Math.max(now, Date.now()), sandbox?.deliver || deliverMarketing);
      if (status === "sent") count += 1;
      if (status === "limited" || status === "retry") break;
    }
    return { state: "processed", sent: count };
  } finally {
    await db.runTransaction(async (tx) => { if ((await tx.get(lock)).get("owner") === owner) tx.delete(lock); });
  }
}

export async function unsubscribeMarketing(token: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(token)) return;
  const db = adminDb();
  await db.runTransaction(async (tx) => {
    const link = await tx.get(db.collection("marketingUnsubscribe").doc(token));
    if (!link.exists || dateMs(link.get("expiresAt")) <= Date.now()) return;
    const profile = await tx.get(db.collection(MARKETING_PROFILE_COLLECTION).doc(link.get("userId")));
    if (typeof profile.get("email") !== "string" || link.get("emailKey") !== key(normalizeEmail(profile.get("email"))) || profile.get("marketingConsent") !== true) return;
    const preferences = db.collection("marketingAddressOptOuts").doc(String(link.get("emailKey")));
    tx.set(preferences, { optedOutAt: FieldValue.serverTimestamp() }, { merge: true });
    tx.update(profile.ref, { marketingConsent: false, marketingEligible: false, marketingStatus: "unsubscribed", consentSource: "email_unsubscribe", consentUpdatedAt: FieldValue.serverTimestamp() });
    tx.set(db.collection("marketingCampaignMetrics").doc(link.get("campaignId")), { unsubscribed: FieldValue.increment(1) }, { merge: true });
  });
}

export function renderCampaignPreview(input: Parameters<typeof renderMarketingEmail>[0], localAssets = true) {
  return renderMarketingEmail({ ...input, firstName: "Preview", unsubscribeUrl: logoPreviewUnsubscribe, previewAssets: localAssets });
}
