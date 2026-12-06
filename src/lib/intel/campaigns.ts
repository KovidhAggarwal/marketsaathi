import { z } from "zod";
import type { User } from "@/lib/db";
import type { Insight } from "@/lib/types/intel";
import type { TaskOption } from "@/lib/types/core";
import { askStructured } from "@/lib/ai/structured";
import { addDaysISO, businessProfile, seasonOf, targetFestival, type BusinessProfile } from "./profile";

/** One campaign idea, stored in the choose_campaign task payload. */
export type CampaignOption = {
  id: string; // template id in mock mode ("gift-box"), "live-1".. in live mode
  name: string;
  occasion?: string;
  angle: string;
  offer: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;
  whyNow: string;
  effort: "low" | "medium" | "high";
  effortNote: string;
};

export type ChooseCampaignPayload = {
  options: CampaignOption[];
  occasion?: string;
  round: number; // 1 = first proposal, 2+ = regenerated after owner feedback
  ownerNote?: string;
  generatedBy: "mock" | "live";
};

type Ctx = {
  p: BusinessProfile;
  occasion: string;
  festivalDate?: string;
  days?: number;
  start: string;
  hasHamperTrend: boolean;
  hasCompetitor: boolean;
  price?: number;
};

type Template = { id: string; keywords: RegExp; build(c: Ctx): Omit<CampaignOption, "id"> };

const SEASON_COMBO: Record<string, string> = {
  winter: "Winter Sarson-Saag Masala Combo",
  summer: "Summer Chaat & Achar Combo",
  monsoon: "Monsoon Chai-Pakora Combo",
  festive: "Festive Kitchen Combo",
};

const TEMPLATES: Template[] = [
  {
    id: "gift-box",
    keywords: /(gift|box|hamper|price|₹|\brs\b|cheap|undercut)/i,
    build: (c) => {
      const price = c.price ?? Math.max(199, Math.round((c.p.competitorPrice - 100) / 100) * 100 - 1);
      return {
        name: `${c.occasion} Gift Box ₹${price}`,
        occasion: c.occasion,
        angle: `A homemade ${c.occasion} gift that feels personal, made in your own kitchen`,
        offer: `₹${price} gift box: ${c.p.giftContents}, gift-wrapped, free delivery in ${c.p.city}`,
        startDate: c.start,
        endDate: c.festivalDate ?? addDaysISO(new Date(c.start + "T00:00:00"), 14),
        whyNow: [
          c.days !== undefined ? `${c.occasion} is in ${c.days} days and people gift 1–2 weeks before.` : `Gifting season is on.`,
          c.hasHamperTrend ? "Gift-hamper searches are rising." : "",
          c.hasCompetitor ? `A local brand sells a ₹${c.p.competitorPrice} box; yours is cheaper and truly homemade.` : "",
        ].filter(Boolean).join(" "),
        effort: "medium",
        effortNote: "4 product photos + 3 short clips from you; we make ~6 posts and a Reel",
      };
    },
  },
  {
    id: "corporate-bulk",
    keywords: /(bulk|corporate|office|company|b2b|wholesale|staff|client)/i,
    build: (c) => ({
      name: `Corporate ${c.occasion} hampers (bulk)`,
      occasion: c.occasion,
      angle: `Offices and shops in ${c.p.city} gifting staff and clients something homemade`,
      offer: `10+ boxes at a bulk price, with a custom name tag on each`,
      startDate: c.start,
      endDate: c.festivalDate ? addDaysISO(new Date(c.festivalDate + "T00:00:00"), -3) : addDaysISO(new Date(c.start + "T00:00:00"), 14),
      whyNow: `Companies finalise ${c.occasion} gifts early; one office order can equal 20 normal orders.`,
      effort: "high",
      effortNote: "Photos of a stacked hamper + a WhatsApp message to local offices; bigger orders to pack",
    }),
  },
  {
    id: "free-mini",
    keywords: /(free|repeat|existing|loyal|old customer|easy|simple|less work|low effort)/i,
    build: (c) => ({
      name: `Free ${c.p.freebie} with every order`,
      occasion: c.occasion,
      angle: "Reward your buyers and get repeat orders without cutting prices",
      offer: `Free ${c.p.freebie} on every order above ₹399`,
      startDate: c.start,
      endDate: addDaysISO(new Date(c.start + "T00:00:00"), 14),
      whyNow: "No discount needed: a small free gift makes people order now and tell friends.",
      effort: "low",
      effortNote: "2 photos of the freebie; we post and message past customers",
    }),
  },
  {
    id: "season-combo",
    keywords: /(recipe|season|winter|combo|value|pack|family)/i,
    build: (c) => {
      const season = seasonOf(new Date(c.start + "T00:00:00"));
      const name = c.p.kind === "food" ? SEASON_COMBO[season] : `${season[0].toUpperCase()}${season.slice(1)} special combo`;
      return {
        name: `${name} ₹349`,
        occasion: `${season[0].toUpperCase()}${season.slice(1)}`,
        angle: "Seasonal recipe content that makes people hungry, then a simple combo to buy",
        offer: `₹349 combo of 3 seasonal best-sellers`,
        startDate: c.start,
        endDate: addDaysISO(new Date(c.start + "T00:00:00"), 21),
        whyNow: "Seasonal cooking is peaking and recipe Reels get saved and shared.",
        effort: "low",
        effortNote: "1 cooking clip + 2 photos; we write the recipe posts",
      };
    },
  },
  {
    id: "early-bird",
    keywords: /(early|pre-?order|advance|discount|%|off)/i,
    build: (c) => ({
      name: `Early-bird ${c.occasion} pre-orders: 10% off`,
      occasion: c.occasion,
      angle: "Lock in orders early so you can plan stock and avoid last-minute rush",
      offer: `10% off ${c.occasion} orders placed this week`,
      startDate: c.start,
      endDate: addDaysISO(new Date(c.start + "T00:00:00"), 7),
      whyNow: "Early orders tell you how much to make, and buyers like beating the rush.",
      effort: "low",
      effortNote: "1 photo + a WhatsApp broadcast; we handle the posts",
    }),
  },
  {
    id: "refer-friend",
    keywords: /(refer|friend|share|word of mouth|whatsapp|group)/i,
    build: (c) => ({
      name: "Share & save: ₹50 off for you and a friend",
      occasion: c.occasion,
      angle: "Turn happy customers into your sales team on WhatsApp",
      offer: "₹50 off for the buyer and the friend they refer",
      startDate: c.start,
      endDate: addDaysISO(new Date(c.start + "T00:00:00"), 21),
      whyNow: "Festive WhatsApp groups are busy; a referral rides that wave.",
      effort: "low",
      effortNote: "No new photos needed; we send the message and track codes",
    }),
  },
];

