import { seeded } from "@/connectors/simulated";
import { MetaMessaging, type ReplyTarget } from "@/connectors/meta-messaging";
import { WhatsAppCloud } from "@/connectors/whatsapp-cloud";
import { getAutopilot, updateAutopilot } from "@/lib/store/autopilot";
import { logActivity } from "@/lib/store/core";
import type { Contact, Message, MessageChannel } from "@/lib/types/crm";
import { getAccount, getInboundRef, type Account, type InboundRef } from "./accounts";
import { messagingCredentials, whatsappCredentials } from "./credentials";

// Delivery: the crm module decides WHAT to say and marks a message "sent" (or waits for the owner's OK,
// per Agent Settings). This step actually hands it to Meta / WhatsApp for connected accounts:
//  - only to people who messaged a connected account (we have their platform id from a webhook),
//    so demo contacts and imported lists are never messaged by accident;
//  - Messenger / IG Direct only inside the 24-hour window; comments get a public reply;
//  - WhatsApp free text inside the 24-hour customer service window, an approved template outside it.
// Practice accounts get simulated ids, so the whole path runs at ₹0.

export const WINDOW_MS = 24 * 3_600_000;

export type Decision =
  | { send: true; via: "free_text" | "template" | "comment_reply"; target: ReplyTarget | { kind: "whatsapp"; to: string } }
  | { send: false; reason: string };

const TEMPLATE_KINDS = new Set<Message["kind"]>(["broadcast", "follow_up", "reorder", "review_request"]);

/** Pure rule: how (and whether) this message can go out, given the latest inbound ref of the thread. */
export function decide(msg: Message, ref: InboundRef, now: Date): Decision {
  const age = now.getTime() - new Date(ref.receivedAt).getTime();
  if (ref.channel === "whatsapp") {
    const proactive = TEMPLATE_KINDS.has(msg.kind);
    return { send: true, via: proactive || age > WINDOW_MS ? "template" : "free_text", target: { kind: "whatsapp", to: ref.senderId } };
  }
  if (ref.commentId && (ref.channel === "instagram_comment" || (ref.channel === "facebook" && msg.channel === "facebook"))) {
    return { send: true, via: "comment_reply", target: { kind: "comment", channel: ref.channel, commentId: ref.commentId } };
  }
  if (age > WINDOW_MS) return { send: false, reason: "More than 24 hours since they wrote, so Meta does not allow a reply now." };
  if (TEMPLATE_KINDS.has(msg.kind)) return { send: false, reason: "Offers can only go out on WhatsApp, not as Instagram/Facebook messages." };
  const channel = ref.channel === "instagram_dm" ? "instagram_dm" : "facebook";
  return { send: true, via: "free_text", target: { kind: "dm", channel, recipientId: ref.senderId } };
}

const platformOf = (c: MessageChannel) => (c === "whatsapp" ? "whatsapp" : "meta");

/** The newest customer message in this contact on a channel family that has a webhook ref. */
async function latestRef(businessId: string, contact: Contact, channel: MessageChannel): Promise<InboundRef | null> {
  const family = platformOf(channel);
  const inbound = contact.messages
    .filter((m) => m.from === "customer" && m.externalId && platformOf(m.channel) === family)
    .sort((a, b) => b.at.localeCompare(a.at));
  for (const m of inbound.slice(0, 5)) {
    const ref = await getInboundRef(businessId, m.externalId!);
    if (ref) return ref;
  }
  return null;
}

type Pending = { contactId: string; msg: Message; ref: InboundRef; decision: Decision };

export type DeliveryReport = { sent: number; failed: number; skipped: number; practice: boolean };

