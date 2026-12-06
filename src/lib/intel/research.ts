import { randomUUID } from "crypto";
import { z } from "zod";
import type { User } from "@/lib/db";
import { daysUntil, upcomingFestivals } from "@/lib/festivals";
import type { Insight } from "@/lib/types/intel";
import { askStructured } from "@/lib/ai/structured";
import { businessProfile, seasonOf, slug, targetFestival, type BusinessProfile, type Season } from "./profile";

/** An insight before it is stored: no id/at yet, key is required. */
export type InsightDraft = Omit<Insight, "id" | "at" | "key"> & { key: string };

const DAY = 86_400_000;
const MAX_INSIGHTS = 60;

const SEASON_CUES: Record<Season, Record<BusinessProfile["kind"], { title: string; detail: string; suggestion: string }>> = {
  winter: {
    food: { title: "Winter cooking season is here", detail: "Sarson ka saag, gajar halwa, pinni and rich gravies: families cook heavier, spicier food in winter and buy masalas in bigger packs.", suggestion: "Post a 30-second saag recipe Reel using your masala and offer a winter value pack." },
    fashion: { title: "Wedding + winter season", detail: "Winter weddings mean people shop for warm ethnic wear and shawls.", suggestion: "Show 3 winter-wedding looks styled with your pieces." },
    beauty: { title: "Dry-skin season", detail: "Cold weather makes people look for moisturising, natural products.", suggestion: "Post a simple winter skin-care routine using your products." },
    general: { title: "Winter buying season", detail: "Year-end gifting and winter routines change what people buy.", suggestion: "Make a winter combo of your best-sellers." },
  },
  summer: {
    food: { title: "Summer: lighter food and pickles", detail: "Aam ka achar season and cooling drinks: people buy pickles and chaat masala.", suggestion: "Share a raw-mango pickle story and a chaat masala recipe." },
    fashion: { title: "Summer cottons", detail: "Shoppers look for breathable cotton and light colours.", suggestion: "Show your coolest cotton pieces in natural light." },
    beauty: { title: "Summer skin care", detail: "Sun, sweat and tanning drive demand for gentle, natural care.", suggestion: "Post a summer glow routine." },
    general: { title: "Summer buying season", detail: "Holidays and heat change what people buy.", suggestion: "Make a summer combo." },
  },
  monsoon: {
    food: { title: "Monsoon chai-pakora mood", detail: "Rainy evenings mean pakoras, chai masala and comfort food.", suggestion: "Post a chai masala + pakora Reel on the next rainy day." },
    fashion: { title: "Monsoon wear", detail: "Quick-dry fabrics and darker colours sell in the rains.", suggestion: "Show monsoon-friendly outfits." },
    beauty: { title: "Monsoon frizz and humidity", detail: "People look for hair and skin fixes for humid weather.", suggestion: "Share one humidity tip with your product." },
    general: { title: "Monsoon buying season", detail: "Rainy days keep people home and shopping online.", suggestion: "Run a rainy-day offer." },
  },
  festive: {
    food: { title: "Festive cooking + gifting season", detail: "Navratri to Diwali: sweets, gifting and big family meals.", suggestion: "Plan gift boxes and festive recipe posts now." },
    fashion: { title: "Festive shopping season", detail: "The biggest ethnic-wear buying weeks of the year.", suggestion: "Show festive looks and offer early-bird delivery." },
    beauty: { title: "Festive glow season", detail: "People prep for celebrations and buy gifts.", suggestion: "Make a festive self-care hamper." },
    general: { title: "Festive season", detail: "Gifting and celebrations drive spending.", suggestion: "Plan a festive offer now." },
  },
};

/**
 * Mock research: festival calendar (real dates) + simulated search trends, competitor moves and a
 * seasonal cue for this category. Deterministic for a given (user, now).
 * Only the festival dates are real; everything else is flagged simulated:true.
 */
