import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { userExists } from "@/lib/db";
import { enqueue, PRIORITY } from "@/lib/jobs/queue";
import { InboundPayload } from "@/agent/jobs";

export const dynamic = "force-dynamic";

const Body = z.object({ businessId: z.string().min(1), message: InboundPayload });

/**
 * POST /api/webhooks/inbound  (header x-cron-secret: $AGENT_CRON_SECRET)
 * Body: { businessId, message: { channel, externalId, text, name?, handle?, phone?, city?, at? } }
 *
 * THE WEBHOOK SEAM. A customer message becomes an `inbound` job: the request returns at once and a
 * worker lets the CRM module answer. The idempotency key (business + platform message id) makes
 * platform retries harmless. Real Meta / WhatsApp webhooks will be thin adapters in front of this:
 * verify the platform signature, map page/phone id -> businessId, then call the same enqueue.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.AGENT_CRON_SECRET;
  if (!secret || req.headers.get("x-cron-secret") !== secret) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request", issues: parsed.error.issues }, { status: 400 });
  const { businessId, message } = parsed.data;
  if (!(await userExists(businessId))) return NextResponse.json({ error: "Unknown business" }, { status: 404 });

  const jobId = await enqueue({
    type: "inbound",
    businessId,
    payload: message,
    priority: PRIORITY.inbound,
    idempotencyKey: `inbound:${businessId}:${message.externalId}`,
  });
  return NextResponse.json({ ok: true, queued: jobId !== null, jobId });
}
