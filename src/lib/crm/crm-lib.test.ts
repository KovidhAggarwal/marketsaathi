import { describe, expect, it } from "vitest";
import { messagesForDay, simulatedInbox } from "./inbox";
import { classifyMock } from "./intent";
import { composeReplyMock, replyIsGrounded, type BusinessFacts } from "./reply";
import { followUpDue, recordOrder, reorderDue, reviewDue } from "./contacts";
import { defaultCrmSlice } from "@/lib/types/crm";
import type { Contact } from "@/lib/types/crm";

const facts: BusinessFacts = {
  businessName: "Simran's Masale",
  ownerName: "Simran Kaur",
  city: "Ludhiana",
  product: "Masale",
  priceRange: "₹150–₹400",
  campaign: { name: "Diwali Gift Box ₹599", offer: "Free delivery in Ludhiana" },
  faqs: [],
};

describe("simulated inbox", () => {
  it("is deterministic by date", () => {
    expect(messagesForDay("2026-11-01")).toEqual(messagesForDay("2026-11-01"));
    expect(messagesForDay("2026-11-01")).not.toEqual(messagesForDay("2026-11-02"));
    const n = messagesForDay("2026-11-01").length;
    expect(n).toBeGreaterThanOrEqual(2);
    expect(n).toBeLessThanOrEqual(4);
  });

  it("only returns messages inside the window", () => {
    const from = new Date("2026-11-01T00:00:00Z");
    const to = new Date("2026-11-03T00:00:00Z");
    const msgs = simulatedInbox(from, to);
    expect(msgs.length).toBeGreaterThan(0);
    for (const m of msgs) {
      expect(Date.parse(m.at)).toBeGreaterThan(from.getTime());
      expect(Date.parse(m.at)).toBeLessThanOrEqual(to.getTime());
    }
    expect(new Set(msgs.map((m) => m.externalId)).size).toBe(msgs.length);
  });
});

describe("intent classifier (mock)", () => {
  it.each([
    ["Price kya hai gift box ka?", "price", false],
    ["Ludhiana mein delivery hogi?", "delivery", false],
    ["2 box chahiye office ke liye", "bulk_order", true],
    ["COD available?", "cod", false],
    ["Mujhe order karna hai, kaise karun?", "purchase", true],
    ["Namaste ji 🙏", "greeting", false],
    ["Pickle ki bottle leak ho gayi thi, kya karun?", "complaint", false],
  ])("%s → %s", (text, intent, hot) => {
    const c = classifyMock(text);
    expect(c.intent).toBe(intent);
    expect(c.hot).toBe(hot);
  });

  it("reads quantities", () => {
    expect(classifyMock("Office ke liye 10 gift box chahiye").quantity).toBe(10);
  });
});

describe("replies use only known facts", () => {
  it("quotes the campaign price, never an invented one", () => {
    const r = composeReplyMock("price", "Neha Arora", facts);
    expect(r.needsOwner).toBe(false);
    expect(r.text).toContain("₹599");
    expect(replyIsGrounded(r.text, facts)).toBe(true);
    expect(replyIsGrounded("Sirf ₹499 mein!", facts)).toBe(false);
  });

  it("flags unknown policies for the owner", () => {
    for (const intent of ["cod", "delivery", "complaint", "other"] as const) {
      const r = composeReplyMock(intent, "Aman Sandhu", facts);
      expect(r.needsOwner).toBe(true);
      expect(r.text).toMatch(/confirm|personally/);
    }
  });

  it("uses an owner-taught answer", () => {
    const r = composeReplyMock("cod", "Aman", {
      ...facts,
      faqs: [{ intent: "cod", answer: "COD sirf Ludhiana mein hai.", updatedAt: "" }],
    });
    expect(r.needsOwner).toBe(false);
    expect(r.text).toContain("COD sirf Ludhiana");
  });

  it("asks the owner for prices when none are saved", () => {
    const r = composeReplyMock("price", "Neha", { ...facts, priceRange: undefined, campaign: undefined });
    expect(r.needsOwner).toBe(true);
    expect(r.text).not.toMatch(/₹/);
  });
});

describe("follow-up eligibility", () => {
  const now = new Date("2026-11-10T10:00:00Z");
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();
  const base: Contact = {
    id: "c1",
    name: "Test",
    stage: "lead",
    tags: [],
    source: "Instagram",
    createdAt: daysAgo(5),
    totalOrders: 0,
    totalSpentInr: 0,
    messages: [],
  };

  it("nudges a silent lead once, after 2 days", () => {
    const c: Contact = {
      ...base,
      messages: [
        { id: "1", at: daysAgo(3), from: "customer", channel: "instagram_dm", text: "price?" },
        { id: "2", at: daysAgo(3), from: "agent", channel: "instagram_dm", text: "₹599", status: "sent", kind: "reply" },
      ],
    };
    expect(followUpDue(c, now)).toBe(true);
    expect(followUpDue({ ...c, messages: c.messages.map((m) => ({ ...m, at: daysAgo(1) })) }, now)).toBe(false);
    const nudged: Contact = {
      ...c,
      lastFollowUpAt: daysAgo(4),
      messages: [...c.messages, { id: "3", at: daysAgo(4), from: "agent", channel: "instagram_dm", text: "hi", status: "sent", kind: "follow_up" }],
    };
    expect(followUpDue(nudged, now)).toBe(false); // only one follow-up per silence
  });

  it("respects the 3-day gap for reorders and reviews", () => {
    const buyer: Contact = { ...base, stage: "customer", optedIn: true, lastOrderAt: daysAgo(40), totalOrders: 1 };
    expect(reorderDue(buyer, now)).toBe(true);
    expect(reorderDue({ ...buyer, lastFollowUpAt: daysAgo(1) }, now)).toBe(false);
    expect(reorderDue({ ...buyer, optedIn: false }, now)).toBe(false);
    const fresh: Contact = { ...buyer, lastOrderAt: daysAgo(4) };
    expect(reviewDue(fresh, now)).toBe(true);
    expect(reviewDue({ ...fresh, lastReviewRequestAt: daysAgo(1) }, now)).toBe(false);
    expect(reviewDue({ ...fresh, lastOrderAt: daysAgo(1) }, now)).toBe(false);
  });
});

describe("recordOrder", () => {
  it("turns a hot lead into a customer, then a repeat buyer", () => {
    const crm = defaultCrmSlice();
    crm.contacts.push({
      id: "x",
      name: "Aman",
      stage: "hot_lead",
      tags: ["hot lead"],
      source: "WhatsApp",
      createdAt: "",
      totalOrders: 0,
      totalSpentInr: 0,
      messages: [],
    });
    const now = new Date("2026-11-10T10:00:00Z");
    const c = recordOrder(crm, "x", 1198, now, "2 gift boxes")!;
    expect(c.stage).toBe("customer");
    expect(c.tags).not.toContain("hot lead");
    expect(c.lastOrderAt).toBe(now.toISOString());
    recordOrder(crm, "x", 599, now);
    expect(c.stage).toBe("repeat");
    expect(c.totalSpentInr).toBe(1797);
    expect(recordOrder(crm, "missing", 10, now)).toBeNull();
  });
});
