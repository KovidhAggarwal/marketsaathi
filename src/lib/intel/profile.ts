import type { User } from "@/lib/db";
import { daysUntil, upcomingFestivals, type Festival } from "@/lib/festivals";

// Business + calendar context shared by trend research and campaign ideas.
// Pure functions of (user, now) so mock output is deterministic and testable.

export type CategoryKind = "food" | "fashion" | "beauty" | "general";
export type Season = "winter" | "summer" | "monsoon" | "festive";

export type BusinessProfile = {
  kind: CategoryKind;
  businessName: string;
  city: string;
  category: string;
  product: string;
  /** What goes in a gift box, e.g. "3 masalas + 1 pickle". */
  giftContents: string;
  /** A small freebie to add to orders, e.g. "50g mini masala". */
  freebie: string;
  /** Short product word used in search phrases, e.g. "masala". */
  searchWord: string;
  /** Price a (simulated) local competitor charges for a festive box. */
  competitorPrice: number;
  competitorBox: string;
};

export function categoryKind(category: string, product = ""): CategoryKind {
  const t = `${category} ${product}`.toLowerCase();
  if (/(spice|masala|pickle|achar|food|snack|sweet|mithai|bak|cake|tea|chai|namkeen|ghee|honey|kitchen)/.test(t)) return "food";
  if (/(cloth|saree|sari|kurta|fashion|wear|jewel|dupatta|suit|apparel)/.test(t)) return "fashion";
  if (/(skin|beauty|soap|candle|cosmetic|hair|oil|scrub|perfume)/.test(t)) return "beauty";
  return "general";
}

export function businessProfile(user: User): BusinessProfile {
  const o = user.onboarding;
  const kind = categoryKind(o.category, o.product);
  const base = {
    kind,
    businessName: user.chosenName || o.businessName || "your business",
    city: o.city || "your city",
    category: o.category,
    product: o.product,
  };
  switch (kind) {
    case "food":
      return { ...base, giftContents: "3 masalas + 1 pickle", freebie: "50g mini masala", searchWord: "masala", competitorPrice: 699, competitorBox: "dry-fruit + masala box" };
    case "fashion":
      return { ...base, giftContents: "kurta + dupatta set", freebie: "matching potli bag", searchWord: "ethnic wear", competitorPrice: 1499, competitorBox: "festive kurta combo" };
    case "beauty":
      return { ...base, giftContents: "soap + candle + scrub", freebie: "travel-size soap", searchWord: "handmade gift", competitorPrice: 899, competitorBox: "self-care hamper" };
    default:
      return { ...base, giftContents: "your 3 best-sellers", freebie: "free sample", searchWord: o.category.toLowerCase() || "gift", competitorPrice: 799, competitorBox: "festive combo" };
  }
}

export function seasonOf(now: Date): Season {
  const m = now.getMonth(); // 0 = Jan
  if (m === 9) return "festive"; // October
  if (m >= 10 || m <= 1) return "winter"; // Nov–Feb
  if (m >= 2 && m <= 5) return "summer"; // Mar–Jun
  return "monsoon"; // Jul–Sep
}

/** The festival a campaign should aim at: nearest one at least 3 days out, within 45 days. */
export function targetFestival(now: Date): (Festival & { days: number }) | undefined {
  return upcomingFestivals(now, 45)
    .map((f) => ({ ...f, days: daysUntil(f.date, now) }))
    .filter((f) => f.days >= 3)
    .sort((a, b) => a.days - b.days)[0];
}

export function addDaysISO(now: Date, days: number): string {
  const d = new Date(now.getTime() + days * 86_400_000);
  return d.toLocaleDateString("en-CA");
}

export function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