const DEFAULT_ORDER = ["gift-box", "corporate-bulk", "free-mini"];

function buildCtx(user: User, now: Date, insights: Insight[], note?: string): Ctx {
  const p = businessProfile(user);
  const f = targetFestival(now);
  const priceMatch = note?.match(/(?:₹|rs\.?\s*)\s*(\d{2,5})|(\d{2,5})\s*(?:rs|rupees)/i);
  return {
    p,
    occasion: f?.name ?? "Year-end",
    festivalDate: f?.date,
    days: f?.days,
    start: addDaysISO(now, 1),
    hasHamperTrend: insights.some((i) => i.source === "trend" && /hamper|gift/i.test(i.title)),
    hasCompetitor: insights.some((i) => i.source === "competitor"),
    price: priceMatch ? Number(priceMatch[1] ?? priceMatch[2]) : undefined,
  };
}

/**
 * Mock campaign ideas: 3 distinct options. With an owner note, options matching the note's words
 * come first and previously shown ideas are avoided where possible.
 */
export function mockCampaignOptions(
  user: User,
  now: Date,
  insights: Insight[],
  opts: { ownerNote?: string; avoidIds?: string[] } = {},
): CampaignOption[] {
  const c = buildCtx(user, now, insights, opts.ownerNote);
  let ids: string[];
  if (!opts.ownerNote && !opts.avoidIds?.length) {
    ids = DEFAULT_ORDER;
  } else {
    const avoid = new Set(opts.avoidIds ?? []);
    const note = opts.ownerNote ?? "";
    const scored = TEMPLATES.map((t, i) => ({
      id: t.id,
      score: (note && t.keywords.test(note) ? 10 : 0) + (avoid.has(t.id) ? -5 : 0) - i * 0.1,
    })).sort((a, b) => b.score - a.score);
    ids = scored.slice(0, 3).map((s) => s.id);
  }
  const moment = opts.ownerNote ? momentOption(c, now, opts.ownerNote) : undefined;
  if (moment) ids = ids.filter((id) => !avoidSet(opts).has(id)).slice(0, 2);
  const built = ids.map((id) => {
    const t = TEMPLATES.find((x) => x.id === id)!;
    const o = t.build(c);
    if (opts.ownerNote && !moment) o.whyNow = `You said: "${opts.ownerNote}". ${o.whyNow}`;
    return { id, ...o };
  });
  return moment ? [moment, ...built] : built;
}

const avoidSet = (opts: { avoidIds?: string[] }) => new Set(opts.avoidIds ?? []);

