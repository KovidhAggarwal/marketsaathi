import { createHmac, timingSafeEqual } from "crypto";
import type { z } from "zod";
import type { InboundPayload } from "@/agent/jobs";
import { enqueue, PRIORITY } from "@/lib/jobs/queue";
import { businessFor, saveInboundRef, type LinkKind } from "./accounts";

// Meta + WhatsApp webhooks: signature check (X-Hub-Signature-256 = HMAC-SHA256(raw body, app secret)),
// payload parsing into InboundPayload, and routing page / IG / phone id -> business -> `inbound` job.
// Meta retries for up to 36 h and batches, so every event gets an idempotency key.

export type Inbound = z.infer<typeof InboundPayload>;

export function signBody(rawBody: string, secret: string): string {
  return `sha256=${createHmac("sha256", secret).update(rawBody, "utf8").digest("hex")}`;
}

/** Constant-time check of the X-Hub-Signature-256 header against the raw body. */
export function verifySignature(rawBody: string, header: string | null, secret: string): boolean {
  if (!header || !header.startsWith("sha256=")) return false;
  const expected = Buffer.from(signBody(rawBody, secret));
  const got = Buffer.from(header);
  return expected.length === got.length && timingSafeEqual(expected, got);
}

/** GET handshake: echo hub.challenge when the verify token matches. */
export function handshake(params: URLSearchParams, verifyToken: string | null): string | null {
  if (!verifyToken) return null;
  if (params.get("hub.mode") !== "subscribe" || params.get("hub.verify_token") !== verifyToken) return null;
  return params.get("hub.challenge");
}

export type ParsedEvent = {
  link: { kind: LinkKind; id: string };
  message: Inbound;
  ref: { accountId: string; senderId: string; commentId?: string };
};

const isoFrom = (t: unknown) => {
  const n = typeof t === "number" ? t : typeof t === "string" && /^\d+$/.test(t) ? Number(t) : NaN;
  if (Number.isFinite(n)) return new Date(n < 1e12 ? n * 1000 : n).toISOString();
  if (typeof t === "string" && !Number.isNaN(Date.parse(t))) return new Date(t).toISOString();
  return undefined;
};

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : undefined);

/** Messenger / Instagram Direct / comments, for objects "page" and "instagram". */
export function parseMetaWebhook(body: unknown): ParsedEvent[] {
  const b = obj(body);
  const isIg = b.object === "instagram";
  if (b.object !== "page" && !isIg) return [];
  const out: ParsedEvent[] = [];
  for (const e of arr(b.entry)) {
    const entry = obj(e);
    const accountId = str(entry.id);
    if (!accountId) continue;
    const link = { kind: (isIg ? "ig_user" : "fb_page") as LinkKind, id: accountId };

    for (const m of arr(entry.messaging)) {
      const ev = obj(m);
      const msg = obj(ev.message);
      const senderId = str(obj(ev.sender).id);
      const mid = str(msg.mid);
      if (!senderId || !mid || msg.is_echo || senderId === accountId) continue; // our own replies echo back
      const text = str(msg.text) ?? (arr(msg.attachments).length ? "[sent a photo or file]" : undefined);
      if (!text) continue;
      out.push({
        link,
        ref: { accountId, senderId },
        message: {
          channel: isIg ? "instagram_dm" : "facebook",
          externalId: mid,
          text: text.slice(0, 4000),
          name: "Customer",
          handle: undefined,
          at: isoFrom(ev.timestamp),
        },
      });
    }

    for (const c of arr(entry.changes)) {
      const ch = obj(c);
      const v = obj(ch.value);
      if (isIg && ch.field === "comments") {
        const from = obj(v.from);
        const id = str(v.id);
        const text = str(v.text);
        const senderId = str(from.id);
        if (!id || !text || !senderId || senderId === accountId) continue;
        const username = str(from.username);
        out.push({
          link,
          ref: { accountId, senderId, commentId: id },
          message: { channel: "instagram_comment", externalId: id, text, name: username ?? "Customer", handle: username && `@${username}`, at: isoFrom(entry.time) },
        });
      }
      if (!isIg && ch.field === "feed" && v.item === "comment" && v.verb === "add") {
        const from = obj(v.from);
        const id = str(v.comment_id);
        const text = str(v.message);
        const senderId = str(from.id);
        if (!id || !text || !senderId || senderId === accountId) continue;
        out.push({
          link,
          ref: { accountId, senderId, commentId: id },
          message: { channel: "facebook", externalId: id, text, name: str(from.name) ?? "Customer", at: isoFrom(v.created_time) },
        });
      }
    }
  }
  return out;
}

/** WhatsApp Cloud API: object "whatsapp_business_account", field "messages". Status updates are ignored. */
export function parseWhatsAppWebhook(body: unknown): ParsedEvent[] {
  const b = obj(body);
  if (b.object !== "whatsapp_business_account") return [];
  const out: ParsedEvent[] = [];
  for (const e of arr(b.entry)) {
    for (const c of arr(obj(e).changes)) {
      const ch = obj(c);
      if (ch.field !== "messages") continue;
      const v = obj(ch.value);
      const phoneNumberId = str(obj(v.metadata).phone_number_id);
      if (!phoneNumberId) continue;
      const names = new Map(arr(v.contacts).map((x) => [str(obj(x).wa_id), str(obj(obj(x).profile).name)]));
      for (const m of arr(v.messages)) {
        const msg = obj(m);
        const from = str(msg.from);
        const id = str(msg.id);
        if (!from || !id) continue;
        const type = str(msg.type);
        const text =
          type === "text"
            ? str(obj(msg.text).body)
            : type === "button"
              ? str(obj(msg.button).text)
              : type === "interactive"
                ? str(obj(obj(msg.interactive).button_reply).title) ?? str(obj(obj(msg.interactive).list_reply).title)
                : type
                  ? `[sent ${type === "image" ? "a photo" : type === "audio" ? "a voice note" : `a ${type}`}]`
                  : undefined;
        if (!text) continue;
        out.push({
          link: { kind: "wa_phone", id: phoneNumberId },
          ref: { accountId: phoneNumberId, senderId: from },
          message: {
            channel: "whatsapp",
            externalId: id,
            text: text.slice(0, 4000),
            name: names.get(from) ?? "Customer",
            phone: `+${from}`,
            at: isoFrom(msg.timestamp),
          },
        });
      }
    }
  }
  return out;
}

export type RouteReport = { received: number; queued: number; duplicates: number; unknownAccount: number };

/** Map each event to its business, remember who to reply to, and enqueue an `inbound` job. */
export async function routeEvents(events: ParsedEvent[]): Promise<RouteReport> {
  const report: RouteReport = { received: events.length, queued: 0, duplicates: 0, unknownAccount: 0 };
  for (const ev of events) {
    const businessId = await businessFor(ev.link.kind, ev.link.id);
    if (!businessId) {
      report.unknownAccount++;
      continue;
    }
    const receivedAt = ev.message.at ?? new Date().toISOString();
    await saveInboundRef({
      businessId,
      externalId: ev.message.externalId,
      channel: ev.message.channel,
      accountId: ev.ref.accountId,
      senderId: ev.ref.senderId,
      commentId: ev.ref.commentId,
      receivedAt,
    });
    const id = await enqueue({
      type: "inbound",
      businessId,
      payload: { ...ev.message, at: receivedAt },
      priority: PRIORITY.inbound,
      idempotencyKey: `inbound:${businessId}:${ev.message.externalId}`,
    });
    if (id === null) report.duplicates++;
    else report.queued++;
  }
  return report;
}
