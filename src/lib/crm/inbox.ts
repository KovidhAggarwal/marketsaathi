import type { InboundMessage, MessageChannel } from "@/lib/types/crm";
import { DAY_MS, hash, istDate, istDayStart, pick } from "./random";

// SIMULATED INBOX. In mock mode (and until Meta/WhatsApp approve the app) new DMs and
// WhatsApp messages come from here. Same date + context => same messages, so tests are stable.

type Persona = { name: string; handle?: string; phone?: string; city: string; channel: MessageChannel };

const PERSONAS: Persona[] = [
  { name: "Harpreet Gill", handle: "@harpreet.gill", city: "Ludhiana", channel: "instagram_dm" },
  { name: "Neha Arora", phone: "+91 90000 11201", city: "Ludhiana", channel: "whatsapp" },
  { name: "Rohit Malhotra", handle: "@rohit_malhotra", city: "Chandigarh", channel: "instagram_dm" },
  { name: "Aman Sandhu", phone: "+91 90000 11202", city: "Ludhiana", channel: "whatsapp" },
  { name: "Priya Sharma", handle: "@priyacooks", city: "Jalandhar", channel: "instagram_comment" },
  { name: "Gurleen Kaur", handle: "@gurleen.k", city: "Ludhiana", channel: "instagram_dm" },
  { name: "Vikas Jain", phone: "+91 90000 11203", city: "Delhi", channel: "whatsapp" },
  { name: "Simranjeet Bains", handle: "@sbains", city: "Amritsar", channel: "instagram_dm" },
  { name: "Kavita Verma", phone: "+91 90000 11204", city: "Ludhiana", channel: "whatsapp" },
  { name: "Manpreet Dhillon", handle: "@manpreet.dhillon", city: "Patiala", channel: "facebook" },
  { name: "Ankit Bansal", phone: "+91 90000 11205", city: "Ludhiana", channel: "whatsapp" },
  { name: "Ritu Kapoor", handle: "@ritu.kapoor", city: "Mohali", channel: "instagram_dm" },
];

/** Message templates. {item} = "gift box" during a box campaign, otherwise "masale". */
const TEMPLATES: string[] = [
  "Price kya hai {item} ka?",
  "Hi! {item} ka rate bata do please",
  "Ludhiana mein delivery hogi?",
  "Delivery kitne din mein hogi?",
  "2 box chahiye office ke liye",
  "Office ke liye 10 {item} chahiye, bulk rate milega?",
  "COD available?",
  "Cash on delivery hai kya?",
  "Mujhe order karna hai, kaise karun?",
  "1 {item} book kar do please",
  "Stock mein hai abhi?",
  "Namaste ji 🙏",
  "Thank you! Last time ka garam masala bahut tasty tha",
  "Pickle ki bottle leak ho gayi thi, kya karun?",
  "Kya aap Canada bhejte ho?",
];

export type InboxContext = {
  /** Active campaign name, if any (changes wording, e.g. "gift box"). */
  campaignName?: string;
};

function itemWord(ctx: InboxContext) {
  return ctx.campaignName && /box|hamper/i.test(ctx.campaignName) ? "gift box" : "masale";
}

/** All simulated messages for one India calendar day, in time order. */
export function messagesForDay(date: string, ctx: InboxContext = {}): InboundMessage[] {
  const count = 2 + (hash(`count:${date}`) % 3); // 2–4 a day
  const start = istDayStart(date).getTime();
  const out: InboundMessage[] = [];
  for (let i = 0; i < count; i++) {
    const seed = `${date}:${i}`;
    const p = pick(PERSONAS, `p:${seed}`);
    const minute = 9 * 60 + (hash(`t:${seed}`) % (12 * 60)); // 9am–9pm IST
    out.push({
      externalId: `sim-${date}-${i}`,
      at: new Date(start + minute * 60_000).toISOString(),
      channel: p.channel,
      text: pick(TEMPLATES, `m:${seed}`).replaceAll("{item}", itemWord(ctx)),
      name: p.name,
      handle: p.handle,
      phone: p.phone,
      city: p.city,
    });
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

/** Simulated messages that arrived in (from, to], oldest first. */
export function simulatedInbox(from: Date, to: Date, ctx: InboxContext = {}): InboundMessage[] {
  const out: InboundMessage[] = [];
  for (let t = istDayStart(istDate(from)).getTime(); t <= to.getTime(); t += DAY_MS) {
    for (const m of messagesForDay(istDate(new Date(t)), ctx)) {
      const at = Date.parse(m.at);
      if (at > from.getTime() && at <= to.getTime()) out.push(m);
    }
  }
  return out;
}

/** Deterministic replies customers send after a WhatsApp broadcast (~1 in 3 reply). */
export function simulatedBroadcastReplies(
  broadcastId: string,
  sentAt: Date,
  recipients: { id: string; name: string; phone?: string; city?: string }[],
): InboundMessage[] {
  const replies = [
    "Mujhe 2 box chahiye 🙌",
    "Price kya hai delivery ke saath?",
    "Ek box book kar do please",
    "Thank you ji 🙏 offer ke liye",
    "COD available?",
  ];
  return recipients
    .filter((r) => hash(`bc:${broadcastId}:${r.id}`) % 3 === 0)
    .map((r) => ({
      externalId: `bc-${broadcastId}-${r.id}`,
      at: new Date(sentAt.getTime() + (20 + (hash(`bt:${r.id}`) % 240)) * 60_000).toISOString(),
      channel: "whatsapp" as const,
      text: pick(replies, `br:${broadcastId}:${r.id}`),
      name: r.name,
      phone: r.phone,
      city: r.city,
    }));
}
