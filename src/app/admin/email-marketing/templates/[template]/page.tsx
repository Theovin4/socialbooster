import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/firebase/session";
import { adminDb } from "@/lib/firebase/admin";
import { emailArt } from "@/lib/marketing-creative";
import { isMarketingTemplate, marketingTopics } from "@/lib/marketing";
import { findJourney, type JourneyId } from "@/lib/marketing-journeys";
import { renderCampaignPreview, MARKETING_CONTROL } from "@/lib/marketing-queue";
import { loadCreative } from "@/lib/marketing-template-store";
import { marketingTransportReady } from "@/lib/marketing-delivery";
import { updateTemplate, sendTemplateTest, updateMarketingControl } from "../../actions";
import { EmailPreviews } from "../../preview";

const base = "/admin/email-marketing";
const journeyDetails: Record<JourneyId, [string, string, string]> = {
  welcome: ["Help new customers understand where to start without asking them to pay.", "New accounts without funding or a completed order.", "During the first seven days after registration; stops after funding or an order."],
  first_deposit: ["Explain funding options and how to avoid a duplicate payment.", "Unfunded new customers with no order and no positive wallet balance.", "From day 2 through day 15 after registration; stops after verified funding or an order."],
  first_order: ["Explain the three checks to make before the first order.", "Funded customers with a positive available balance and no completed order.", "From day 1 through day 8 after funding; skips customers with an open order."],
  funded_wallet: ["Help customers compare options before using their wallet.", "Funded customers with a positive available balance and no completed order.", "From day 9 through day 30 after funding; skips customers with an open order."],
  post_delivery: ["Encourage customers to review their results before deciding on another order.", "Customers with a completed order and no open order.", "From day 2 through day 6 after the latest order completion."],
  reactivate_7: ["Point customers back to their workspace and order history.", "Customers with 7–13 days without recorded activity.", "Measured from the last sign-in, funding, order completion or registration, whichever is newest."],
  discover_14: ["Help returning customers find a relevant listing.", "Customers with 14–29 days without recorded activity.", "Measured from the latest recorded activity; stops if activity resumes."],
  winback_30: ["Let customers revisit the current catalogue without pressure.", "Customers with 30–59 days without recorded activity.", "Measured from the latest recorded activity; stops if activity resumes."],
  loyalty: ["Help frequent buyers reuse the details that worked.", "Customers with at least five completed orders.", "From day 7 through day 29 after the latest completed order; sent only once."],
  reseller: ["Introduce read-only API checks as a first step for repeat work.", "Resellers, API customers and registered reseller interest.", "From day 1 through day 29 after the latest opt-in or sign-in; sent only once."],
};
const notices: Record<string, string> = {
  saved: "Template saved. A changed version needs fresh approval before its journey can send.",
  restored: "Default content restored. Review this version before sending.",
  "invalid-content": "Check the required fields and length limits.",
  "invalid-link": "Use an approved Social Booster page for the button.",
  "creative-changed": "The template changed since you opened it. Review the current version and try again.",
  "test-not-approved": "Test sending is disabled or the recipient has not been approved.",
  "test-not-ready": "The sender or quota could not be confirmed, or Resend did not accept the test.",
  "test-limit": "A test has already been attempted to that address today.",
  "test-accepted": "Resend accepted the test. Check the approved inbox.",
};

