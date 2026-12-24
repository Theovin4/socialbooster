import Link from "next/link";
import { notFound } from "next/navigation";
import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin } from "@/lib/firebase/session";
import { getMarketingOverview, reviewAudience } from "@/lib/marketing-admin";
import { MARKETING_CAMPAIGN_COLLECTION, isMarketingSegment, isMarketingTemplate, marketingSegments, marketingTemplates, marketingTopics } from "@/lib/marketing";
import { inspectMarketingCapacity, marketingTransportReady } from "@/lib/marketing-delivery";
import { retentionJourneys } from "@/lib/marketing-journeys";
import { MARKETING_CONTROL, renderCampaignPreview } from "@/lib/marketing-queue";
import { cancelCampaign, confirmScheduledCreative, saveCampaignDraft, scheduleCampaign, sendCampaignTest, updateMarketingControl } from "../actions";
import { CREATIVE_RELEASE, creativeRevision, loadCreative } from "@/lib/marketing-template-store";
import { isEmailArt, emailArt } from "@/lib/marketing-creative";
import { EmailPreviews } from "../preview";

export const dynamic = "force-dynamic";
const base = "/admin/email-marketing";
const sections = new Set(["campaigns", "create", "templates", "audiences", "automations", "analytics", "suppression", "preferences", "settings"]);
const messages: Record<string, string> = {
  "creative-reviewed": "Updated campaign preview approved. Your existing schedule is unchanged.",
  "creative-changed": "The email changed. Open its preview to review the current version.",
  "invalid-content": "Review the campaign fields. A category is required.", "invalid-link": "Choose an approved Social Booster page for the button.", "invalid-subject": "Use an honest subject without reply prefixes, all-caps, or excessive punctuation.",
  "draft-saved": "Draft saved. Preview it before scheduling.", "review-schedule": "Confirm the content and choose a Lagos time between 10 minutes and 90 days from now.", "draft-locked": "Only local, unscheduled drafts can be changed.", "draft-changed": "This draft changed. Review it again before scheduling.",
  "audience-empty": "No eligible customers in the reviewed audience.", "scheduled-pending-delivery-gates": "Scheduled in Social Booster. Delivery waits for the next daily run and all safety gates.", "cancelled": "Campaign stopped. Emails already accepted by the provider cannot be recalled.",
  "controls-saved": "Updated marketing controls.", "delivery-gates-closed": "Sending is blocked by server configuration. See Settings before enabling.", "sender-or-capacity-unverified": "The verified sending domain or shared account headroom could not be confirmed.", "journey-review-required": "Confirm the journey’s content and timing first.",
  "test-accepted": "The test was accepted by Resend. Confirm that it arrives at the approved address.", "test-not-approved-or-configured": "Test sending is disabled or the address is not approved.", "test-already-attempted-today": "A test for that approved address has already been attempted today.", "test-not-sent": "Resend did not confirm this test. Check the account dashboard.", "legacy-cancel-in-resend": "Cancel this legacy broadcast directly in Resend; Social Booster could not confirm cancellation.",
};
const showDate = (value: { toDate?: () => Date } | undefined) => value?.toDate?.()?.toLocaleString("en-NG", { timeZone: "Africa/Lagos" }) || "—";
const number = (v: unknown) => typeof v === "number" ? v.toLocaleString("en-NG") : "0";
const rate = (n: unknown, d: unknown) => typeof n === "number" && typeof d === "number" && d > 0 ? `${(100 * n / d).toFixed(1)}%` : "—";

