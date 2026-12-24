import { marketingTemplates, type MarketingTemplateId } from "./marketing";
import { emailArt, isEmailArt, type EmailArtId } from "./marketing-creative";

const escapeHtml = (value: string) => value.replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[character]!);

export type MarketingEmailInput = {
  templateId: MarketingTemplateId;
  subject?: string;
  preheader?: string;
  heading?: string;
  body?: string;
  imageId?: EmailArtId;
  ctaText?: string;
  ctaUrl?: string;
  campaignId: string;
  firstName?: string;
  unsubscribeUrl?: string;
  clickUrl?: string;
  previewAssets?: boolean;
};

const app = "https://www.socialbooster.net.ng";
const ctaPaths = /^(?:\/(?:services(?:\/SB-[A-F0-9]{16})?|pricing|dashboard(?:\/(?:wallet|orders|new-order|support|preferences))?|blog(?:\/[a-z0-9-]+)?|api-docs|resellers|acceptable-use|register|payments(?:\/crypto)?))?\/?$/;

function safeUrl(value: string | undefined, campaignId: string) {
  const url = new URL(value || "/dashboard", app);
  if (url.protocol !== "https:" || !["socialbooster.net.ng", "www.socialbooster.net.ng"].includes(url.hostname) || url.port || url.username || url.password || !ctaPaths.test(url.pathname)) throw new Error("Campaign links must use an approved page on the Social Booster domain");
  url.search = "";
  url.hash = "";
  url.searchParams.set("utm_source", "resend");
  url.searchParams.set("utm_medium", "email");
  url.searchParams.set("utm_campaign", campaignId);
  return url.toString();
}

export function renderMarketingEmail(input: MarketingEmailInput) {
  const template = marketingTemplates.find((item) => item.id === input.templateId);
  if (!template) throw new Error("Unknown marketing template");
  const imageId = isEmailArt(input.imageId) ? input.imageId : template.imageId;
  const assets = input.previewAssets === true ? "" : app;
  const clean = (value: string) => value.replace(/[\r\n\x00-\x1f\x7f]+/g, " ");
  const subject = clean(input.subject || template.subject).trim().slice(0, 120);
  const preheader = (input.preheader || template.preheader).trim().slice(0, 180);
  const heading = (input.heading || template.heading).trim().slice(0, 120);
  const body = (input.body || template.body).trim().slice(0, 2_000);
  const ctaText = (input.ctaText || template.ctaText).trim().slice(0, 60);
  const ctaUrl = safeUrl(input.ctaUrl || template.ctaUrl, input.campaignId);
  const tracked = input.clickUrl && /^https:\/\/www\.socialbooster\.net\.ng\/email\/click\/[0-9a-f-]{36}$/.test(input.clickUrl) ? input.clickUrl : ctaUrl;
  const name = input.firstName === undefined ? "{{{FIRST_NAME|there}}}" : clean(input.firstName).trim().slice(0, 60) || "there";
  const greeting = name === "there" ? "Hello" : `Hi ${name}`;
  const preference = `${app}/dashboard/preferences`;
  const unsubscribe = input.unsubscribeUrl || "{{{RESEND_UNSUBSCRIBE_URL}}}";
  const html = `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><meta charset="utf-8"></head><body style="margin:0;background:#07101f;font-family:Arial,sans-serif;color:#eef4ff"><div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${escapeHtml(preheader)}</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#07101f"><tr><td align="center" style="padding:26px 12px"><!--[if mso]><table role="presentation" width="600"><tr><td><![endif]--><table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#0d1930" style="max-width:600px;table-layout:fixed;overflow-wrap:anywhere;border:1px solid #24344f;border-radius:18px;color:#eef4ff"><tr><td style="padding:24px;border-bottom:1px solid #24344f"><img src="${assets}/icon-192.png" width="42" height="42" alt="Social Booster logo" style="vertical-align:middle;margin-right:12px"><strong style="font-size:20px">SOCIAL <span style="color:#55d9ff">BOOSTER</span></strong></td></tr><tr><td style="padding:0"><img src="${assets}/email-art/${imageId}.jpg" width="560" height="240" alt="${escapeHtml(emailArt[imageId])}" style="display:block;width:100%;max-width:600px;height:auto;border:0;color:#eef4ff;font-size:16px"></td></tr><tr><td style="padding:30px 24px"><p style="margin:0 0 12px;color:#8bdfff;font-size:15px;font-weight:bold">${escapeHtml(greeting)},</p><h1 style="margin:0 0 16px;font-size:26px;line-height:1.25">${escapeHtml(heading)}</h1><p style="margin:0;color:#b7c4d9;font-size:16px;line-height:1.65">${escapeHtml(body).replace(/\r?\n/g, "<br>")}</p><p style="margin:28px 0"><a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:14px 20px;border-radius:8px;background:#8bdfff;color:#07101f;text-decoration:none;font-weight:bold">${escapeHtml(ctaText)}</a></p></td></tr><tr><td style="padding:20px 24px;border-top:1px solid #24344f;color:#b7c4d9;font-size:13px;line-height:1.55">Social Booster · You’re receiving this because you opted in to optional email updates. <a style="color:#8bdfff" href="${escapeHtml(unsubscribe)}">Unsubscribe</a> or <a style="color:#8bdfff" href="${preference}">manage preferences</a>.</td></tr></table><!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>`;
  const text = `${preheader}\n\n${greeting},\n\n${heading}\n\n${body}\n\n${ctaText}: ${tracked}\n\nSocial Booster · You opted in to optional updates.\nUnsubscribe: ${unsubscribe}\nPreferences: ${preference}`;
  return { subject, preheader, html: tracked === ctaUrl ? html : html.replace(`href="${escapeHtml(ctaUrl)}"`, `href="${escapeHtml(tracked)}"`), text, ctaUrl, ctaText, imageId };
}
