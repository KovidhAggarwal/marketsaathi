import { NextResponse, type NextRequest } from "next/server";
import { webhookSecret, webhookVerifyToken } from "./config";
import { handshake, routeEvents, verifySignature, type ParsedEvent } from "./webhooks";

// Shared body of /api/webhooks/meta and /api/webhooks/whatsapp.

export function webhookGet(req: NextRequest) {
  const challenge = handshake(req.nextUrl.searchParams, webhookVerifyToken());
  if (challenge === null) return new NextResponse("Forbidden", { status: 403 });
  return new NextResponse(challenge, { status: 200, headers: { "Content-Type": "text/plain" } });
}

export async function webhookPost(req: NextRequest, parse: (body: unknown) => ParsedEvent[]) {
  const secret = webhookSecret();
  if (!secret) return NextResponse.json({ error: "Webhook secret not configured" }, { status: 503 });
  const raw = await req.text(); // the signature is over the exact raw bytes: read before parsing
  if (!verifySignature(raw, req.headers.get("x-hub-signature-256"), secret)) {
    return NextResponse.json({ error: "Bad signature" }, { status: 401 });
  }
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Bad JSON" }, { status: 400 });
  }
  // Always 200 for well-signed events (even for unknown accounts), or Meta keeps retrying for 36 h.
  const report = await routeEvents(parse(body));
  return NextResponse.json({ ok: true, ...report });
}
