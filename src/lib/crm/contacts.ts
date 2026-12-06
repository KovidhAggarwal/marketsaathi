import { randomUUID } from "crypto";
import type { Contact, CrmSlice, InboundMessage, Message } from "@/lib/types/crm";
import { daysBetween } from "./random";

export const FOLLOW_UP_AFTER_DAYS = 2; // silent lead gets one nudge after this
export const REORDER_AFTER_DAYS = 30; // past customer reorder reminder
export const REVIEW_AFTER_DAYS = 3; // buyers asked for a review after this
export const MIN_GAP_DAYS = 3; // never message one contact proactively more often than this
const MAX_SEEN_IDS = 3000;

export const STAGE_LABEL: Record<Contact["stage"], string> = {
  lead: "New leads",
  hot_lead: "Hot leads",
  customer: "Customers",
  repeat: "Repeat buyers",
  lost: "Lost",
};

/** Singular, for one contact's badge. */
export const STAGE_ONE: Record<Contact["stage"], string> = {
  lead: "New lead",
  hot_lead: "🔥 Hot lead",
  customer: "Customer",
  repeat: "Repeat buyer",
  lost: "Lost",
};

export function findContact(crm: CrmSlice, id: string) {
  return crm.contacts.find((c) => c.id === id);
}

/** Same person = same Instagram handle or same phone number. */
export function upsertContact(crm: CrmSlice, m: InboundMessage, now: Date): { contact: Contact; created: boolean } {
  const existing = crm.contacts.find(
    (c) => (m.handle && c.handle === m.handle) || (m.phone && c.phone === m.phone),
  );
  if (existing) return { contact: existing, created: false };
  const contact: Contact = {
    id: randomUUID(),
    name: m.name,
    handle: m.handle,
    phone: m.phone,
    city: m.city,
    stage: "lead",
    tags: [],
    source: m.channel === "whatsapp" ? "WhatsApp" : m.channel === "facebook" ? "Facebook" : "Instagram",
    createdAt: now.toISOString(),
    totalOrders: 0,
    totalSpentInr: 0,
    messages: [],
    optedIn: m.channel === "whatsapp", // they messaged us on WhatsApp first
  };
  crm.contacts.unshift(contact);
  return { contact, created: true };
}

export function addTag(c: Contact, tag: string) {
  if (!c.tags.includes(tag)) c.tags.push(tag);
}

export function removeTag(c: Contact, tag: string) {
  c.tags = c.tags.filter((t) => t !== tag);
}

export function markSeen(crm: CrmSlice, externalId: string) {
  crm.seenMessageIds.push(externalId);
  if (crm.seenMessageIds.length > MAX_SEEN_IDS) crm.seenMessageIds.splice(0, crm.seenMessageIds.length - MAX_SEEN_IDS);
}

export function addAgentMessage(
  c: Contact,
  m: Pick<Message, "text" | "kind" | "channel"> & { status: NonNullable<Message["status"]>; at: string },
): Message {
  const msg: Message = { id: randomUUID(), from: "agent", ...m };
  c.messages.push(msg);
  return msg;
}

/** Which channel to write to: where they last wrote, else WhatsApp if we have a number. */
export function preferredChannel(c: Contact): Message["channel"] {
  const lastCustomer = [...c.messages].reverse().find((m) => m.from === "customer");
  if (lastCustomer) return lastCustomer.channel === "instagram_comment" ? "instagram_dm" : lastCustomer.channel;
  return c.phone ? "whatsapp" : "instagram_dm";
}

const firstName = (name: string) => name.split(/\s+/)[0] || name;
export const personalise = (text: string, c: Contact) => text.replaceAll("{name}", firstName(c.name));

/** Rate limit: no proactive message (sent or waiting for approval) in the last MIN_GAP_DAYS. */
export function canNudge(c: Contact, now: Date): boolean {
  return !c.lastFollowUpAt || daysBetween(c.lastFollowUpAt, now) >= MIN_GAP_DAYS;
}

/**
 * Lead went quiet: our last message was >= 2 days ago, they never answered it,
 * and we haven't already followed up since their last message (one follow-up only).
 */
export function followUpDue(c: Contact, now: Date): boolean {
  if (c.stage !== "lead" && c.stage !== "hot_lead") return false;
  if (!canNudge(c, now) || c.needsOwner) return false;
  const lastCustomerIdx = c.messages.map((m) => m.from).lastIndexOf("customer");
  if (lastCustomerIdx < 0) return false;
  const after = c.messages.slice(lastCustomerIdx + 1);
  const ourLast = after.filter((m) => m.from !== "customer" && m.status === "sent").at(-1);
  if (!ourLast) return false;
  if (after.some((m) => m.kind === "follow_up")) return false;
  return daysBetween(ourLast.at, now) >= FOLLOW_UP_AFTER_DAYS;
}

export function reorderDue(c: Contact, now: Date): boolean {
  if ((c.stage !== "customer" && c.stage !== "repeat") || !c.lastOrderAt || !c.optedIn) return false;
  if (!canNudge(c, now)) return false;
  if (c.lastReorderReminderAt && c.lastReorderReminderAt >= c.lastOrderAt) return false;
  return daysBetween(c.lastOrderAt, now) >= REORDER_AFTER_DAYS;
}

export function reviewDue(c: Contact, now: Date): boolean {
  if ((c.stage !== "customer" && c.stage !== "repeat") || !c.lastOrderAt) return false;
  if (!canNudge(c, now)) return false;
  if (c.lastReviewRequestAt && c.lastReviewRequestAt >= c.lastOrderAt) return false;
  return daysBetween(c.lastOrderAt, now) >= REVIEW_AFTER_DAYS;
}

/** Owner marks a lead as a buyer (or records another order). */
export function recordOrder(crm: CrmSlice, contactId: string, amountInr: number, now: Date, note?: string): Contact | null {
  const c = findContact(crm, contactId);
  if (!c || !(amountInr >= 0)) return null;
  const at = now.toISOString();
  c.orders = [...(c.orders ?? []), { id: randomUUID(), at, amountInr, note }];
  c.totalOrders += 1;
  c.totalSpentInr += amountInr;
  c.lastOrderAt = at;
  c.stage = c.totalOrders > 1 ? "repeat" : "customer";
  removeTag(c, "hot lead");
  addTag(c, "buyer");
  return c;
}