export function mockSignals(user: User, now: Date): InsightDraft[] {
  const p = businessProfile(user);
  const out: InsightDraft[] = [];
  const target = targetFestival(now);

  // 1. Festivals in the next 45 days (real calendar data).
  for (const f of upcomingFestivals(now, 45)) {
    const days = daysUntil(f.date, now);
    if (days < 0) continue;
    const isTarget = target?.name === f.name;
    out.push({
      key: `festival:${slug(f.name)}:${f.date}`,
      source: "festival",
      title: days === 0 ? `${f.name} is today` : `${f.name} in ${days} day${days === 1 ? "" : "s"}`,
      detail: `${f.regions}. ${f.angle}.${f.verify ? " (Date shifts every year: double-check it.)" : ""}`,
      relevance: isTarget || days <= 21 ? "high" : "low",
      suggestion: isTarget
        ? `Start your ${f.name} campaign this week: people buy gifts 1–2 weeks before.`
        : `Keep ${f.name} in mind for later.`,
      simulated: false,
      when: f.date,
      expiresAt: new Date(new Date(f.date + "T23:59:59").getTime()).toISOString(),
    });
  }

  // 2. Search trend (simulated).
  const occasion = target?.name ?? "Year-end";
  out.push({
    key: `trend:${slug(occasion)}-gift-hamper`,
    source: "trend",
    title: `"${occasion.toLowerCase()} gift hamper" searches are rising`,
    detail: `Searches for festive gift hampers near ${p.city} are climbing week on week as ${occasion} gets closer. Homemade and local gifts are a growing slice.`,
    relevance: "high",
    suggestion: `Package ${p.giftContents} as a ready-to-gift box.`,
    simulated: true,
    expiresAt: new Date(now.getTime() + 14 * DAY).toISOString(),
  });

  // 3. Competitor move (simulated).
  out.push({
    key: `competitor:${slug(p.city)}-${slug(p.competitorBox)}-${p.competitorPrice}`,
    source: "competitor",
    title: `A ${p.city} brand launched a ₹${p.competitorPrice} ${p.competitorBox}`,
    detail: `A local competitor is pushing a ₹${p.competitorPrice} ${p.competitorBox} on Instagram for ${occasion}. Their posts use stock photos, not the maker's own kitchen.`,
    relevance: "high",
    suggestion: `Undercut at around ₹${Math.round((p.competitorPrice - 100) / 100) * 100 - 1} and show your real kitchen: homemade beats stock photos.`,
    simulated: true,
    expiresAt: new Date(now.getTime() + 21 * DAY).toISOString(),
  });

  // 4. Seasonal buying cue (simulated).
  const season = seasonOf(now);
  const cue = SEASON_CUES[season][p.kind];
  out.push({
    key: `season:${season}:${now.getFullYear()}:${p.kind}`,
    source: "trend",
    title: cue.title,
    detail: cue.detail,
    relevance: "medium",
    suggestion: cue.suggestion,
    simulated: true,
    expiresAt: new Date(now.getTime() + 30 * DAY).toISOString(),
  });

  return out;
}

const LiveInsightsSchema = z.object({
  insights: z.array(
    z.object({
      key: z.string(),
      title: z.string(),
      detail: z.string(),
      relevance: z.enum(["high", "medium", "low"]),
      suggestion: z.string(),
    }),
  ),
});

/**
 * Live research: Claude rewrites the given signals for this business. It may not add facts or
 * numbers beyond the inputs; any key it invents is dropped. Source/simulated/expiry stay from input.
 */
export async function liveSignals(user: User, now: Date, facts: InsightDraft[]): Promise<InsightDraft[]> {
  const p = businessProfile(user);
  const res = await askStructured({
    schema: LiveInsightsSchema,
    prompt: `Business: ${p.businessName} (${p.category}: ${p.product}) in ${p.city}. Today: ${now.toDateString()}.
Target customer: ${user.onboarding.targetCustomer}.

Below are research signals as JSON. Signals with "simulated": true are example data, not verified.
For EACH signal, return an insight with the SAME "key": a short plain-language title, a 1–2 sentence detail and one practical suggestion for this business.
Rules: use only facts in the signals; do not add new numbers, percentages, brand names or claims; keep relevance unless clearly wrong for this business; simple English, Hinglish OK.

${JSON.stringify(facts.map(({ key, source, title, detail, relevance, simulated }) => ({ key, source, title, detail, relevance, simulated })))}`,
  });
  const byKey = new Map(facts.map((f) => [f.key, f]));
  return res.insights.flatMap((r) => {
    const f = byKey.get(r.key);
    return f ? [{ ...f, title: r.title, detail: r.detail, relevance: r.relevance, suggestion: r.suggestion }] : [];
  });
}

/**
 * Drop expired insights, then upsert drafts by key: an existing key is refreshed in place (same id),
 * a new key is added on top. Returns the new list plus which keys were added/refreshed.
 */
export function mergeInsights(existing: Insight[], drafts: InsightDraft[], now: Date) {
  const nowMs = now.getTime();
  const alive = existing.filter((i) => !i.expiresAt || new Date(i.expiresAt).getTime() >= nowMs);
  const expired = existing.length - alive.length;
  const added: Insight[] = [];
  const refreshed: Insight[] = [];
  const at = now.toISOString();
  const seen = new Set<string>();
  for (const d of drafts) {
    if (seen.has(d.key)) continue;
    seen.add(d.key);
    const hit = alive.find((i) => i.key === d.key);
    if (hit) {
      Object.assign(hit, d, { at });
      refreshed.push(hit);
    } else {
      added.push({ id: randomUUID(), at, ...d });
    }
  }
  const insights = [...added, ...alive].slice(0, MAX_INSIGHTS);
  return { insights, added, refreshed, expired };
}

export function worthActing<T extends Pick<Insight, "relevance">>(insights: T[]): T[] {
  return insights.filter((i) => i.relevance !== "low");
}
