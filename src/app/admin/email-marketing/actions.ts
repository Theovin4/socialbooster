"use server";

import { createHash, randomUUID } from "node:crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/firebase/session";
import { adminDb } from "@/lib/firebase/admin";
import { MARKETING_CAMPAIGN_COLLECTION, isMarketingSegment, isMarketingTemplate, isMarketingTopic } from "@/lib/marketing";
import { reviewAudience } from "@/lib/marketing-admin";
import { deliverMarketing, inspectMarketingCapacity, marketingTransportReady } from "@/lib/marketing-delivery";
import { findJourney, retentionJourneys } from "@/lib/marketing-journeys";
import { MARKETING_CONTROL, renderCampaignPreview } from "@/lib/marketing-queue";
import { cancelResendBroadcast } from "@/lib/resend-marketing";
import { CREATIVE_RELEASE, creativeRevision, creativeSchema, loadCreative, marketingTemplateCollection } from "@/lib/marketing-template-store";
import { isEmailArt } from "@/lib/marketing-creative";

const base = "/admin/email-marketing";
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const draftSchema = z.object({
  name: z.string().trim().min(3).max(100), templateId: z.string().refine(isMarketingTemplate),
  segment: z.string().refine(isMarketingSegment), topic: z.string().refine(isMarketingTopic),
  subject: z.string().trim().max(120).optional(), preheader: z.string().trim().max(180).optional(),
  heading: z.string().trim().max(120).optional(), body: z.string().trim().max(2_000).optional(),
  ctaText: z.string().trim().max(60).optional(), ctaUrl: z.string().trim().max(300).optional(),
  imageId: z.union([z.custom<import("@/lib/marketing-creative").EmailArtId>(isEmailArt), z.literal("")]).optional(),
});

function refresh(section: string, notice: string): never {
  updateTag("marketing-overview");
  revalidatePath(base, "layout");
  redirect(`${base}/${section}?notice=${notice}`);
}

export async function saveCampaignDraft(formData: FormData) {
  const admin = await requireAdmin();
  const parsed = draftSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) refresh("create", "invalid-content");
  const d = parsed.data;
  const suppliedId = String(formData.get("id") || ""), id = suppliedId || randomUUID();
  if (!uuid.test(id)) refresh("create", "invalid-campaign");
  const subject = d.subject || "";
  if (/^(?:re|fwd):/i.test(subject) || /[!?]{3,}|[\r\n\x00-\x1f]/.test(subject) || (subject.replace(/[^a-z]/gi, "").length >= 8 && subject === subject.toUpperCase())) refresh("create", "invalid-subject");
  const db = adminDb(), ref = db.collection(MARKETING_CAMPAIGN_COLLECTION).doc(id);
  const { template } = await loadCreative(db, d.templateId);
  const checked = creativeSchema.safeParse({ ...template, ...Object.fromEntries(Object.entries(d).filter(([, v]) => v)) });
  if (!checked.success) refresh("create", "invalid-content");
  const fields = checked.data;
  try { renderCampaignPreview({ ...fields, templateId: d.templateId, campaignId: id }); } catch { refresh("create", "invalid-link"); }
  const audience = await reviewAudience(d.segment, d.topic);
  const saved = await db.runTransaction(async (tx) => {
    const existing = await tx.get(ref);
    if (suppliedId && (!existing.exists || existing.get("status") !== "draft" || existing.get("providerBroadcastId"))) return false;
    const content = { name: d.name, templateId: d.templateId, segment: d.segment, topic: d.topic, ...fields, recipientCount: audience.count, audienceEstimated: audience.estimated, deliveryEngine: "queue-v1", status: "draft", updatedAt: FieldValue.serverTimestamp() };
    if (suppliedId) tx.update(ref, content);
    else tx.create(ref, { ...content, createdBy: admin.uid, createdAt: FieldValue.serverTimestamp() });
    tx.create(db.collection("adminAuditLogs").doc(), { adminId: admin.uid, action: suppliedId ? "marketing_draft_updated" : "marketing_draft_created", campaignId: id, createdAt: FieldValue.serverTimestamp() });
    return true;
  });
  if (!saved) refresh("campaigns", "draft-locked");
  updateTag("marketing-overview");
  redirect(`${base}/campaigns?id=${id}&notice=draft-saved`);
}

