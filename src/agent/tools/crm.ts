import { randomUUID } from "crypto";
import { z } from "zod";
import type { AgentContext, AgentTool, ApprovalHandler, ModuleExports, ToolResult } from "../contract";
import { TOOL } from "../contract";
import type { AutopilotState } from "@/lib/types/autopilot";
import type { ApprovalTask } from "@/lib/types/core";
import type { Broadcast, Contact, InboundMessage, Intent, OutboundKind } from "@/lib/types/crm";
import { activeCampaign, createTask, logActivity, needsApproval } from "@/lib/store/core";
import { simulatedBroadcastReplies, simulatedInbox } from "@/lib/crm/inbox";
import { classifyIntent, type Classification } from "@/lib/crm/intent";
import { businessFacts, composeReply, type DraftReply } from "@/lib/crm/reply";
import { seedPastCustomers } from "@/lib/crm/seed";
import { DAY_MS } from "@/lib/crm/random";
import {
  addAgentMessage,
  addTag,
  findContact,
  followUpDue,
  markSeen,
  personalise,
  preferredChannel,
  removeTag,
  reorderDue,
  reviewDue,
  upsertContact,
} from "@/lib/crm/contacts";
import {
  DEFAULT_REVIEW_LINK,
  OPT_OUT_REPLY,
  broadcastText,
  followUpText,
  reorderText,
  reviewRequestText,
} from "@/lib/crm/templates";

// MODULE: crm. Inbox replies, hot leads, follow-ups, WhatsApp broadcasts, review requests.

const MAX_LOOKBACK_DAYS = 7;
const MAX_PER_RUN = 20;
const LEARNABLE: Intent[] = ["price", "delivery", "cod", "bulk_order", "availability"];
const contactHref = (c: Contact) => `/customers?c=${c.id}`;
/** Every inbox id we've already handled (seen list + ids stored on messages, as a safety net). */
function seenIds(crm: AutopilotState["crm"]) {
  const ids = new Set(crm.seenMessageIds);
  for (const c of crm.contacts) for (const m of c.messages) if (m.externalId) ids.add(m.externalId);
  return ids;
}
const isOptOut = (text: string) => /^\s*(stop|unsubscribe|band karo)\s*[.!]?\s*$/i.test(text);

/** Payload of every approve_reply task. */
export type ReplyTaskPayload = {
  kind: OutboundKind;
  /** messageId = draft waiting for approval; absent when a holding reply was already sent. */
  items: { contactId: string; messageId?: string }[];
  text: string; // proposed text ({name} placeholder for batches)
  intent?: Intent;
  customerText?: string;
  /** The agent didn't know the answer; ownerNote becomes the real answer and is remembered. */
  needsOwner?: boolean;
  reason?: string;
};

export type BroadcastTaskPayload = { broadcastId: string; campaignId?: string; recipients: number };

/* ---------------------------------- process_inbox ---------------------------------- */

type Prepared = { m: InboundMessage; cls: Classification; reply: DraftReply };