export default async function MarketingTemplateReview({ params, searchParams }: { params: Promise<{ template: string }>; searchParams: Promise<{ journey?: string; notice?: string }> }) {
  await requireAdmin();
  const [{ template: id }, query] = await Promise.all([params, searchParams]);
  if (!isMarketingTemplate(id)) notFound();
  const journey = findJourney(query.journey);
  if (query.journey && (!journey || journey.templateId !== id)) notFound();
  const db = adminDb();
  const [{ template, customized, revision }, ctrl] = await Promise.all([loadCreative(db, id), journey ? db.doc(MARKETING_CONTROL).get() : null]);
  const email = renderCampaignPreview({ ...template, templateId: id, campaignId: journey ? `journey-${journey.id}` : "template-review" });
  const info = journey ? journeyDetails[journey.id] : null;
  const approved = journey && ctrl?.get(`journeys.${journey.id}`) === true && ctrl.get(`reviewedCreatives.${journey.id}`) === revision;
  const back = journey ? `${base}/automations#${journey.id}` : `${base}/templates`;
  const identity = <><input type="hidden" name="templateId" value={id} /><input type="hidden" name="revision" value={revision} />{journey ? <input type="hidden" name="journey" value={journey.id} /> : null}</>;
  return <>
    <p><Link className="btn" href={back}>{journey ? "Back to Automations" : "Back to Templates"}</Link></p>
    <h1 className="page-heading">{journey?.label || template.name}</h1>
    {query.notice && Object.hasOwn(notices, query.notice) ? <p className="notice" role="status">{notices[query.notice]}</p> : null}
    <section className="glass card email-review-meta" aria-label="Email details">
      <dl>
        <div><dt>Purpose</dt><dd>{info?.[0] || template.preheader}</dd></div>
        <div><dt>Audience</dt><dd>{info?.[1] || "The subscribed audience the admin selects for this draft."}</dd></div>
        <div><dt>Trigger and sending conditions</dt><dd>{info?.[2] || "Only after an admin reviews and schedules a campaign. No automatic sends from this template page."} Sending also requires current consent, the selected category, and capacity.</dd></div>
        <div><dt>Required subscription</dt><dd>{marketingTopics.find((t) => t.id === journey?.topic)?.label || "Choose a subscribed category when creating the campaign."}</dd></div>
        <div><dt>Subject</dt><dd>{email.subject}</dd></div><div><dt>Preview text</dt><dd>{email.preheader}</dd></div>
        <div><dt>Primary button</dt><dd>{email.ctaText} → <a href={email.ctaUrl}>{new URL(email.ctaUrl).pathname}</a></dd></div>
        <div><dt>Unsubscribe</dt><dd>Each delivered copy uses a unique no-login link. The example points to Email Preferences. Essential account messages are not affected.</dd></div>
      </dl>
    </section>
    <EmailPreviews email={email} />
    <section className="glass card"><h2>Edit template</h2><p>Changes apply to new drafts and future reviewed journey sends. Existing campaign content is kept.</p>
      <form action={updateTemplate} className="form-grid">
        {identity}
        <label>Subject<input className="field" name="subject" required maxLength={120} defaultValue={template.subject} /></label>
        <label>Preview text<input className="field" name="preheader" required maxLength={180} defaultValue={template.preheader} /></label>
        <label className="form-span">Heading<input className="field" name="heading" required maxLength={120} defaultValue={template.heading} /></label>
        <label className="form-span">Message<textarea className="field" name="body" required rows={6} maxLength={2000} defaultValue={template.body} /></label>
        <label>Button text<input className="field" name="ctaText" required maxLength={60} defaultValue={template.ctaText} /></label>
        <label>Button destination<input className="field" name="ctaUrl" required maxLength={300} defaultValue={template.ctaUrl} /></label>
        <label className="form-span">Campaign image<select className="field" name="imageId" defaultValue={template.imageId}>{Object.entries(emailArt).map(([key, alt]) => <option key={key} value={key}>{alt}</option>)}</select></label>
        <div className="form-span"><button className="btn primary">Save template</button></div>
      </form>
      {customized ? <form action={updateTemplate} className="email-control">{identity}<input type="hidden" name="mode" value="restore" /><button className="btn">Restore default template</button></form> : <p>Using the default template.</p>}
    </section>
    <section className="glass card"><h2>Test email</h2><p>Only an explicitly approved address can receive a test. This will not start a campaign.</p>
      {marketingTransportReady() ? <form action={sendTemplateTest} className="form-grid">{identity}<label>Approved test address<input type="email" name="recipient" className="field" required /></label><button className="btn">Send approved test</button></form> : <p>Test sending is disabled by the existing server delivery settings.</p>}
    </section>
    {journey ? <section className="glass card"><h2>Journey approval</h2><p>{approved ? "This version is approved." : "This version is not approved."} Approving does not resume global sending.</p>
      {!approved ? <form action={updateMarketingControl} className="email-control">{identity}<input type="hidden" name="mode" value="journey_on" /><label><input type="checkbox" name="confirmed" value="yes" required /> I reviewed this email and its audience</label><button className="btn">Approve this version</button></form> : null}
    </section> : <p><Link className="btn" href={`${base}/create?template=${id}`}>Create a draft from this template</Link></p>}
    <p><Link className="btn" href={back}>{journey ? "Back to Automations" : "Back to Templates"}</Link></p>
  </>;
}