export async function scheduleCampaign(form: FormData) {
  const admin = await requireAdmin();
  const id = String(form.get("id") || ""), local = String(form.get("scheduledAt") || "");
  const scheduled = /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(local) ? Date.parse(`${local}+01:00`) : NaN;
  if (!uuid.test(id) || !Number.isFinite(scheduled) || scheduled < Date.now() + 10 * 60_000 || scheduled > Date.now() + 90 * 86_400_000 || form.get("confirmed") !== "yes") refresh("campaigns", "review-schedule");
  const db = adminDb(), ref = db.collection(MARKETING_CAMPAIGN_COLLECTION).doc(id);
  const draft = await ref.get(), segment = draft.get("segment"), topic = draft.get("topic");
  if (!isMarketingSegment(segment) || !isMarketingTopic(topic)) refresh("campaigns", "invalid-audience");
  const templateId = draft.get("templateId");
  if (!isMarketingTemplate(templateId)) refresh("campaigns", "draft-unavailable");
  const revision = creativeRevision(templateId, draft.data());
  if (form.get("revision") !== revision) refresh("campaigns", "draft-changed");
  const audience = await reviewAudience(segment, topic);
  if (!audience.count && !audience.estimated) refresh("campaigns", "audience-empty");
  const scheduledOk = await db.runTransaction(async (tx) => {
    const c = await tx.get(ref);
    if (c.get("status") !== "draft" || c.get("providerBroadcastId") || c.get("deliveryEngine") !== "queue-v1" || !c.updateTime?.isEqual(draft.updateTime!)) return false;
    tx.update(ref, { status: "queue_scheduled", creativeRevision: revision, scheduledAt: Timestamp.fromMillis(scheduled), recurring: c.get("templateId") === "newsletter" && form.get("weekly") === "yes" ? "weekly" : null, cursor: null, recipientCount: audience.count, audienceEstimated: audience.estimated, updatedAt: FieldValue.serverTimestamp(), scheduledBy: admin.uid });
    tx.create(db.collection("adminAuditLogs").doc(), { adminId: admin.uid, action: "marketing_queue_scheduled", campaignId: id, createdAt: FieldValue.serverTimestamp() });
    return true;
  });
  refresh("campaigns", scheduledOk ? "scheduled-pending-delivery-gates" : "draft-changed");
}

export async function cancelCampaign(form: FormData) {
  const admin = await requireAdmin();
  const id = String(form.get("id") || "");
  if (!uuid.test(id)) refresh("campaigns", "invalid-campaign");
  const db = adminDb(), ref = db.collection(MARKETING_CAMPAIGN_COLLECTION).doc(id), existing = await ref.get();
  if (!existing.exists || existing.get("status") === "sent") refresh("campaigns", "cannot-cancel");
  if (existing.get("providerBroadcastId") && existing.get("status") === "scheduled") {
    if (!await cancelResendBroadcast(String(existing.get("providerBroadcastId"))).then(() => true, () => false)) refresh("campaigns", "legacy-cancel-in-resend");
  }
  const batch = db.batch();
  batch.update(ref, { status: "cancelled", cancelledBy: admin.uid, updatedAt: FieldValue.serverTimestamp() });
  batch.create(db.collection("adminAuditLogs").doc(), { adminId: admin.uid, action: "marketing_campaign_cancelled", campaignId: id, createdAt: FieldValue.serverTimestamp() });
  await batch.commit();
  refresh("campaigns", "cancelled");
}