async function processInbox(ctx: AgentContext, input: { max?: number }): Promise<ToolResult> {
  const s = ctx.state;
  const now = ctx.now;
  const campaign = activeCampaign(s);
  const floor = now.getTime() - MAX_LOOKBACK_DAYS * DAY_MS;
  const since = s.crm.inboxCheckedAt ? Date.parse(s.crm.inboxCheckedAt) : now.getTime() - DAY_MS;
  const from = new Date(Math.max(floor, since));
  const seen = seenIds(s.crm);
  const max = input.max ?? MAX_PER_RUN;

  const incoming = [
    ...simulatedInbox(from, now, { campaignName: campaign?.name }),
    ...s.crm.inboundQueue.filter((m) => Date.parse(m.at) <= now.getTime()),
  ]
    .filter((m) => !seen.has(m.externalId))
    .sort((a, b) => a.at.localeCompare(b.at));
  const batch = incoming.slice(0, max);
  const truncated = incoming.length > batch.length;

  // Slow work (AI) before update().
  const facts = businessFacts(ctx.user, campaign, s.crm.faqs);
  const prepared: Prepared[] = [];
  for (const m of batch) {
    const cls = await classifyIntent(m.text, ctx.mode);
    const reply = await composeReply(cls.intent, m.name, m.text, facts, ctx.mode);
    prepared.push({ m, cls, reply });
  }

  return ctx.update((st) => {
    seedPastCustomers(st.crm, now);
    const crm = st.crm;
    const seenNow = seenIds(crm);
    const askFirst = needsApproval(st.core.settings.mode, "reply");
    const nowIso = now.toISOString();
    let handled = 0;
    let sent = 0;
    let drafted = 0;
    let flagged = 0;
    let hot = 0;
    let newContacts = 0;

    for (const { m, cls, reply } of prepared) {
      if (seenNow.has(m.externalId)) continue; // processed by a parallel run
      seenNow.add(m.externalId);
      markSeen(crm, m.externalId);
      handled++;

      const { contact, created } = upsertContact(crm, m, now);
      if (created) newContacts++;
      contact.messages.push({
        id: randomUUID(),
        at: m.at,
        from: "customer",
        channel: m.channel,
        text: m.text,
        externalId: m.externalId,
        intent: cls.intent,
      });
      if (contact.stage === "lost") contact.stage = "lead";

      // Opt-out is handled without bothering the owner.
      if (isOptOut(m.text)) {
        contact.optedIn = false;
        removeTag(contact, "whatsapp opt-in");
        addTag(contact, "opted out");
        addAgentMessage(contact, { text: personalise(OPT_OUT_REPLY, contact), kind: "reply", channel: m.channel, status: "sent", at: nowIso });
        sent++;
        continue;
      }

      if (cls.hot) {
        addTag(contact, "hot lead");
        if (cls.quantity && cls.quantity > 1) addTag(contact, `wants ${cls.quantity}`);
        if (contact.stage === "lead") contact.stage = "hot_lead";
        hot++;
        logActivity(st, {
          kind: "crm",
          status: "done",
          title: `🔥 Hot lead: ${contact.name} — “${m.text}”`,
          href: contactHref(contact),
        });
      }
      if (cls.intent === "complaint") addTag(contact, "complaint");
      if (reply.needsOwner) {
        contact.needsOwner = true;
        addTag(contact, "needs you");
        flagged++;
      }

      const payloadBase = {
        kind: "reply" as const,
        text: reply.text,
        intent: cls.intent,
        customerText: m.text,
        needsOwner: reply.needsOwner,
        reason: reply.reason,
      };
      if (!askFirst) {
        addAgentMessage(contact, { text: reply.text, kind: "reply", channel: m.channel, status: "sent", at: nowIso });
        sent++;
        if (reply.needsOwner) {
          const payload: ReplyTaskPayload = { ...payloadBase, items: [{ contactId: contact.id }] };
          createTask(
            st,
            {
              type: "approve_reply",
              title: `${contact.name} needs your answer`,
              description: `They asked: “${m.text}”. I replied that we'll confirm. ${reply.reason ?? ""} Type the answer in “change” and I'll send it (and remember it for next time).`,
              payload,
            },
            { kind: "reply", title: `${contact.name} asked something only you can answer`, href: contactHref(contact) },
          );
        }
      } else {
        const draft = addAgentMessage(contact, { text: reply.text, kind: "reply", channel: m.channel, status: "awaiting_approval", at: nowIso });
        const payload: ReplyTaskPayload = { ...payloadBase, items: [{ contactId: contact.id, messageId: draft.id }] };
        const task = createTask(
          st,
          {
            type: "approve_reply",
            title: `Reply to ${contact.name}`,
            description: `They asked: “${m.text}”. My reply: “${reply.text}”${reply.needsOwner ? ` ⚠️ ${reply.reason ?? "I need your answer."} Type the real answer in “change” and I'll send that instead.` : ""}`,
            payload,
          },
          { kind: "reply", title: `Reply to ${contact.name} is ready for your OK`, href: contactHref(contact) },
        );
        draft.taskId = task.id;
        drafted++;
      }
    }

    // Drop processed queue items; advance the cursor.
    crm.inboundQueue = crm.inboundQueue.filter((q) => !seenNow.has(q.externalId));
    crm.inboxCheckedAt = truncated ? batch[batch.length - 1].at : nowIso;

    if (handled === 0) {
      return { ok: true, summary: "No new messages.", data: { handled } };
    }
    const bits = [
      sent && `replied to ${sent}`,
      drafted && `${drafted} ${drafted === 1 ? "reply" : "replies"} waiting for your OK`,
      hot && `${hot} hot ${hot === 1 ? "lead" : "leads"}`,
      flagged && `${flagged} need your answer`,
    ].filter(Boolean);
    const title = `Read ${handled} new ${handled === 1 ? "message" : "messages"}: ${bits.join(", ")}`;
    logActivity(st, { kind: "reply", status: "done", title, href: "/customers" });
    return { ok: true, summary: title, data: { handled, sent, drafted, hot, flagged, newContacts, more: truncated } };
  });
}

