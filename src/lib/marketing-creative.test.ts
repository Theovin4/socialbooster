import { statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { emailArt } from "./marketing-creative";
import { renderMarketingEmail } from "./marketing-email";
import { marketingTemplates } from "./marketing";
import { retentionJourneys } from "./marketing-journeys";
import { creativeRevision, resolveCreative } from "./marketing-template-store";

describe("email creative and review", () => {
  it("covers all templates with original lightweight art and readable text", () => {
    expect(marketingTemplates).toHaveLength(24);
    expect(new Set(marketingTemplates.map((t) => t.subject)).size).toBe(24);
    expect(retentionJourneys).toHaveLength(10);
    expect(retentionJourneys.every((j) => marketingTemplates.some((t) => t.id === j.templateId))).toBe(true);
    expect(new Set(retentionJourneys.map((j) => marketingTemplates.find((t) => t.id === j.templateId)?.ctaText)).size).toBe(10);
    for (const name of Object.keys(emailArt)) {
      const stat = statSync(new URL(`../../public/email-art/${name}.jpg`, import.meta.url));
      expect(stat.size).toBeLessThan(120_000);
      expect(stat.size).toBeGreaterThan(10_000);
    }
    for (const t of marketingTemplates) {
      const input = { templateId: t.id, campaignId: "fixture", firstName: "Preview", unsubscribeUrl: "https://www.socialbooster.net.ng/dashboard/preferences" };
      const delivery = renderMarketingEmail(input);
      const preview = renderMarketingEmail({ ...input, previewAssets: true });
      expect(delivery.html).toContain(`https://www.socialbooster.net.ng/email-art/${t.imageId}.jpg`);
      expect(delivery.html.replaceAll('src="https://www.socialbooster.net.ng/', 'src="/')).toBe(preview.html);
      expect(preview.text).toContain(t.body);
      expect(preview.text).toContain(delivery.ctaUrl);
      expect(delivery.html).toContain(`alt="${emailArt[t.imageId]}`);
    }
  });

  it("binds approval to exact material content and rejects unsafe stored overrides", () => {
    const { template } = resolveCreative("welcome");
    const revision = creativeRevision("welcome");
    expect(creativeRevision("welcome", { ...template })).toBe(revision);
    expect(creativeRevision("welcome", { ...template, imageId: "order" })).not.toBe(revision);
    expect(creativeRevision("welcome", { ...template, subject: "New subject" })).not.toBe(revision);
    expect(resolveCreative("welcome", { ...template, imageId: "https://tracker.example/pixel" }).revision).toBe(revision);
    expect(resolveCreative("welcome", { ...template, ctaUrl: "https://example.test" })).toMatchObject({ revision, customized: false });
  });
});