export async function updateMarketingControl(form: FormData) {
  const admin = await requireAdmin();
  const mode = String(form.get("mode") || ""), journey = findJourney(form.get("journey"));
  if (!["pause", "resume", "journey_on", "journey_off"].includes(mode) || (mode.startsWith("journey") && !journey)) refresh("automations", "invalid-control");
  if (mode === "resume") {
    if (form.get("confirmed") !== "yes" || !marketingTransportReady()) refresh("automations", "delivery-gates-closed");
    const capacity = await inspectMarketingCapacity();
    if (!capacity.domainVerified || !capacity.quota?.available) refresh("automations", "sender-or-capacity-unverified");
  }
  if (mode === "journey_on" && form.get("confirmed") !== "yes") refresh("automations", "journey-review-required");
  const db = adminDb(), batch = db.batch();
  if (journey && mode === "journey_on") {
    const applied = await db.runTransaction(async (tx) => {
      const creative = await loadCreative(db, journey.templateId, tx);
      if (form.get("revision") !== creative.revision) return false;
      tx.set(db.doc(MARKETING_CONTROL), { journeys: { [journey.id]: true }, reviewedCreatives: { [journey.id]: creative.revision }, updatedAt: FieldValue.serverTimestamp(), updatedBy: admin.uid }, { merge: true });
      tx.create(db.collection("adminAuditLogs").doc(), { adminId: admin.uid, action: "marketing_journey_reviewed", journey: journey.id, createdAt: FieldValue.serverTimestamp() });
      return true;
    });
    redirect(`${base}/automations?notice=${applied ? "controls-saved" : "creative-changed"}#${journey.id}`);
  }
  const change = mode.startsWith("journey_") && journey ? { journeys: { [journey.id]: false } } : { enabled: mode === "resume", ...(mode === "resume" ? { creativeRelease: CREATIVE_RELEASE } : {}) };
  batch.set(db.doc(MARKETING_CONTROL), { ...change, updatedAt: FieldValue.serverTimestamp(), updatedBy: admin.uid }, { merge: true });
  batch.create(db.collection("adminAuditLogs").doc(), { adminId: admin.uid, action: `marketing_${mode}`, journey: journey?.id || null, createdAt: FieldValue.serverTimestamp() });
  await batch.commit();
  refresh("automations", "controls-saved");
}

export async function confirmScheduledCreative(form: FormData) {
  const admin = await requireAdmin(), id = String(form.get("id") || "");
  if (!uuid.test(id) || form.get("confirmed") !== "yes") refresh("campaigns", "draft-changed");
  const db = adminDb(), ref = db.collection(MARKETING_CAMPAIGN_COLLECTION).doc(id);
  const ok = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref), templateId = snap.get("templateId");
    if (snap.get("deliveryEngine") !== "queue-v1" || !["queue_scheduled", "queued"].includes(snap.get("status")) || !isMarketingTemplate(templateId)) return false;
    const revision = creativeRevision(templateId, snap.data());
    if (form.get("revision") !== revision) return false;
    tx.update(ref, { creativeRevision: revision, creativeReviewedAt: FieldValue.serverTimestamp(), creativeReviewedBy: admin.uid });
    return true;
  });
  refresh("campaigns", ok ? "creative-reviewed" : "draft-changed");
}

export async function updateTemplate(form: FormData) {
  const admin = await requireAdmin();
  const id = String(form.get("templateId") || ""), journey = findJourney(form.get("journey"));
  if (!isMarketingTemplate(id) || (journey && journey.templateId !== id)) refresh("templates", "invalid-content");
  const returnUrl = `${base}/templates/${id}${journey ? `?journey=${journey.id}` : "?"}`;
  const finish = (notice: string): never => {
    revalidatePath(base, "layout");
    redirect(`${returnUrl}${journey ? "&" : ""}notice=${notice}`);
  };
  const restore = form.get("mode") === "restore";
  const parsed = creativeSchema.safeParse(Object.fromEntries(form));
  if (!restore && !parsed.success) finish("invalid-content");
  if (!restore && parsed.success) { try { renderCampaignPreview({ ...parsed.data, templateId: id, campaignId: "preview" }); } catch { finish("invalid-link"); } }
  const db = adminDb(), ref = db.collection(marketingTemplateCollection).doc(id);
  const saved = await db.runTransaction(async (tx) => {
    const current = await loadCreative(db, id, tx);
    if (form.get("revision") !== current.revision) return false;
    if (restore) tx.delete(ref);
    else tx.set(ref, { ...parsed.data, updatedAt: FieldValue.serverTimestamp(), updatedBy: admin.uid });
    const dependent = retentionJourneys.filter((item) => item.templateId === id);
    if (dependent.length && creativeRevision(id, restore ? undefined : parsed.data) !== current.revision) {
      tx.set(db.doc(MARKETING_CONTROL), { reviewedCreatives: Object.fromEntries(dependent.map((item) => [item.id, FieldValue.delete()])) }, { merge: true });
    }
    tx.create(db.collection("adminAuditLogs").doc(), { adminId: admin.uid, action: restore ? "marketing_template_restored" : "marketing_template_saved", templateId: id, createdAt: FieldValue.serverTimestamp() });
    return true;
  });
  finish(!saved ? "creative-changed" : restore ? "restored" : "saved");
}

