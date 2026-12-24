import { randomUUID } from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import { expect, it, vi } from "vitest";
import { adminAuth, adminDb } from "./firebase/admin";
import { applyMarketingEvent, clickMarketingEmail, countVerifiedEmailConversion } from "./marketing-events";
import { MARKETING_CONTROL, runMarketingQueue, unsubscribeMarketing } from "./marketing-queue";
import { CREATIVE_RELEASE, creativeRevision } from "./marketing-template-store";
import { GET as runRoute } from "../app/api/cron/marketing/route";
import { GET as confirmUnsubscribe } from "../app/email/unsubscribe/[token]/route";

const safe = process.env.FIREBASE_PROJECT_ID === "demo-socialbooster-email-release" && process.env.FIRESTORE_EMULATOR_HOST === "127.0.0.1:8086" && process.env.FIREBASE_AUTH_EMULATOR_HOST === "127.0.0.1:9099" && !process.env.VERCEL_ENV && !process.env.FIREBASE_PRIVATE_KEY && !process.env.RESEND_API_KEY;

it("rejects unauthenticated cron calls and does not send from a local or preview build", async () => {
  expect((await runRoute(new Request("http://localhost/api/cron/marketing"))).status).toBe(401);
  expect((await confirmUnsubscribe()).status).toBe(200);
  if (process.env.VERCEL_ENV !== "production") expect(await runMarketingQueue()).toMatchObject({ state: "disabled" });
});

it.skipIf(!safe)("schedules and delivers one synthetic recipient, deduplicates, attributes activity and honors unsubscribe before the next send", async () => {
  const db = adminDb(), day = 86_400_000, now = Date.now();
  // Clear only this opted-in, fixed loopback demo project's fixtures between runs.
  const reset = await fetch("http://127.0.0.1:8086/emulator/v1/projects/demo-socialbooster-email-release/databases/(default)/documents", { method: "DELETE", redirect: "error" });
  expect(reset.ok).toBe(true);
  const auth = await adminAuth().createUser({ email: `${randomUUID()}@example.test`, emailVerified: true, displayName: "Synthetic Test" });
  const profile = db.collection("marketingProfiles").doc(auth.uid);
  const eligible = { email: auth.email, firstName: "Synthetic", marketingConsent: true, marketingEligible: true, emailStatus: "active", marketingStatus: "active", topicPreferences: { guides: true }, createdAt: Timestamp.fromMillis(now - 8 * day), walletFunded: true, completedOrderCount: 0 };
  await profile.set(eligible);
  await db.doc(MARKETING_CONTROL).set({ enabled: true, journeys: { reactivate_7: true } });
  expect(await runMarketingQueue(Date.now(), { deliver: vi.fn(), capacity: vi.fn() })).toMatchObject({ state: "paused_or_busy" });
  await db.doc(MARKETING_CONTROL).set({ creativeRelease: CREATIVE_RELEASE, reviewedCreatives: { reactivate_7: creativeRevision("reactivation") } }, { merge: true });
  const deliver = vi.fn(async () => ({ ok: true as const, id: randomUUID() }));
  const capacity = vi.fn(async () => ({ domainVerified: true, quota: { available: 1, dailyUsed: 10, dailyLimit: 100, monthlyUsed: 20, monthlyLimit: 3000 } }));
  const sandbox = { deliver, capacity };
  const start = Date.now();
  expect(await runMarketingQueue(start, { ...sandbox, capacity: vi.fn(async () => ({ domainVerified: false, quota: null })) })).toMatchObject({ state: "capacity_blocked" });
  expect(deliver).not.toHaveBeenCalled();
  expect(await runMarketingQueue(Date.now(), sandbox)).toMatchObject({ sent: 1 });
  expect(await runMarketingQueue(Date.now(), sandbox)).toMatchObject({ state: "empty" });
  expect(deliver).toHaveBeenCalledTimes(1);
  const send = (deliver.mock.calls as unknown as Array<[{ text: string; unsubscribe: string; to: string }]>)[0][0];
  expect(send.to).toBe(auth.email);
  const click = send.text.match(/email\/click\/([0-9a-f-]+)/)?.[1];
  expect(click).toBeTruthy();
  const capture = await clickMarketingEmail(click!, undefined);
  expect(capture).toContain("utm_campaign=journey-reactivate_7");
  const metrics = db.doc("marketingCampaignMetrics/journey-reactivate_7");
  expect((await metrics.get()).get("accountClicks")).toBeUndefined();
  await clickMarketingEmail(click!, auth.uid);
  await clickMarketingEmail(click!, auth.uid);
  await countVerifiedEmailConversion(auth.uid, {}, "deposit", "synthetic-deposit");
  await countVerifiedEmailConversion(auth.uid, {}, "deposit", "synthetic-deposit");
  expect((await metrics.get()).data()).toMatchObject({ accountClicks: 1, reactivated: 1, deposit: 1 });
  const providerId = (await deliver.mock.results[0].value).id;
  await applyMarketingEvent("email.delivered", "fixture-event1", { email_id: providerId });
  await applyMarketingEvent("email.delivered", "fixture-event2", { email_id: providerId });
  expect((await metrics.get()).get("delivered")).toBe(1);
  const id = randomUUID(), campaign = db.collection("marketingCampaigns").doc(id);
  await campaign.set({ status: "queue_scheduled", deliveryEngine: "queue-v1", scheduledAt: Timestamp.fromMillis(Date.now() - 1), topic: "guides", segment: "eligible", templateId: "education", creativeRevision: creativeRevision("education") });
  await runMarketingQueue(Date.now(), sandbox);
  expect((await campaign.get()).get("status")).toBe("queued");
  await unsubscribeMarketing(send.unsubscribe.split("/").at(-1)!);
  expect((await profile.get()).data()).toMatchObject({ marketingConsent: false, marketingEligible: false });
  await runMarketingQueue(Date.now() + day + 60_000, sandbox);
  expect(deliver).toHaveBeenCalledTimes(1);
  expect((await metrics.get()).get("unsubscribed")).toBe(1);
}, 30_000);