/* ------------------------------- outbound batches ------------------------------- */

/** Send now or draft for approval (one batched approve_reply task). Call inside update(). */
function sendOrDraft(
  st: AutopilotState,
  contacts: Contact[],
  kind: OutboundKind,
  template: string,
  now: Date,
  labels: { taskTitle: string; doneTitle: string; description: string },
): { sent: number; drafted: number } {
  if (!contacts.length) return { sent: 0, drafted: 0 };
  const askFirst = needsApproval(st.core.settings.mode, "reply");
  const at = now.toISOString();
  const items: ReplyTaskPayload["items"] = [];
  for (const c of contacts) {
    const msg = addAgentMessage(c, {
      text: personalise(template, c),
      kind,
      channel: preferredChannel(c),
      status: askFirst ? "awaiting_approval" : "sent",
      at,
    });
    items.push({ contactId: c.id, messageId: msg.id });
    c.lastFollowUpAt = at;
    if (kind === "reorder") c.lastReorderReminderAt = at;
    if (kind === "review_request") c.lastReviewRequestAt = at;
  }
  if (!askFirst) {
    logActivity(st, { kind: "crm", status: "done", title: labels.doneTitle, href: "/customers" });
    return { sent: contacts.length, drafted: 0 };
  }
  const payload: ReplyTaskPayload = { kind, items, text: template };
  const task = createTask(
    st,
    { type: "approve_reply", title: labels.taskTitle, description: labels.description, payload },
    { kind: "crm", href: "/customers" },
  );
  for (const it of items) {
    const msg = findContact(st.crm, it.contactId)?.messages.find((m) => m.id === it.messageId);
    if (msg) msg.taskId = task.id;
  }
  return { sent: 0, drafted: contacts.length };
}

const names = (cs: Contact[]) => {
  const first = cs.slice(0, 3).map((c) => c.name.split(" ")[0]);
  return cs.length > 3 ? `${first.join(", ")} +${cs.length - 3}` : first.join(", ");
};

async function runFollowUps(ctx: AgentContext): Promise<ToolResult> {
  const now = ctx.now;
  return ctx.update((st) => {
    seedPastCustomers(st.crm, now);
    const campaign = activeCampaign(st);
    const leads = st.crm.contacts.filter((c) => followUpDue(c, now)).slice(0, MAX_PER_RUN);
    const reorders = st.crm.contacts
      .filter((c) => !leads.includes(c) && reorderDue(c, now))
      .slice(0, MAX_PER_RUN);

    const f = sendOrDraft(st, leads, "follow_up", followUpText(campaign), now, {
      taskTitle: `Follow up with ${leads.length} quiet ${leads.length === 1 ? "lead" : "leads"}`,
      doneTitle: `Followed up with ${leads.length} quiet ${leads.length === 1 ? "lead" : "leads"} (${names(leads)})`,
      description: `${names(leads)} didn't reply for 2+ days. One polite nudge each (never more than once in 3 days).`,
    });
    const r = sendOrDraft(st, reorders, "reorder", reorderText(campaign), now, {
      taskTitle: `Reorder reminder for ${reorders.length} past ${reorders.length === 1 ? "customer" : "customers"}`,
      doneTitle: `Sent reorder reminders to ${reorders.length} past ${reorders.length === 1 ? "customer" : "customers"} (${names(reorders)})`,
      description: `${names(reorders)} last ordered 30+ days ago. A friendly reorder reminder on WhatsApp.`,
    });
    const total = leads.length + reorders.length;
    if (!total) return { ok: true, summary: "Nobody needs a follow-up right now." };
    const verb = f.drafted + r.drafted ? "Drafted" : "Sent";
    return {
      ok: true,
      summary: `${verb} ${leads.length} lead follow-ups and ${reorders.length} reorder reminders.`,
      data: { followUps: leads.length, reorders: reorders.length, sent: f.sent + r.sent, drafted: f.drafted + r.drafted },
    };
  });
}