export async function deliverPending(businessId: string, now = new Date()): Promise<DeliveryReport> {
  const report: DeliveryReport = { sent: 0, failed: 0, skipped: 0, practice: true };
  const [meta, wa] = await Promise.all([getAccount(businessId, "meta"), getAccount(businessId, "whatsapp")]);
  const accounts: Record<"meta" | "whatsapp", Account | null> = { meta, whatsapp: wa };
  if (!meta && !wa) return report;
  const state = await getAutopilot(businessId);

  const pending: Pending[] = [];
  for (const c of state.crm.contacts) {
    for (const msg of c.messages) {
      if (msg.from !== "agent" || msg.status !== "sent" || msg.deliveredAt || msg.deliveryError) continue;
      const acc = accounts[platformOf(msg.channel)];
      if (!acc || acc.status !== "active") continue;
      const ref = await latestRef(businessId, c, msg.channel);
      // Older than the thread's first webhook message = written before the account was connected.
      if (!ref || msg.at < ref.receivedAt.slice(0, 19)) continue;
      pending.push({ contactId: c.id, msg, ref, decision: decide(msg, ref, now) });
    }
  }
  if (!pending.length) return report;

  const metaApi = meta && !meta.simulated ? new MetaMessaging(await messagingCredentials(businessId)) : null;
  const waApi = wa && !wa.simulated ? new WhatsAppCloud(await whatsappCredentials(businessId)) : null;
  const lang = process.env.WHATSAPP_TEMPLATE_LANG ?? "en";

  const results = new Map<string, Partial<Message>>();
  for (const p of pending) {
    const d = p.decision;
    if (!d.send) {
      results.set(p.msg.id, { deliveryError: d.reason });
      report.skipped++;
      continue;
    }
    const acc = accounts[platformOf(p.msg.channel)]!;
    if (!acc.simulated) report.practice = false;
    try {
      let id: string;
      if (acc.simulated) {
        id = `sim_${d.via}_${Math.floor(seeded(p.msg.id, "deliver") * 1e10)}`;
      } else if (d.target.kind === "whatsapp") {
        if (!waApi) throw new Error("WhatsApp is not connected.");
        const template = p.msg.kind === "review_request" ? process.env.WHATSAPP_TEMPLATE_UPDATE ?? "order_update" : process.env.WHATSAPP_TEMPLATE_OFFER ?? "festival_offer";
        id =
          d.via === "template"
            ? (await waApi.sendTemplate(d.target.to, template, lang, [p.msg.text.slice(0, 1000)])).messageId
            : (await waApi.sendText(d.target.to, p.msg.text)).messageId;
      } else {
        if (!metaApi) throw new Error("Facebook is not connected.");
        id = (await metaApi.reply(d.target, p.msg.text)).id;
      }
      results.set(p.msg.id, { deliveredAt: now.toISOString(), deliveryId: id, deliveredVia: d.via });
      report.sent++;
    } catch (err) {
      results.set(p.msg.id, { deliveryError: err instanceof Error ? err.message.slice(0, 200) : "Could not send." });
      report.failed++;
    }
  }

  await updateAutopilot(businessId, (s) => {
    for (const c of s.crm.contacts) for (const m of c.messages) {
      const r = results.get(m.id);
      if (r && !m.deliveredAt && !m.deliveryError) Object.assign(m, r);
    }
    const tag = report.practice ? " (practice)" : "";
    if (report.sent) {
      const tmpl = pending.filter((p) => p.decision.send && p.decision.via === "template").length;
      logActivity(s, {
        kind: "reply",
        status: "done",
        title: `Delivered ${report.sent} ${report.sent === 1 ? "message" : "messages"}${tag}`,
        detail: tmpl ? `${tmpl} went as an approved WhatsApp template (outside the free 24-hour window).` : undefined,
        href: "/customers",
      });
    }
    if (report.failed || report.skipped) {
      logActivity(s, {
        kind: "reply",
        status: "failed",
        title: `${report.failed + report.skipped} ${report.failed + report.skipped === 1 ? "message" : "messages"} could not be sent${tag}`,
        detail: [...results.values()].map((r) => r.deliveryError).filter(Boolean)[0],
        href: "/customers",
      });
    }
  });
  return report;
}
