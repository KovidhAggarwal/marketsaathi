import type { NextRequest } from "next/server";
import { webhookGet, webhookPost } from "@/lib/meta/webhook-route";
import { parseMetaWebhook } from "@/lib/meta/webhooks";

export const dynamic = "force-dynamic";

/**
 * Meta webhooks for Facebook Pages (object "page": Messenger messages, feed comments) and Instagram
 * (object "instagram": Direct messages, comments). GET = subscription handshake, POST = events, checked
 * with X-Hub-Signature-256 and turned into `inbound` jobs for the business that owns the Page / IG account.
 */
export function GET(req: NextRequest) {
  return webhookGet(req);
}

export function POST(req: NextRequest) {
  return webhookPost(req, parseMetaWebhook);
}