async function requestReviews(ctx: AgentContext): Promise<ToolResult> {
  const now = ctx.now;
  return ctx.update((st) => {
    seedPastCustomers(st.crm, now);
    const buyers = st.crm.contacts.filter((c) => reviewDue(c, now)).slice(0, MAX_PER_RUN);
    if (!buyers.length) return { ok: true, summary: "No recent buyers to ask for a review." };
    const link = st.crm.googleReviewLink || DEFAULT_REVIEW_LINK;
    const res = sendOrDraft(st, buyers, "review_request", reviewRequestText(link), now, {
      taskTitle: `Ask ${buyers.length} recent ${buyers.length === 1 ? "buyer" : "buyers"} for a Google review`,
      doneTitle: `Asked ${buyers.length} recent ${buyers.length === 1 ? "buyer" : "buyers"} for a Google review (${names(buyers)})`,
      description: `${names(buyers)} got their order 3+ days ago. I'll send your Google review link with a thank-you.`,
    });
    return {
      ok: true,
      summary: `${res.drafted ? "Drafted" : "Sent"} review requests to ${buyers.length} buyers.`,
      data: { ...res, link, usingPlaceholderLink: link === DEFAULT_REVIEW_LINK },
    };
  });
}

/* ---------------------------------- broadcast ---------------------------------- */

/** Mark a broadcast sent, write the messages and queue simulated replies. Call inside update(). */
function deliverBroadcast(st: AutopilotState, b: Broadcast, now: Date, text = b.text) {
  const at = now.toISOString();
  const recipients: Contact[] = [];
  for (const id of b.contactIds) {
    const c = findContact(st.crm, id);
    if (!c || !c.optedIn) continue; // opted out since the draft
    addAgentMessage(c, { text: personalise(text, c), kind: "broadcast", channel: "whatsapp", status: "sent", at });
    recipients.push(c);
  }
  b.text = text;
  b.status = "sent";
  b.sentAt = at;
  st.crm.inboundQueue.push(...simulatedBroadcastReplies(b.id, now, recipients));
  logActivity(st, {
    kind: "crm",
    status: "done",
    title: `Sent the offer to ${recipients.length} past customers on WhatsApp`,
    detail: personalise(text, { name: "Customer" } as Contact),
    href: "/customers",
  });
  return recipients.length;
}

/**
 * The owner's own WhatsApp broadcast from the composer: every opted-in contact, sent now (the owner wrote it,
 * so no approval). Demo contacts only get simulated messages; real delivery needs a connected number.
 */
export function sendOwnerBroadcast(st: AutopilotState, text: string, now: Date): { broadcastId: string; sent: number } {
  seedPastCustomers(st.crm, now);
  const b: Broadcast = {
    id: randomUUID(),
    createdAt: now.toISOString(),
    text,
    contactIds: st.crm.contacts.filter((c) => c.optedIn).map((c) => c.id),
    status: "awaiting_approval", // deliverBroadcast marks it sent
  };
  st.crm.broadcasts.unshift(b);
  return { broadcastId: b.id, sent: deliverBroadcast(st, b, now, text) };
}