export default async function EmailMarketingSection({ params, searchParams }: { params: Promise<{ section: string }>; searchParams: Promise<{ notice?: string; id?: string; template?: string; segment?: string; check?: string }> }) {
  await requireAdmin();
  const { section } = await params, query = await searchParams;
  if (!sections.has(section)) notFound();
  const db = adminDb();
  const id = query.id && /^[0-9a-f-]{36}$/.test(query.id) ? query.id : undefined;
  const notify = query.notice && messages[query.notice] ? <p className="notice">{messages[query.notice]}</p> : null;

  if (section === "create") {
    const draft = id ? await db.collection(MARKETING_CAMPAIGN_COLLECTION).doc(id).get() : null;
    if (id && (!draft?.exists || draft.get("status") !== "draft" || draft.get("providerBroadcastId"))) notFound();
    const chosen = draft?.get("templateId") || query.template;
    const { template } = await loadCreative(db, isMarketingTemplate(chosen) ? chosen : "announcement");
    return <><h1 className="page-heading">{id ? "Edit campaign draft" : "Create campaign draft"}</h1>{notify}
      {!id ? <p className="muted">Open a starter from <Link href={`${base}/templates`}>Templates</Link> or customize these fields. Empty message fields use the selected template.</p> : null}
      <form action={saveCampaignDraft} className="glass card form-grid">
        {id ? <input type="hidden" name="id" value={id} /> : null}
        <label>Campaign name<input className="field" name="name" defaultValue={draft?.get("name") || template.name} required minLength={3} maxLength={100} /></label>
        <label>Template<select className="field" name="templateId" defaultValue={template.id}>{marketingTemplates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        <label>Audience<select className="field" name="segment" defaultValue={draft?.get("segment") || "eligible"}>{marketingSegments.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
        <label>Required subscribed category<select className="field" name="topic" required defaultValue={draft?.get("topic") || ""}><option value="" disabled>Choose a category</option>{marketingTopics.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select></label>
        <label>Subject<input className="field" name="subject" defaultValue={draft?.get("subject")} placeholder={template.subject} maxLength={120} /></label>
        <label>Preview text<input className="field" name="preheader" defaultValue={draft?.get("preheader")} placeholder={template.preheader} maxLength={180} /></label>
        <label className="form-span">Heading<input className="field" name="heading" defaultValue={draft?.get("heading")} placeholder={template.heading} maxLength={120} /></label>
        <label className="form-span">Message<textarea className="field" name="body" defaultValue={draft?.get("body")} placeholder={template.body} rows={6} maxLength={2000} /></label>
        <label>Button text<input className="field" name="ctaText" defaultValue={draft?.get("ctaText")} placeholder={template.ctaText} maxLength={60} /></label>
        <label>Button URL<input className="field" name="ctaUrl" defaultValue={draft?.get("ctaUrl")} placeholder={template.ctaUrl} maxLength={300} /></label>
        <label className="form-span">Campaign image<select className="field" name="imageId" defaultValue={isEmailArt(draft?.get("imageId")) ? draft?.get("imageId") : ""}><option value="">Use selected template image</option>{Object.entries(emailArt).map(([key, alt]) => <option key={key} value={key}>{alt}</option>)}</select></label>
        <div className="form-span"><button className="btn primary">Save draft and preview</button></div>
      </form></>;
  }

  if (section === "campaigns") {
    const [overview, draft] = await Promise.all([getMarketingOverview(), id ? db.collection(MARKETING_CAMPAIGN_COLLECTION).doc(id).get() : null]);
    const preview = draft?.exists && isMarketingTemplate(draft.get("templateId")) ? (() => { try { return renderCampaignPreview({ ...draft.data(), templateId: draft.get("templateId"), campaignId: draft.id }); } catch { return null; } })() : null;
    const revision = preview && draft ? creativeRevision(draft.get("templateId"), draft.data()) : null;
    return <><h1 className="page-heading">Campaigns</h1>{notify}{preview ? <><h2>Preview: {preview.subject}</h2><p>{preview.preheader}</p><p>Button: {preview.ctaText} → {new URL(preview.ctaUrl).pathname}</p><EmailPreviews email={preview} /></> : null}
      <p><Link href={`${base}/create`} className="btn primary">Create draft</Link></p>
      <div style={{ display: "grid", gap: 14 }}>{overview.campaigns.map((c) => <article key={c.id} className="glass card"><div className="section-head"><h2>{String(c.name || "Campaign")}</h2><span className="status-pill">{String(c.status).replaceAll("_", " ")}</span></div>
        <p>{String(c.subject || "Uses template subject")}</p><p className="muted">{number(c.recipientCount)} matching contact{c.recipientCount === 1 ? "" : "s"}{c.estimated ? " in the first 60 records reviewed; not a full count" : " at last review"}. Consent is checked again before delivery.</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}><Link className="btn" href={`${base}/campaigns?id=${c.id}`}>Preview</Link>{c.status === "draft" && !c.providerBroadcastId ? <Link className="btn" href={`${base}/create?id=${c.id}`}>Edit draft</Link> : null}</div>
        {id === c.id && preview && c.status === "draft" && !c.providerBroadcastId ? <form action={scheduleCampaign} className="form-grid" style={{ marginTop: 12 }}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="revision" value={revision || ""} /><label>Send after (Lagos time)<input className="field" type="datetime-local" name="scheduledAt" required /></label><label><input type="checkbox" name="confirmed" value="yes" required /> I reviewed this content and audience</label>{draft?.get("templateId") === "newsletter" ? <label><input type="checkbox" name="weekly" value="yes" /> Repeat weekly until cancelled</label> : null}<button className="btn primary">Schedule for the queue</button></form> : null}
        {id === c.id && revision && ["queue_scheduled", "queued"].includes(String(c.status)) && draft?.get("creativeRevision") !== revision ? <form action={confirmScheduledCreative} className="email-control"><input type="hidden" name="id" value={c.id} /><input type="hidden" name="revision" value={revision} /><label><input type="checkbox" name="confirmed" value="yes" required /> I reviewed the updated email</label><button className="btn">Approve updated campaign preview</button></form> : null}
        {id === c.id && marketingTransportReady() ? <form action={sendCampaignTest} className="form-grid" style={{ marginTop: 12 }}><input type="hidden" name="id" value={c.id} /><label>Approved test address<input className="field" name="recipient" type="email" required /></label><button className="btn">Send test</button></form> : null}
        {!['cancelled', 'sent'].includes(String(c.status)) ? <form action={cancelCampaign} style={{ marginTop: 12 }}><input type="hidden" name="id" value={c.id} /><button className="btn">Cancel campaign</button></form> : null}
      </article>)}{!overview.campaigns.length ? <p>No campaigns yet.</p> : null}</div></>;
  }

  if (section === "templates") return <><h1 className="page-heading">Templates</h1><div className="grid3">{marketingTemplates.map((t) => <article className="glass card" key={t.id}><h2>{t.name}</h2><p><strong>{t.subject}</strong></p><p className="muted">{t.body}</p><Link className="btn" href={`${base}/templates/${t.id}`}>Read and review template</Link></article>)}</div></>;
  if (section === "audiences") {
    const overview = await getMarketingOverview();
    const chosen = query.segment && isMarketingSegment(query.segment) ? query.segment : null;
    const sample = chosen ? await reviewAudience(chosen) : null;
    return <><h1 className="page-heading">Audiences</h1>{sample ? <p className="notice">{chosen?.replaceAll("_", " ")}: {number(sample.count)} matching {sample.estimated ? "in a bounded sample (not a total)" : "customers"}.</p> : null}<div className="grid3">{marketingSegments.map((s) => <article key={s.id} className="glass card"><h2>{s.label}</h2><p>{s.description}</p>{overview.counts[s.id] === undefined ? <Link className="btn" href={`${base}/audiences?segment=${s.id}`}>Check sample</Link> : <strong>{number(overview.counts[s.id])}</strong>}</article>)}</div></>;
  }
  if (section === "automations") {
    const control = await db.doc(MARKETING_CONTROL).get();
    const enabled = control.get("enabled") === true && control.get("creativeRelease") === CREATIVE_RELEASE;
    return <><h1 className="page-heading">Automations</h1>{notify}<p className="notice">Marketing is {enabled && marketingTransportReady() ? "resumed" : "paused"}. A shared cap allows at most two marketing messages in seven days and at least 24 hours between messages.</p>
      <form action={updateMarketingControl} className="glass card"><input type="hidden" name="mode" value={enabled ? "pause" : "resume"} />{!enabled ? <p><label><input name="confirmed" type="checkbox" value="yes" required /> I verified the sender, delivery webhooks, and audience controls.</label></p> : null}<button className="btn primary">{enabled ? "Pause all marketing" : "Resume marketing"}</button></form>
      <div className="grid3" style={{ marginTop: 18 }}>{retentionJourneys.map((j) => { const on = control.get(`journeys.${j.id}`) === true; return <article className="glass card email-journey" id={j.id} key={j.id}><h2>{j.label}</h2><p>Subscribed category: {j.topic.replaceAll("_", " ")} · {on ? "selected; check approval in preview" : "off"}</p><Link className="btn" aria-label={`Review template: ${j.label}`} href={`${base}/templates/${j.templateId}?journey=${j.id}`}>Review template</Link>{on ? <form action={updateMarketingControl} className="email-control"><input type="hidden" name="journey" value={j.id} /><input type="hidden" name="mode" value="journey_off" /><button className="btn">Turn off</button></form> : null}</article>; })}</div></>
  }
  if (section === "analytics") {
    const [metrics, history, acquisition] = await Promise.all([db.collection("marketingCampaignMetrics").orderBy("sent", "desc").limit(20).get(), db.collection("marketingDeliveryQueue").orderBy("finishedAt", "desc").limit(20).get(), db.collection("acquisitionLastTouchRollups").where("source", "==", "resend").limit(25).get()]);
    return <><h1 className="page-heading">Analytics and sending history</h1><p className="muted">Delivery comes from verified Resend events; opens are approximate and clicks can include link scanners. Deposits and repeat purchases use a seven-day email attribution window matched to a send. Deposits are not revenue.</p>
      <div className="grid3">{metrics.docs.map((doc) => <article key={doc.id} className="glass card"><h2>{doc.id.startsWith("journey-") ? doc.id.slice(8).replaceAll("_", " ") : <Link href={`${base}/campaigns?id=${doc.id}`}>Campaign details</Link>}</h2><p>Accepted: {number(doc.get("sent"))} · Delivered: {rate(doc.get("delivered"), doc.get("sent"))}</p><p>Bounced: {rate(doc.get("bounced"), doc.get("sent"))} · Signed-in clicks: {rate(doc.get("accountClicks"), doc.get("sent"))} · Provider clicks: {number(doc.get("clicked"))} · Opens (approx.): {number(doc.get("opened"))}</p><p>Unsubscribed: {rate(doc.get("unsubscribed"), doc.get("sent"))} · Complaints: {number(doc.get("complained"))} · Provider delivery failures: {number(doc.get("failed"))}</p><p>Attributed deposits: {number(doc.get("deposit"))} · Repeat orders: {number(doc.get("repeat_order"))} · Reactivated accounts: {number(doc.get("reactivated"))}</p></article>)}</div>
      <section className="glass card"><h2>Attributed registrations</h2><p>Existing acquisition reporting includes {number(acquisition.docs.filter((d) => d.get("medium") === "email").reduce((total, d) => total + Number(d.get("registrations") || 0), 0))} last-touch registrations across the first 25 matching source rollups. This is link attribution, not proof of delivery.</p></section>
      <section className="glass card"><h2>Recent terminal queue outcomes</h2>{history.docs.length ? <ul>{history.docs.map((j) => <li key={j.id}>{showDate(j.get("finishedAt"))} · {String(j.get("status"))} {j.get("reason") ? `— ${String(j.get("reason")).replaceAll("_", " ")}` : ""}</li>)}</ul> : <p>No outcomes yet.</p>}</section></>;
  }
  if (section === "suppression") {
    const data = await getMarketingOverview();
    return <><h1 className="page-heading">Suppression</h1><div className="glass card"><p>Unsubscribed: {data.unsubscribed} · Delivery or complaint suppression: {data.suppressed}</p><p>Customer preferences and verified provider events stop marketing. Administrators cannot override an unsubscribe or complaint from this screen.</p></div></>;
  }
  if (section === "preferences") return <><h1 className="page-heading">Preferences</h1><p>Every marketing email has its own no-login unsubscribe link. Customers can also choose their email categories from their <Link href="/dashboard/preferences">preferences page</Link>. Essential emails are separate.</p></>;
  const capacity = query.check === "yes" ? await inspectMarketingCapacity() : null;
  return <><h1 className="page-heading">Email settings</h1><div className="glass card"><p>Server delivery gates: {marketingTransportReady() ? "configured, subject to verification" : "disabled"}. The daily queue uses at most six delivery attempts per run. An approved test recipient is required for test delivery.</p><p>Published shared free-tier limit: 100 emails/day and 3,000/month. The queue reserves 50 daily and 1,000 monthly for non-marketing traffic.</p><Link className="btn" href={`${base}/settings?check=yes`} prefetch={false}>Check current Resend capacity</Link>{capacity ? <p className="notice">Sender: {capacity.domainVerified ? "verified" : "not verified"}. {capacity.quota ? `Shared usage: ${capacity.quota.dailyUsed}/${capacity.quota.dailyLimit} today, ${capacity.quota.monthlyUsed}/${capacity.quota.monthlyLimit} this month. Marketing headroom: ${capacity.quota.available}.` : "Live usage unavailable with the current credential; delivery remains blocked."}</p> : null}</div></>;
}
