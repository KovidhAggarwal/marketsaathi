import type { NextRequest } from "next/server";
import { webhookGet, webhookPost } from "@/lib/meta/webhook-route";
import { parseWhatsAppWebhook } from "@/lib/meta/webhooks";

export const dynamic = "force-dynamic";

/**
 * WhatsApp Cloud API webhooks (object "whatsapp_business_account", field "messages"). The business is
 * found from value.metadata.phone_number_id. Same signature check as the Meta route.
 */
export function GET(req: NextRequest) {
  return webhookGet(req);
}

export function POST(req: NextRequest) {
  return webhookPost(req, parseWhatsAppWebhook);
}