/** Opted-in contacts a composer broadcast would reach (for the cost line). */
export function optedInCount(st: AutopilotState) {
  return st.crm.contacts.filter((c) => c.optedIn).length;
}

async function broadcastOffer(ctx: AgentContext, input: { campaignId?: string }): Promise<ToolResult> {
  const now = ctx.now;
  const businessName = ctx.user.chosenName || ctx.user.onboarding.businessName || "Hamari dukaan";
  return ctx.update((st) => {
    seedPastCustomers(st.crm, now);
    const campaign = input.campaignId
      ? st.core.campaigns.find((c) => c.id === input.campaignId)
      : activeCampaign(st);
    if (!campaign) return { ok: false, summary: "No active campaign to broadcast yet." };

    const existing = st.crm.broadcasts.find((b) => b.campaignId === campaign.id && b.status !== "rejected");
    if (existing) {
      return {
        ok: true,
        summary: existing.status === "sent" ? `The ${campaign.name} offer was already sent.` : `The ${campaign.name} broadcast is waiting for your OK.`,
        data: { broadcastId: existing.id, status: existing.status },
      };
    }
    const recipients = st.crm.contacts.filter(
      (c) => c.optedIn && (c.stage === "customer" || c.stage === "repeat"),
    );
    if (!recipients.length) return { ok: true, summary: "No opted-in past customers to message yet." };

    const b: Broadcast = {
      id: randomUUID(),
      campaignId: campaign.id,
      createdAt: now.toISOString(),
      text: broadcastText(businessName, campaign),
      contactIds: recipients.map((c) => c.id),
      status: "awaiting_approval",
    };
    st.crm.broadcasts.unshift(b);

    if (!needsApproval(st.core.settings.mode, "broadcast")) {
      const n = deliverBroadcast(st, b, now);
      return { ok: true, summary: `Sent ${campaign.name} to ${n} past customers on WhatsApp.`, data: { broadcastId: b.id, sent: n } };
    }
    const payload: BroadcastTaskPayload = { broadcastId: b.id, campaignId: campaign.id, recipients: recipients.length };
    const task = createTask(
      st,
      {
        type: "approve_broadcast",
        title: `Send “${campaign.name}” to ${recipients.length} past customers?`,
        description: `WhatsApp message to ${names(recipients)} (only people who agreed to get offers):\n\n${b.text}`,
        payload,
      },
      { kind: "crm", title: `WhatsApp offer for ${recipients.length} past customers is ready for your OK`, href: "/customers" },
    );
    b.taskId = task.id;
    return { ok: true, summary: `Broadcast to ${recipients.length} past customers is waiting for approval.`, data: { broadcastId: b.id, taskId: task.id } };
  });
}

/* ------------------------------- approval handlers ------------------------------- */

