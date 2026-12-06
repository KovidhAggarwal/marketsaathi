// CRM + INBOX SLICE: owned by the "crm" module.

export type ContactStage = "lead" | "hot_lead" | "customer" | "repeat" | "lost";

export type MessageChannel = "instagram_dm" | "instagram_comment" | "facebook" | "whatsapp";

/** What the customer wants, as read by the intent classifier. */
export type Intent =
  | "price"
  | "delivery"
  | "cod"
  | "bulk_order"
  | "purchase"
  | "availability"
  | "greeting"
  | "thanks"
  | "complaint"
  | "other";

/** Why an outgoing agent message was written. */
export type OutboundKind = "reply" | "follow_up" | "reorder" | "broadcast" | "review_request" | "owner_answer";

export type Message = {
  id: string;
  at: string;
  from: "customer" | "business" | "agent";
  channel: MessageChannel;
  text: string;
  status?: "draft" | "awaiting_approval" | "sent";
  /** Source id from the inbox (simulated or real) — used to never process a message twice. */
  externalId?: string;
  intent?: Intent; // customer messages
  kind?: OutboundKind; // agent messages
  taskId?: string; // approval task holding this draft
  // --- set by the Meta connect delivery step (src/lib/meta/deliver.ts) for connected accounts ---
  deliveredAt?: string; // when Meta / WhatsApp accepted it (practice accounts: simulated)
  deliveryId?: string; // platform message id ("sim_" = practice)
  deliveredVia?: "free_text" | "template" | "comment_reply";
  deliveryError?: string; // plain-language reason it could not be sent (e.g. outside the 24-hour window)
};

export type Order = {
  id: string;
  at: string;
  amountInr: number;
  note?: string;
};

export type Contact = {
  id: string;
  name: string;
  handle?: string;
  phone?: string;
  city?: string;
  stage: ContactStage;
  tags: string[];
  source: string;
  createdAt: string;
  lastOrderAt?: string;
  totalOrders: number;
  totalSpentInr: number;
  messages: Message[];
  notes?: string;
  /** Agreed to get WhatsApp offers. Only opted-in contacts get broadcasts/reminders. */
  optedIn?: boolean;
  /** A question the agent could not answer from known facts; owner must reply. */
  needsOwner?: boolean;
  lastFollowUpAt?: string; // any proactive message (follow-up, reorder, review request)
  lastReorderReminderAt?: string;
  lastReviewRequestAt?: string;
  orders?: Order[];
};

/** Something the owner taught the agent, e.g. "COD available in Ludhiana only". */
export type Faq = {
  intent: Intent;
  answer: string;
  updatedAt: string;
};

export type BroadcastStatus = "awaiting_approval" | "sent" | "rejected";

export type Broadcast = {
  id: string;
  campaignId?: string;
  createdAt: string;
  text: string;
  contactIds: string[];
  status: BroadcastStatus;
  sentAt?: string;
  taskId?: string;
};

/** A message waiting to be picked up by process_inbox (e.g. replies to a broadcast). */
export type InboundMessage = {
  externalId: string;
  at: string;
  channel: MessageChannel;
  text: string;
  name: string;
  handle?: string;
  phone?: string;
  city?: string;
};

export type CrmSlice = {
  contacts: Contact[];
  /** Inbox read up to this time (agent clock). */
  inboxCheckedAt?: string;
  /** externalIds already processed (dedupe). Newest last, capped. */
  seenMessageIds: string[];
  /** Messages queued for the next inbox run (simulated replies etc.). */
  inboundQueue: InboundMessage[];
  faqs: Faq[];
  broadcasts: Broadcast[];
  /** Past customers seeded for the demo. */
  seeded?: boolean;
  /** Google review link sent in review requests. */
  googleReviewLink?: string;
};

export function defaultCrmSlice(): CrmSlice {
  return { contacts: [], seenMessageIds: [], inboundQueue: [], faqs: [], broadcasts: [] };
}
