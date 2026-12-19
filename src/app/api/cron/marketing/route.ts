import { timingSafeEqual } from "node:crypto";
import { runMarketingQueue } from "@/lib/marketing-queue";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const expected = Buffer.from(secret ? `Bearer ${secret}` : "");
  const supplied = Buffer.from(request.headers.get("authorization") || "");
  if (!expected.length || expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try { return Response.json(await runMarketingQueue(), { headers: { "Cache-Control": "no-store" } }); }
  catch { return Response.json({ error: "Marketing queue unavailable" }, { status: 503 }); }
}