const approveReply: ApprovalHandler = async (ctx: AgentContext, task: ApprovalTask) => {
  const p = task.payload as ReplyTaskPayload;
  const note = task.ownerNote?.trim();
  const now = ctx.now;
  return ctx.update((st) => {
    const at = now.toISOString();
    const touched: Contact[] = [];
    for (const it of p.items ?? []) {
      const c = findContact(st.crm, it.contactId);
      if (!c) continue;
      touched.push(c);
      const draft = it.messageId ? c.messages.find((m) => m.id === it.messageId) : undefined;
      if (task.status === "rejected") {
        if (draft?.status === "awaiting_approval") c.messages = c.messages.filter((m) => m.id !== draft.id);
      } else if (draft?.status === "awaiting_approval") {
        draft.status = "sent";
        draft.at = at;
        if (note) draft.text = personalise(note, c);
      } else if (!draft && note) {
        addAgentMessage(c, { text: personalise(note, c), kind: "owner_answer", channel: preferredChannel(c), status: "sent", at });
      }
      if (p.needsOwner) {
        c.needsOwner = false;
        removeTag(c, "needs you");
      }
    }

    // Remember the owner's answer so the same question is answered alone next time.
    let learned = false;
    if (task.status !== "rejected" && p.needsOwner && note && p.intent && LEARNABLE.includes(p.intent)) {
      const answer = note.replaceAll("{name}", "").trim();
      const faq = st.crm.faqs.find((f) => f.intent === p.intent);
      if (faq) {
        faq.answer = answer;
        faq.updatedAt = at;
      } else st.crm.faqs.push({ intent: p.intent, answer, updatedAt: at });
      learned = true;
    }

    const who = touched.length === 1 ? touched[0].name : `${touched.length} people`;
    const href = touched.length === 1 ? contactHref(touched[0]) : "/customers";
    if (task.status === "rejected") {
      logActivity(st, { kind: "reply", status: "done", title: `Okay, I didn't send the message to ${who}`, taskId: task.id, href });
      return { ok: true, summary: `Skipped message to ${who}.` };
    }
    const sentSomething = (p.items ?? []).some((it) => it.messageId) || !!note;
    logActivity(st, {
      kind: "reply",
      status: "done",
      title: sentSomething ? `Sent your approved message to ${who}` : `Noted. ${who} already has the holding reply`,
      detail: learned ? "I'll use your answer for similar questions from now on." : undefined,
      taskId: task.id,
      href,
    });
    return { ok: true, summary: `Message sent to ${who}.${learned ? " Answer saved for next time." : ""}`, data: { learned } };
  });
};

const approveBroadcast: ApprovalHandler = async (ctx: AgentContext, task: ApprovalTask) => {
  const p = task.payload as BroadcastTaskPayload;
  const note = task.ownerNote?.trim();
  const now = ctx.now;
  return ctx.update((st) => {
    const b = st.crm.broadcasts.find((x) => x.id === p.broadcastId);
    if (!b) return { ok: false, summary: "That broadcast no longer exists." };
    if (b.status !== "awaiting_approval") return { ok: true, summary: "That broadcast was already handled." };
    if (task.status === "rejected") {
      b.status = "rejected";
      logActivity(st, { kind: "crm", status: "done", title: "Okay, I didn't send the WhatsApp offer", taskId: task.id, href: "/customers" });
      return { ok: true, summary: "Broadcast cancelled." };
    }
    const n = deliverBroadcast(st, b, now, note || b.text);
    return { ok: true, summary: `Sent the offer to ${n} past customers.`, data: { sent: n } };
  });
};

/* ------------------------------------ exports ------------------------------------ */

const tools: AgentTool[] = [
  {
    name: TOOL.processInbox,
    module: "crm",
    description:
      "Read new Instagram DMs/comments and WhatsApp messages, save each sender as a contact, reply using only known business facts and the active campaign offer (or draft replies for approval), flag questions the owner must answer, and tag hot leads (bulk or purchase intent). Run several times a day.",
    input: z.object({ max: z.number().int().min(1).max(50).optional() }),
    run: processInbox,
  },
  {
    name: TOOL.runFollowUps,
    module: "crm",
    description:
      "Send one polite follow-up to leads who went quiet for 2+ days, and reorder reminders to past customers whose last order was ~30+ days ago. Never messages anyone more than once in 3 days. Run once a day.",
    input: z.object({}),
    run: (ctx) => runFollowUps(ctx),
  },
  {
    name: TOOL.broadcastOffer,
    module: "crm",
    description:
      "Send the active (or given) campaign's offer as a WhatsApp broadcast to opted-in past customers. Needs the owner's OK unless in full auto. Only once per campaign. Run soon after a campaign starts.",
    input: z.object({ campaignId: z.string().optional() }),
    run: broadcastOffer,
  },
  {
    name: TOOL.requestReviews,
    module: "crm",
    description:
      "Ask customers whose order was 3+ days ago for a Google review (with the review link). Each order is asked once. Run once a day.",
    input: z.object({}),
    run: (ctx) => requestReviews(ctx),
  },
];

export const crm: ModuleExports = {
  tools,
  approvalHandlers: {
    approve_reply: approveReply,
    approve_broadcast: approveBroadcast,
  },
};
