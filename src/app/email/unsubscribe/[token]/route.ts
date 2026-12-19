import { unsubscribeMarketing } from "@/lib/marketing-queue";

const headers = { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow", "Content-Security-Policy": "default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'" };

export function GET() {
  // Link scanners must not unsubscribe someone by opening a GET link.
  return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Social Booster email preferences</title></head><body><main><h1>Stop optional Social Booster emails</h1><p>Account, security, wallet and order messages are unaffected.</p><form method="post"><button type="submit">Unsubscribe from marketing</button></form></main></body></html>', { headers });
}

export async function POST(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  // Same generic response for unknown, expired and consumed capabilities.
  try { await unsubscribeMarketing((await params).token); }
  catch { return new Response("Could not update your preferences right now. Please try again, or use your Social Booster dashboard.", { status: 503, headers }); }
  return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Social Booster email preferences</title></head><body><main><h1>Unsubscribe request handled</h1><p>Optional marketing is stopped for any current subscription connected to this link. You can also manage your preferences in your dashboard.</p><a href="/dashboard/preferences">Manage preferences</a></main></body></html>', { headers });
}