export async function sendTemplateTest(form: FormData) {
  const admin = await requireAdmin(), id = String(form.get("templateId") || ""), journey = findJourney(form.get("journey"));
  if (!isMarketingTemplate(id) || (journey && journey.templateId !== id)) refresh("templates", "invalid-content");
  const address = String(form.get("recipient") || "").trim().toLowerCase();
  const allowed = new Set((process.env.EMAIL_TEST_RECIPIENTS || "").split(",").map((v) => v.trim().toLowerCase()).filter(Boolean));
  const finish = (notice: string): never => redirect(`${base}/templates/${id}?notice=${notice}${journey ? `&journey=${journey.id}` : ""}`);
  if (!allowed.has(address) || !marketingTransportReady()) finish("test-not-approved");
  const capacity = await inspectMarketingCapacity();
  if (!capacity.domainVerified || !capacity.quota?.available) finish("test-not-ready");
  const db = adminDb(), { template, revision } = await loadCreative(db, id);
  if (form.get("revision") !== revision) finish("creative-changed");
  const digest = createHash("sha256").update(`${address}/${new Date().toISOString().slice(0, 10)}`).digest("hex");
  const slot = db.collection("marketingTestSlots").doc(digest);
  if (!await slot.create({ createdAt: FieldValue.serverTimestamp(), expiresAt: Timestamp.fromMillis(Date.now() + 2 * 86_400_000) }).then(() => true, () => false)) finish("test-limit");
  const rendered = renderCampaignPreview({ ...template, templateId: id, campaignId: `test-${id}` }, false);
  const result = await deliverMarketing({ ...rendered, subject: `[TEST] ${rendered.subject}`, key: `sb-marketing-test-${digest}`, to: address });
  await db.collection("adminAuditLogs").add({ adminId: admin.uid, templateId: id, action: result.ok ? "marketing_test_accepted" : "marketing_test_failed", createdAt: FieldValue.serverTimestamp() });
  finish(result.ok ? "test-accepted" : "test-not-ready");
}

export async function sendCampaignTest(form: FormData) {
  const admin = await requireAdmin();
  const id = String(form.get("id") || ""), recipient = String(form.get("recipient") || "").trim().toLowerCase();
  const allowed = new Set((process.env.EMAIL_TEST_RECIPIENTS || "").split(",").map((v) => v.trim().toLowerCase()).filter(Boolean));
  if (!uuid.test(id) || !allowed.has(recipient) || !marketingTransportReady()) refresh("campaigns", "test-not-approved-or-configured");
  const db = adminDb(), draft = await db.collection(MARKETING_CAMPAIGN_COLLECTION).doc(id).get();
  if (!draft.exists || !isMarketingTemplate(draft.get("templateId"))) refresh("campaigns", "draft-unavailable");
  const capacity = await inspectMarketingCapacity();
  if (!capacity.domainVerified || !capacity.quota?.available) refresh("campaigns", "sender-or-capacity-unverified");
  const digest = createHash("sha256").update(`${recipient}/${new Date().toISOString().slice(0, 10)}`).digest("hex");
  const slot = db.collection("marketingTestSlots").doc(digest);
  if (!await slot.create({ createdAt: FieldValue.serverTimestamp(), expiresAt: Timestamp.fromMillis(Date.now() + 2 * 86_400_000) }).then(() => true, () => false)) refresh("campaigns", "test-already-attempted-today");
  const rendered = renderCampaignPreview({ ...(draft.data() || {}), templateId: draft.get("templateId"), campaignId: `test-${id}` }, false);
  const outcome = await deliverMarketing({ ...rendered, subject: `[TEST] ${rendered.subject}`, key: `sb-marketing-test-${digest}`, to: recipient });
  await db.collection("adminAuditLogs").add({ adminId: admin.uid, campaignId: id, action: outcome.ok ? "marketing_test_accepted" : "marketing_test_failed", createdAt: FieldValue.serverTimestamp() });
  refresh("campaigns", outcome.ok ? "test-accepted" : "test-not-sent");
}
