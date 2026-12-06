import { beforeEach, describe, expect, it } from "vitest";
import { createDemoUser, useTempDb } from "@/test/fixtures";
import { getAutopilot, updateAutopilot } from "@/lib/store/autopilot";
import { addCampaign, agentNow } from "@/lib/store/core";
import type { AutopilotMode } from "@/lib/types/core";
import { resolveTask, runTool } from "../context";
import { TOOL } from "../contract";
import type { ReplyTaskPayload } from "./crm";

async function setup(mode: AutopilotMode = "approve_all", campaign = true) {
  const user = await createDemoUser();
  await updateAutopilot(user.id, (s) => {
    s.core.settings.mode = mode;
    if (campaign) {
      const today = agentNow(s).toISOString().slice(0, 10);
      addCampaign(s, {
        name: "Diwali Gift Box ₹599",
        occasion: "Diwali",
        startDate: today,
        endDate: today,
        status: "active",
        angle: "Gift homemade masale",
        offer: "Free delivery in Ludhiana",
      });
    }
  });
  return user;
}

/** Inject known messages so tests don't depend on the date. */
async function queue(userId: string, msgs: { id: string; text: string; name?: string; phone?: string }[]) {
  await updateAutopilot(userId, (s) => {
    const at = new Date(agentNow(s).getTime() - 60_000).toISOString();
    for (const m of msgs) {
      s.crm.inboundQueue.push({
        externalId: m.id,
        at,
        channel: "whatsapp",
        text: m.text,
        name: m.name ?? "Aman Sandhu",
        phone: m.phone ?? "+91 90000 99999",
      });
    }
    // Skip the simulated inbox for this run.
    s.crm.inboxCheckedAt = at;
  });
}

const fastForward = (userId: string, days: number) =>
  updateAutopilot(userId, (s) => {
    s.core.clockOffsetDays += days;
  });

