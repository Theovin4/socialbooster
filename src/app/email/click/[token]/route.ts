import { currentUser } from "@/lib/firebase/session";
import { clickMarketingEmail } from "@/lib/marketing-events";

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const target = await clickMarketingEmail((await params).token, (await currentUser())?.uid).catch(() => null);
  return new Response(null, { status: 303, headers: { Location: target || "https://www.socialbooster.net.ng/dashboard", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow" } });
}
