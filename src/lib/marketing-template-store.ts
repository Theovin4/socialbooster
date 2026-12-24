import "server-only";
import { createHash } from "node:crypto";
import type { DocumentData, Firestore, Transaction } from "firebase-admin/firestore";
import { z } from "zod";
import { isEmailArt } from "./marketing-creative";
import { renderMarketingEmail } from "./marketing-email";
import { marketingTemplates, type MarketingTemplateId } from "./marketing";

export const MARKETING_CONTROL = "marketingSettings/delivery";
export const CREATIVE_RELEASE = "email-creative-2026-12-v1";
export const marketingTemplateCollection = "marketingTemplateOverrides";
export const creativeSchema = z.object({
  subject: z.string().trim().min(3).max(120).refine((v) => !/^(?:re|fwd):|[\r\n\x00-\x1f]|[!?]{3,}/i.test(v)),
  preheader: z.string().trim().min(3).max(180), heading: z.string().trim().min(3).max(120),
  body: z.string().trim().min(10).max(2_000), ctaText: z.string().trim().min(2).max(60),
  ctaUrl: z.string().trim().min(1).max(300), imageId: z.custom<import("./marketing-creative").EmailArtId>(isEmailArt),
});

export function resolveCreative(id: MarketingTemplateId, override?: DocumentData) {
  const original = marketingTemplates.find((t) => t.id === id)!;
  const parsed = creativeSchema.safeParse(override);
  const candidate = parsed.success ? parsed.data : original;
  let template = { ...original, ...candidate };
  try { renderMarketingEmail({ ...template, templateId: id, campaignId: "validate" }); } catch { template = original; }
  return { template, customized: template !== original && parsed.success, revision: creativeRevision(id, template) };
}

export function creativeRevision(id: MarketingTemplateId, data?: DocumentData) {
  const email = renderMarketingEmail({ ...data, templateId: id, campaignId: "review", firstName: "Preview", unsubscribeUrl: "https://www.socialbooster.net.ng/dashboard/preferences" });
  return createHash("sha256").update(JSON.stringify([CREATIVE_RELEASE, email.subject, email.preheader, email.html, email.text])).digest("hex");
}

export async function loadCreative(db: Firestore, id: MarketingTemplateId, tx?: Transaction) {
  const ref = db.collection(marketingTemplateCollection).doc(id);
  return resolveCreative(id, (tx ? await tx.get(ref) : await ref.get()).data());
}