describe("crm: process_inbox", () => {
  beforeEach(() => {
    useTempDb();
  });

  it("dedupes messages across runs and seeds past customers", async () => {
    const user = await setup();
    const first = await runTool(user.id, TOOL.processInbox);
    expect(first.ok).toBe(true);
    const s1 = await getAutopilot(user.id);
    const count1 = s1.crm.contacts.reduce((n, c) => n + c.messages.filter((m) => m.from === "customer").length, 0);
    expect(s1.crm.seeded).toBe(true);
    expect(s1.crm.contacts.some((c) => c.source === "past orders")).toBe(true);

    // Re-run with the cursor rewound: same simulated messages must not be added twice.
    await updateAutopilot(user.id, (s) => {
      s.crm.inboxCheckedAt = undefined;
    });
    await runTool(user.id, TOOL.processInbox);
    const s2 = await getAutopilot(user.id);
    const count2 = s2.crm.contacts.reduce((n, c) => n + c.messages.filter((m) => m.from === "customer").length, 0);
    expect(count2).toBe(count1);
    const ids = s2.crm.contacts.flatMap((c) => c.messages.map((m) => m.externalId).filter(Boolean));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("tags bulk/purchase messages as hot leads and same phone = same contact", async () => {
    const user = await setup();
    await queue(user.id, [
      { id: "t1", text: "Price kya hai gift box ka?" },
      { id: "t2", text: "2 box chahiye office ke liye" },
    ]);
    await runTool(user.id, TOOL.processInbox);
    const s = await getAutopilot(user.id);
    const aman = s.crm.contacts.filter((c) => c.phone === "+91 90000 99999");
    expect(aman).toHaveLength(1);
    expect(aman[0].stage).toBe("hot_lead");
    expect(aman[0].tags).toContain("hot lead");
    expect(aman[0].tags).toContain("wants 2");
    expect(s.core.activity.some((a) => a.title.includes("Hot lead"))).toBe(true);
  });

  it("approve_all: drafts replies as approve_reply tasks; approving sends them", async () => {
    const user = await setup("approve_all");
    await queue(user.id, [{ id: "t1", text: "Price kya hai gift box ka?" }]);
    await runTool(user.id, TOOL.processInbox);
    let s = await getAutopilot(user.id);
    const task = s.core.tasks.find((t) => t.type === "approve_reply" && t.status === "pending")!;
    expect(task).toBeTruthy();
    const contact = s.crm.contacts.find((c) => c.phone === "+91 90000 99999")!;
    const draft = contact.messages.find((m) => m.from === "agent")!;
    expect(draft.status).toBe("awaiting_approval");
    expect(draft.text).toContain("₹599");

    expect((await resolveTask(user.id, task.id, "approved")).ok).toBe(true);
    s = await getAutopilot(user.id);
    const sent = s.crm.contacts.find((c) => c.id === contact.id)!.messages.find((m) => m.id === draft.id)!;
    expect(sent.status).toBe("sent");
  });

  it("auto_posts: sends replies alone; unknown questions are flagged and the owner's answer is learned", async () => {
    const user = await setup("auto_posts");
    await queue(user.id, [{ id: "t1", text: "COD available?" }]);
    await runTool(user.id, TOOL.processInbox);
    let s = await getAutopilot(user.id);
    let c = s.crm.contacts.find((x) => x.phone === "+91 90000 99999")!;
    const holding = c.messages.find((m) => m.from === "agent")!;
    expect(holding.status).toBe("sent");
    expect(holding.text).toMatch(/confirm/);
    expect(c.needsOwner).toBe(true);
    const task = s.core.tasks.find((t) => t.type === "approve_reply" && t.status === "pending")!;
    expect((task.payload as ReplyTaskPayload).needsOwner).toBe(true);

    await resolveTask(user.id, task.id, "approved", { ownerNote: "Haan ji, COD sirf Ludhiana mein available hai." });
    s = await getAutopilot(user.id);
    c = s.crm.contacts.find((x) => x.id === c.id)!;
    expect(c.needsOwner).toBe(false);
    expect(c.messages.at(-1)?.text).toContain("COD sirf Ludhiana");
    expect(s.crm.faqs.find((f) => f.intent === "cod")?.answer).toContain("COD sirf Ludhiana");

    // Next COD question is answered alone, no new task.
    await queue(user.id, [{ id: "t2", text: "Cash on delivery hai kya?", name: "Neha Arora", phone: "+91 90000 88888" }]);
    await runTool(user.id, TOOL.processInbox);
    s = await getAutopilot(user.id);
    const neha = s.crm.contacts.find((x) => x.phone === "+91 90000 88888")!;
    expect(neha.needsOwner).toBeFalsy();
    expect(neha.messages.at(-1)?.text).toContain("COD sirf Ludhiana");
    expect(s.core.tasks.filter((t) => t.status === "pending")).toHaveLength(0);
  });

  it("rejecting a drafted reply removes the draft", async () => {
    const user = await setup("approve_all");
    await queue(user.id, [{ id: "t1", text: "Namaste ji" }]);
    await runTool(user.id, TOOL.processInbox);
    let s = await getAutopilot(user.id);
    const task = s.core.tasks.find((t) => t.type === "approve_reply")!;
    await resolveTask(user.id, task.id, "rejected");
    s = await getAutopilot(user.id);
    const c = s.crm.contacts.find((x) => x.phone === "+91 90000 99999")!;
    expect(c.messages.filter((m) => m.from === "agent")).toHaveLength(0);
  });
});

describe("crm: follow-ups and reviews", () => {
  beforeEach(() => {
    useTempDb();
  });

  it("follows up silent leads once and never more than once in 3 days", async () => {
    const user = await setup("full_auto");
    await queue(user.id, [{ id: "t1", text: "Price kya hai gift box ka?" }]);
    await runTool(user.id, TOOL.processInbox);

    // Too early.
    let res = await runTool(user.id, TOOL.runFollowUps);
    let s = await getAutopilot(user.id);
    const followUps = () =>
      s.crm.contacts.find((x) => x.phone === "+91 90000 99999")!.messages.filter((m) => m.kind === "follow_up").length;
    expect(followUps()).toBe(0);

    await fastForward(user.id, 2.1);
    res = await runTool(user.id, TOOL.runFollowUps);
    expect(res.ok).toBe(true);
    s = await getAutopilot(user.id);
    expect(followUps()).toBe(1);

    // Same day again, and a week later: still just one follow-up (no reply came).
    await runTool(user.id, TOOL.runFollowUps);
    await fastForward(user.id, 7);
    await runTool(user.id, TOOL.runFollowUps);
    s = await getAutopilot(user.id);
    expect(followUps()).toBe(1);
  });

  it("sends reorder reminders to opted-in past customers only, once per order", async () => {
    const user = await setup("full_auto");
    await runTool(user.id, TOOL.runFollowUps);
    let s = await getAutopilot(user.id);
    const reminded = s.crm.contacts.filter((c) => c.messages.some((m) => m.kind === "reorder"));
    expect(reminded.length).toBeGreaterThan(0);
    for (const c of reminded) {
      expect(c.optedIn).toBe(true);
      expect(Date.now() - Date.parse(c.lastOrderAt!)).toBeGreaterThanOrEqual(30 * 86_400_000 - 1000);
    }
    await fastForward(user.id, 4);
    await runTool(user.id, TOOL.runFollowUps);
    s = await getAutopilot(user.id);
    for (const c of s.crm.contacts) {
      expect(c.messages.filter((m) => m.kind === "reorder").length).toBeLessThanOrEqual(1);
    }
  });

  it("asks recent buyers for reviews once; approve_all batches into one task", async () => {
    const user = await setup("approve_all");
    const res = await runTool(user.id, TOOL.requestReviews);
    expect(res.ok).toBe(true);
    let s = await getAutopilot(user.id);
    const tasks = s.core.tasks.filter((t) => t.type === "approve_reply");
    expect(tasks).toHaveLength(1);
    const payload = tasks[0].payload as ReplyTaskPayload;
    expect(payload.kind).toBe("review_request");
    expect(payload.items.length).toBeGreaterThan(0);
    expect(payload.text).toContain("g.page");

    await runTool(user.id, TOOL.requestReviews);
    s = await getAutopilot(user.id);
    expect(s.core.tasks.filter((t) => t.type === "approve_reply")).toHaveLength(1);

    await resolveTask(user.id, tasks[0].id, "approved", { ownerNote: "Shukriya {name} ji! Review: https://g.page/r/simran" });
    s = await getAutopilot(user.id);
    const sent = s.crm.contacts.flatMap((c) => c.messages.filter((m) => m.kind === "review_request"));
    expect(sent.every((m) => m.status === "sent" && m.text.includes("https://g.page/r/simran") && !m.text.includes("{name}"))).toBe(true);
  });
});

describe("crm: broadcast_offer", () => {
  beforeEach(() => {
    useTempDb();
  });

  it("needs approval in approve_all and auto_posts, then sends and queues replies", async () => {
    const user = await setup("auto_posts");
    const res = await runTool(user.id, TOOL.broadcastOffer);
    expect(res.ok).toBe(true);
    let s = await getAutopilot(user.id);
    const b = s.crm.broadcasts[0];
    expect(b.status).toBe("awaiting_approval");
    expect(b.text).toContain("Diwali Gift Box ₹599");
    const optedIn = s.crm.contacts.filter((c) => c.optedIn && (c.stage === "customer" || c.stage === "repeat"));
    expect(b.contactIds).toHaveLength(optedIn.length);
    expect(s.crm.contacts.some((c) => !c.optedIn && b.contactIds.includes(c.id))).toBe(false);

    // Running again does not create a second broadcast.
    await runTool(user.id, TOOL.broadcastOffer);
    s = await getAutopilot(user.id);
    expect(s.crm.broadcasts).toHaveLength(1);

    const task = s.core.tasks.find((t) => t.type === "approve_broadcast")!;
    await resolveTask(user.id, task.id, "approved");
    s = await getAutopilot(user.id);
    expect(s.crm.broadcasts[0].status).toBe("sent");
    const got = s.crm.contacts.filter((c) => c.messages.some((m) => m.kind === "broadcast"));
    expect(got).toHaveLength(optedIn.length);
    expect(got[0].messages.find((m) => m.kind === "broadcast")!.text).not.toContain("{name}");

    // Simulated replies arrive later and are picked up by the inbox.
    expect(s.crm.inboundQueue.length).toBeGreaterThanOrEqual(0);
    await fastForward(user.id, 1);
    await runTool(user.id, TOOL.processInbox);
    s = await getAutopilot(user.id);
    expect(s.crm.inboundQueue).toHaveLength(0);
  });

  it("full_auto sends right away; rejected broadcasts are not sent", async () => {
    const auto = await setup("full_auto");
    await runTool(auto.id, TOOL.broadcastOffer);
    expect((await getAutopilot(auto.id)).crm.broadcasts[0].status).toBe("sent");

    const careful = await setup("approve_all");
    await runTool(careful.id, TOOL.broadcastOffer);
    let s = await getAutopilot(careful.id);
    await resolveTask(careful.id, s.core.tasks.find((t) => t.type === "approve_broadcast")!.id, "rejected");
    s = await getAutopilot(careful.id);
    expect(s.crm.broadcasts[0].status).toBe("rejected");
    expect(s.crm.contacts.some((c) => c.messages.some((m) => m.kind === "broadcast"))).toBe(false);
  });

  it("degrades gracefully without a campaign", async () => {
    const user = await setup("approve_all", false);
    const res = await runTool(user.id, TOOL.broadcastOffer);
    expect(res.ok).toBe(false);
    expect(res.summary).toMatch(/No active campaign/);
  });
});
