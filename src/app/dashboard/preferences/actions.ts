"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/firebase/session";
import { setMarketingPreference } from "@/lib/marketing-profile";
import { marketingTopics } from "@/lib/marketing";

export async function updateEmailPreferences(formData: FormData) {
  const user = await requireUser();
  const subscribed = formData.get("marketing") === "on";
  const topics = Object.fromEntries(marketingTopics.map((topic) => [topic.id, subscribed && formData.get(`topic_${topic.id}`) === "on"]));
  const result = await setMarketingPreference(user.uid, subscribed, "dashboard_preference_centre", topics).catch(() => null);
  revalidatePath("/dashboard/preferences");
  redirect(`/dashboard/preferences?notice=${!result || subscribed && !result.eligible ? "paused" : subscribed ? "subscribed" : "unsubscribed"}`);
}
