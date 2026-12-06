"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/app/actions";
// Owner clicks are queued as jobs and run by a worker (src/agent/owner.ts).
import { ownerRunTool as runTool } from "@/agent/owner";
import { TOOL, type ToolName } from "@/agent/contract";
import { getUser } from "@/lib/db";
import { currentUserId } from "@/lib/session";
import { updateAutopilot } from "@/lib/store/autopilot";
import { agentNow, logActivity } from "@/lib/store/core";
import { addTag, findContact, preferredChannel, recordOrder, removeTag } from "@/lib/crm/contacts";
import { INTENTS } from "@/lib/crm/intent";
import type { Intent } from "@/lib/types/crm";
import { randomUUID } from "crypto";

async function userId() {
  const id = await currentUserId();
  if (!id || !(await getUser(id))) throw new Error("Please start onboarding first.");
  return id;
}

function fail(err: unknown): ActionResult {
  return { ok: false, error: err instanceof Error ? err.message : "Something went wrong." };
}

async function run(name: ToolName, input: unknown = {}): Promise<ActionResult> {
  try {
    const res = await runTool(await userId(), name, input);
    revalidatePath("/customers");
    return res.ok ? { ok: true, message: res.summary } : { ok: false, error: res.summary };
  } catch (err) {
    return fail(err);
  }
}

export async function checkInbox() {
  return run(TOOL.processInbox);
}
export async function sendFollowUps() {
  return run(TOOL.runFollowUps);
}
export async function broadcastOffer() {
  return run(TOOL.broadcastOffer);
}
export async function askForReviews() {
  return run(TOOL.requestReviews);
}

export async function recordOrderAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  try {
    const id = await userId();
    const contactId = String(form.get("contactId") ?? "");
    const amount = Number(String(form.get("amount") ?? "").replace(/[₹,\s]/g, ""));
    const note = String(form.get("note") ?? "").trim() || undefined;
    if (!Number.isFinite(amount) || amount < 0) return { ok: false, error: "Please enter the order amount in ₹." };
    const name = await updateAutopilot(id, (s) => {
      const c = recordOrder(s.crm, contactId, Math.round(amount), agentNow(s), note);
      if (!c) return null;
      logActivity(s, {
        kind: "crm",
        status: "done",
        title: `${c.name} bought for ₹${Math.round(amount)} 🎉`,
        href: `/customers?c=${c.id}`,
      });
      return c.name;
    });
    if (!name) return { ok: false, error: "Contact not found." };
    revalidatePath("/customers");
    return { ok: true, message: `Saved. ${name} is now a customer.` };
  } catch (err) {
    return fail(err);
  }
}

export async function ownerReplyAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  try {
    const id = await userId();
    const contactId = String(form.get("contactId") ?? "");
    const text = String(form.get("text") ?? "").trim();
    if (!text) return { ok: false, error: "Type a message first." };
    const ok = await updateAutopilot(id, (s) => {
      const c = findContact(s.crm, contactId);
      if (!c) return false;
      c.messages.push({
        id: randomUUID(),
        at: agentNow(s).toISOString(),
        from: "business",
        channel: preferredChannel(c),
        text,
        status: "sent",
      });
      c.needsOwner = false;
      removeTag(c, "needs you");
      return true;
    });
    if (!ok) return { ok: false, error: "Contact not found." };
    revalidatePath("/customers");
    return { ok: true, message: "Sent." };
  } catch (err) {
    return fail(err);
  }
}

export async function saveFaqAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  try {
    const id = await userId();
    const intent = String(form.get("intent") ?? "") as Intent;
    const answer = String(form.get("answer") ?? "").trim();
    if (!(INTENTS as readonly string[]).includes(intent)) return { ok: false, error: "Pick a topic." };
    if (!answer) return { ok: false, error: "Type the answer customers should get." };
    await updateAutopilot(id, (s) => {
      const at = agentNow(s).toISOString();
      const f = s.crm.faqs.find((q) => q.intent === intent);
      if (f) {
        f.answer = answer;
        f.updatedAt = at;
      } else s.crm.faqs.push({ intent, answer, updatedAt: at });
    });
    revalidatePath("/customers");
    return { ok: true, message: "Saved. I'll use this in replies." };
  } catch (err) {
    return fail(err);
  }
}

export async function saveReviewLinkAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  try {
    const id = await userId();
    const link = String(form.get("link") ?? "").trim();
    if (link && !/^https:\/\/\S+$/.test(link)) return { ok: false, error: "Paste the full https:// link." };
    await updateAutopilot(id, (s) => {
      s.crm.googleReviewLink = link || undefined;
    });
    revalidatePath("/customers");
    return { ok: true, message: link ? "Review link saved." : "Review link cleared." };
  } catch (err) {
    return fail(err);
  }
}

export async function toggleOptInAction(contactId: string): Promise<ActionResult> {
  try {
    const id = await userId();
    const now = await updateAutopilot(id, (s) => {
      const c = findContact(s.crm, contactId);
      if (!c) return null;
      c.optedIn = !c.optedIn;
      if (c.optedIn) {
        addTag(c, "whatsapp opt-in");
        removeTag(c, "opted out");
      } else removeTag(c, "whatsapp opt-in");
      return c.optedIn;
    });
    if (now === null) return { ok: false, error: "Contact not found." };
    revalidatePath("/customers");
    return { ok: true, message: now ? "Will get WhatsApp offers." : "Won't get WhatsApp offers." };
  } catch (err) {
    return fail(err);
  }
}
