import { randomUUID } from "crypto";
import type { Contact, CrmSlice } from "@/lib/types/crm";
import { DAY_MS } from "./random";

// Demo past customers so broadcasts, reorder reminders and review requests have someone to talk to.
// Order dates are relative to the agent clock when seeding.

const PAST: { name: string; phone: string; city: string; daysAgo: number; orders: number; spent: number; optedIn: boolean }[] = [
  { name: "Jaspreet Kaur", phone: "+91 90000 22101", city: "Ludhiana", daysAgo: 34, orders: 3, spent: 1150, optedIn: true },
  { name: "Rajesh Khanna", phone: "+91 90000 22102", city: "Ludhiana", daysAgo: 45, orders: 1, spent: 380, optedIn: true },
  { name: "Meenu Sethi", phone: "+91 90000 22103", city: "Chandigarh", daysAgo: 12, orders: 2, spent: 720, optedIn: true },
  { name: "Balwinder Singh", phone: "+91 90000 22104", city: "Ludhiana", daysAgo: 5, orders: 1, spent: 299, optedIn: true },
  { name: "Pooja Mehta", phone: "+91 90000 22105", city: "Delhi", daysAgo: 62, orders: 4, spent: 1680, optedIn: true },
  { name: "Sukhdeep Grewal", phone: "+91 90000 22106", city: "Ludhiana", daysAgo: 4, orders: 1, spent: 450, optedIn: true },
  { name: "Anjali Gupta", phone: "+91 90000 22107", city: "Jalandhar", daysAgo: 21, orders: 2, spent: 640, optedIn: false },
  { name: "Tarun Ahuja", phone: "+91 90000 22108", city: "Ludhiana", daysAgo: 31, orders: 1, spent: 350, optedIn: true },
];

export function seedPastCustomers(crm: CrmSlice, now: Date): number {
  if (crm.seeded) return 0;
  crm.seeded = true;
  const existing = new Set(crm.contacts.map((c) => c.phone));
  let added = 0;
  for (const p of PAST) {
    if (existing.has(p.phone)) continue;
    const last = new Date(now.getTime() - p.daysAgo * DAY_MS).toISOString();
    const contact: Contact = {
      id: randomUUID(),
      name: p.name,
      phone: p.phone,
      city: p.city,
      stage: p.orders > 1 ? "repeat" : "customer",
      tags: ["past customer", ...(p.optedIn ? ["whatsapp opt-in"] : [])],
      source: "past orders",
      createdAt: new Date(now.getTime() - (p.daysAgo + 30 * (p.orders - 1)) * DAY_MS).toISOString(),
      lastOrderAt: last,
      totalOrders: p.orders,
      totalSpentInr: p.spent,
      messages: [],
      optedIn: p.optedIn,
      // Pretend reviews were already asked for older orders so only fresh buyers get asked.
      lastReviewRequestAt: p.daysAgo > 10 ? last : undefined,
      orders: [{ id: randomUUID(), at: last, amountInr: Math.round(p.spent / p.orders) }],
    };
    crm.contacts.push(contact);
    added++;
  }
  return added;
}