const MOMENT_OFFER: Record<BusinessProfile["kind"], string> = {
  food: "Special pack for the moment + free delivery in town for 2+ packs",
  fashion: "Moment-ready picks with free alterations or a matching accessory",
  beauty: "A small themed gift set at a friendly price",
  general: "A themed combo of your best-sellers at a small discount",
};

/**
 * "Plan for this" from the Night Watchman sends a note like "Build it around: <moment>. <suggestion>".
 * In mock mode turn that into a real first option about the moment (live mode asks Claude instead).
 */
function momentOption(c: Ctx, now: Date, note: string): CampaignOption | undefined {
  const m = note.match(/^Build it around: (.+?)\.(?:\s+([\s\S]*))?$/);
  if (!m) return undefined;
  const title = m[1].trim();
  const name = title
    .replace(/\s*\(around [^)]*\)$/, "")
    .replace(/ (is on in .*|is coming|in \d+ days?|starts .*|today|tomorrow|this week.*|this sunday.*)$/i, "")
    .replace(/^It's /, "")
    .trim();
  const label = name.charAt(0).toUpperCase() + name.slice(1);
  return {
    id: `moment-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 30)}`,
    name: `${label} special`,
    occasion: label,
    angle: m[2]?.trim() || `Show up for ${label} in ${c.p.city} before anyone else does.`,
    offer: MOMENT_OFFER[c.p.kind],
    startDate: addDaysISO(now, 0),
    endDate: addDaysISO(now, 10),
    whyNow: `The Night Watchman spotted this: "${title}". Quick, local campaigns around real moments get more replies than generic posts.`,
    effort: "low",
    effortNote: "2 photos or 1 short clip from you; we write the posts and the WhatsApp message.",
  };
}

const LiveOptionsSchema = z.object({
  options: z
    .array(
      z.object({
        name: z.string(),
        angle: z.string(),
        offer: z.string(),
        startDate: z.string().describe("YYYY-MM-DD"),
        endDate: z.string().describe("YYYY-MM-DD"),
        whyNow: z.string(),
        effort: z.enum(["low", "medium", "high"]),
        effortNote: z.string(),
      }),
    )
    .length(3),
});

/** Live campaign ideas from Claude, grounded in the given insights. The caller falls back to mock on error. */
export async function liveCampaignOptions(
  user: User,
  now: Date,
  insights: Insight[],
  opts: { ownerNote?: string; previous?: CampaignOption[] } = {},
): Promise<CampaignOption[]> {
  const c = buildCtx(user, now, insights, opts.ownerNote);
  const res = await askStructured({
    schema: LiveOptionsSchema,
    prompt: `Business: ${c.p.businessName} (${c.p.category}: ${c.p.product}) in ${c.p.city}. Price range ${user.onboarding.priceRange}. Monthly budget ${user.onboarding.monthlyBudget}.
Today: ${now.toLocaleDateString("en-CA")}. Next occasion: ${c.occasion}${c.festivalDate ? ` on ${c.festivalDate} (${c.days} days away)` : ""}.

Research (items marked simulated are example signals, not verified):
${insights.map((i) => `- [${i.source}${i.simulated ? ", simulated" : ""}] ${i.title}: ${i.detail}`).join("\n") || "- none"}
${opts.previous?.length ? `\nThe owner did not pick these earlier ideas, so make different ones:\n${opts.previous.map((o) => `- ${o.name}`).join("\n")}` : ""}
${opts.ownerNote ? `\nOwner's feedback (follow it): "${opts.ownerNote}"` : ""}

Propose exactly 3 clearly different marketing campaigns (e.g. a gift box, a bulk/corporate offer, a no-discount freebie).
Each needs: short name with price if any, angle, concrete offer in ₹, startDate from ${c.start}, endDate on or before the occasion where relevant, why now (use only the research above, no invented numbers), effort (low/medium/high) and what the owner must provide (photos/clips).`,
  });
  return res.options.map((o, i) => ({
    ...o,
    id: `live-${i + 1}`,
    occasion: c.occasion,
    startDate: /^\d{4}-\d{2}-\d{2}$/.test(o.startDate) ? o.startDate : c.start,
    endDate: /^\d{4}-\d{2}-\d{2}$/.test(o.endDate) ? o.endDate : c.festivalDate ?? addDaysISO(now, 15),
  }));
}

const EFFORT_LABEL = { low: "Easy", medium: "Some work", high: "Big effort" } as const;

export function toTaskOptions(options: CampaignOption[]): TaskOption[] {
  return options.map((o) => ({
    id: o.id,
    label: o.name,
    detail: `${o.offer}. ${o.startDate} → ${o.endDate}. ${EFFORT_LABEL[o.effort]}: ${o.effortNote}. Why now: ${o.whyNow}`,
  }));
}

export function effortLabel(e: CampaignOption["effort"]) {
  return EFFORT_LABEL[e];
}
