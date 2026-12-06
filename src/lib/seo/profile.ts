import { randomUUID } from "crypto";
import type { User } from "@/lib/db";
import { FESTIVALS } from "@/lib/festivals";
import type { AutopilotState } from "@/lib/types/autopilot";
import type { Campaign } from "@/lib/types/core";
import type { GbpPost, GbpSpecialHours, GoogleProfile } from "@/lib/types/intel";
import { seedReviews, recalcRating } from "./reviews";
import { unit } from "./random";
import { DAY, addDays, istDate } from "./time";

// SIMULATED Google Business Profile. Everything here is local state until the real
// Google Business Profile API is connected (needs Google verification of the app).

export const DEFAULT_HOURS = "Mon–Sat 10:00 AM – 8:00 PM · Sun 11:00 AM – 6:00 PM";

export function businessName(user: User): string {
  return user.chosenName ?? user.onboarding.businessName ?? "Your business";
}

export function googleCategory(category: string): string {
  const c = category.toLowerCase();
  if (c.includes("spice") || c.includes("masala")) return "Spice store";
  if (c.includes("bak") || c.includes("cake")) return "Home bakery";
  if (c.includes("cloth") || c.includes("boutique") || c.includes("fashion")) return "Boutique";
  if (c.includes("jewel")) return "Jewellery store";
  if (c.includes("salon") || c.includes("beauty")) return "Beauty salon";
  if (c.includes("food") || c.includes("pickle") || c.includes("snack")) return "Food products supplier";
  return `${category} shop`;
}

/** A brand-new simulated profile: basics filled, a few gaps for the agent (and owner) to fix. */
export function createProfile(user: User, now: Date): GoogleProfile {
  const createdAt = new Date(now.getTime() - 30 * DAY).toISOString();
  const reviews = seedReviews(user.id, now);
  const p: GoogleProfile = {
    simulated: true,
    name: businessName(user),
    category: googleCategory(user.onboarding.category),
    city: user.onboarding.city,
    hours: DEFAULT_HOURS,
    description: "",
    attributes: [],
    photoCount: 1,
    specialHours: [],
    posts: [],
    rating: 0,
    reviewCount: 0,
    reviews,
    lastReviewCheckAt: now.toISOString(),
    stats: { views: 140, calls: 6, directions: 4, websiteClicks: 3, updatedAt: now.toISOString() },
    createdAt,
  };
  recalcRating(p);
  return p;
}

/** Makes sure state.intel.google exists and has every field (older saves may lack some). */
export function ensureProfile(state: AutopilotState, user: User, now: Date): GoogleProfile {
  const fresh = createProfile(user, now);
  const saved = state.intel.google;
  if (!saved) {
    state.intel.google = fresh;
    return fresh;
  }
  const merged: GoogleProfile = {
    ...fresh,
    ...saved,
    attributes: saved.attributes ?? [],
    specialHours: saved.specialHours ?? [],
    posts: saved.posts ?? [],
    reviews: saved.reviews ?? fresh.reviews,
    stats: saved.stats ?? fresh.stats,
  };
  state.intel.google = merged;
  return merged;
}

// ---------- completeness ----------

export type ChecklistItem = {
  key: string;
  label: string;
  done: boolean;
  weight: number;
  fixBy: "agent" | "owner";
  tip: string;
};

export function completeness(p: GoogleProfile, state: AutopilotState, now: Date) {
  const campaign = state.core.campaigns.find((c) => c.status === "active");
  const recentPost = p.lastPostAt ? now.getTime() - new Date(p.lastPostAt).getTime() < 7 * DAY : false;
  const unreplied = p.reviews.filter((r) => !r.reply).length;
  const igHandle = instagramHandle(state);
  const photosAvailable = usablePhotoCount(state);
  const items: ChecklistItem[] = [
    { key: "basics", label: "Name and category", done: !!p.name && !!p.category, weight: 10, fixBy: "agent", tip: "Shows up correctly in Google search and Maps." },
    { key: "hours", label: "Opening hours", done: !!p.hours, weight: 10, fixBy: "agent", tip: "People check hours before calling or visiting." },
    { key: "description", label: "Business description", done: p.description.length >= 80, weight: 15, fixBy: "agent", tip: "A short story with what you sell and where helps you appear in more searches." },
    { key: "phone", label: "Phone / WhatsApp number", done: !!p.phone, weight: 10, fixBy: "owner", tip: "Customers can call you straight from Google. Share your WhatsApp number with the agent." },
    { key: "website", label: "Link to your shop or Instagram", done: !!p.website, weight: 10, fixBy: igHandle ? "agent" : "owner", tip: igHandle ? "The agent will link your Instagram page." : "Connect Instagram so the agent can link it here." },
    { key: "attributes", label: "Highlights (delivery, women-owned…)", done: p.attributes.length >= 3, weight: 10, fixBy: "agent", tip: "Little badges that make you stand out next to bigger shops." },
    { key: "photos", label: "At least 5 real photos", done: p.photoCount >= 5, weight: 10, fixBy: photosAvailable >= 5 ? "agent" : "owner", tip: photosAvailable >= 5 ? "The agent will add your uploaded product photos." : "Upload 5 real photos of your products or kitchen in Content." },
    { key: "post", label: "A Google post in the last 7 days", done: recentPost, weight: 10, fixBy: "agent", tip: "Fresh posts keep your profile active and bring more views." },
    { key: "festival", label: "Festival hours", done: !campaign?.occasion || p.specialHours.length > 0, weight: 5, fixBy: "agent", tip: "Tell people when you're open during the festival rush." },
    { key: "reviews", label: "Every review has a reply", done: unreplied === 0, weight: 10, fixBy: "agent", tip: unreplied ? `${unreplied} review(s) waiting for a reply.` : "Replying shows you care: Google likes it too." },
  ];
  const total = items.reduce((n, i) => n + i.weight, 0);
  const score = Math.round((items.filter((i) => i.done).reduce((n, i) => n + i.weight, 0) / total) * 100);
  return { score, items, fixes: items.filter((i) => !i.done) };
}

function instagramHandle(state: AutopilotState): string | undefined {
  const conns = Array.isArray(state.publishing?.connections) ? state.publishing.connections : [];
  const ig = conns.find((c) => c.key === "instagram" && c.status === "connected" && c.handle);
  return ig?.handle;
}

function usablePhotoCount(state: AutopilotState): number {
  const media = Array.isArray(state.content?.media) ? state.content.media : [];
  return media.filter((m) => m.kind === "photo" || m.kind === "image_out").length;
}

// ---------- fixes the agent can make on its own ----------

export type ProfileFieldFixes = {
  description?: string;
  attributes?: string[];
  website?: string;
  photoCount?: number;
};

export function mockDescription(user: User): string {
  const o = user.onboarding;
  const name = businessName(user);
  const story = o.story ? ` ${o.story.trim().replace(/\.?$/, ".")}` : "";
  const rawUsp = user.profile?.usp?.trim() ?? "";
  const overlaps = !!o.story && rawUsp.includes(o.story.trim().slice(0, 20));
  const usp = rawUsp && !overlaps ? ` ${rawUsp.replace(/\.?$/, ".")}` : "";
  return `${name}: ${o.product} from ${o.city}.${story}${usp} Order on WhatsApp for home delivery, or call us for bulk and gifting orders.`.slice(0, 750);
}

export function suggestedAttributes(user: User): string[] {
  const attrs = ["Home delivery", "Online orders on WhatsApp", "Made in small batches"];
  const o = user.onboarding;
  if (/kaur|simran|priya|neha|anita|sunita|pooja|meena/i.test(o.ownerName)) attrs.push("Women-owned");
  if (/gift|festival|wedding/i.test(`${o.story} ${o.product}`)) attrs.push("Gift packing available");
  return attrs;
}

/** What the agent could fill right now. Missing description text is filled by the caller (mock or AI). */
export function agentFieldFixes(p: GoogleProfile, state: AutopilotState, user: User): ProfileFieldFixes {
  const fixes: ProfileFieldFixes = {};
  if (p.description.length < 80) fixes.description = mockDescription(user);
  if (p.attributes.length < 3) {
    fixes.attributes = Array.from(new Set([...p.attributes, ...suggestedAttributes(user)]));
  }
  const ig = instagramHandle(state);
  if (!p.website && ig) fixes.website = `https://instagram.com/${ig.replace(/^@/, "")}`;
  const photos = usablePhotoCount(state);
  if (p.photoCount < 5 && photos > p.photoCount) fixes.photoCount = Math.min(photos + 1, 20);
  return fixes;
}

export function applyFieldFixes(p: GoogleProfile, f: ProfileFieldFixes) {
  if (f.description) p.description = f.description;
  if (f.attributes) p.attributes = f.attributes;
  if (f.website) p.website = f.website;
  if (f.photoCount) p.photoCount = Math.max(p.photoCount, f.photoCount);
}

export function describeFixes(f: ProfileFieldFixes): string[] {
  const out: string[] = [];
  if (f.description) out.push("business description");
  if (f.attributes) out.push("highlights");
  if (f.website) out.push("Instagram link");
  if (f.photoCount) out.push("product photos");
  return out;
}

// ---------- festival hours ----------

const KNOWN_FESTIVAL_DATES: Record<string, string[]> = {
  diwali: ["2025-10-20", "2026-11-08", "2027-10-29", "2028-10-17"],
  holi: ["2026-03-04", "2027-03-22"],
  rakhi: ["2026-08-28", "2027-08-17"],
  "raksha bandhan": ["2026-08-28", "2027-08-17"],
  lohri: ["2027-01-13"],
};

/** Best guess for the festival day of a campaign: known date inside the campaign window, else its end date. */
export function festivalDay(c: Campaign): string {
  const occ = (c.occasion ?? c.name).toLowerCase();
  const candidates = [
    ...Object.entries(KNOWN_FESTIVAL_DATES).filter(([k]) => occ.includes(k)).flatMap(([, d]) => d),
    ...FESTIVALS.filter((f) => occ.includes(f.name.toLowerCase().split(" ")[0])).map((f) => f.date),
  ];
  const latest = addDays(c.endDate, 3);
  return candidates.find((d) => d >= c.startDate && d <= latest) ?? c.endDate;
}

export function festivalHours(c: Campaign, now: Date): GbpSpecialHours[] {
  const day = festivalDay(c);
  const label = c.occasion ?? "Festival";
  const today = istDate(now);
  return [
    { date: addDays(day, -2), label: `${label} rush`, hours: "9:00 AM – 10:00 PM" },
    { date: addDays(day, -1), label: `${label} rush`, hours: "9:00 AM – 10:00 PM" },
    { date: day, label, hours: "10:00 AM – 2:00 PM" },
  ].filter((h) => h.date >= today);
}

// ---------- offer post ----------

export function mockOfferPost(c: Campaign, user: User): Pick<GbpPost, "title" | "text" | "offer"> {
  const name = businessName(user);
  const occasion = c.occasion ?? "Festive";
  const offer = c.offer ?? c.name;
  const angle = c.angle.trim().replace(/\.?$/, ".");
  return {
    title: c.name,
    offer,
    text: `${occasion} special from ${name}, ${user.onboarding.city}! ${angle} ${offer}. Order on WhatsApp for home delivery: limited boxes every day. Gift packing free on request.`.slice(0, 1500),
  };
}

export function newGbpPost(fields: Omit<GbpPost, "id">): GbpPost {
  return { id: randomUUID(), ...fields };
}

export function publishGbpPost(p: GoogleProfile, post: GbpPost, now: Date) {
  post.status = "published";
  post.publishedAt = now.toISOString();
  p.lastPostAt = post.publishedAt;
  if (!p.posts.some((x) => x.id === post.id)) p.posts.unshift(post);
}

// ---------- simulated insights ----------

/**
 * Grows the simulated views/calls/directions day by day since the last update.
 * More recent Google posts and more reviews -> more views (like the real thing, roughly).
 */
export function growStats(p: GoogleProfile, now: Date) {
  const last = new Date(p.stats.updatedAt).getTime();
  const days = Math.min(60, Math.floor((now.getTime() - last) / DAY));
  if (days <= 0) return;
  for (let i = 1; i <= days; i++) {
    const dayMs = last + i * DAY;
    const recentPosts = p.posts.filter(
      (x) => x.publishedAt && dayMs - new Date(x.publishedAt).getTime() < 7 * DAY && new Date(x.publishedAt).getTime() <= dayMs,
    ).length;
    const jitter = 0.8 + unit(`${p.createdAt}:${istDate(new Date(dayMs))}`) * 0.4;
    const views = Math.round((22 + 16 * recentPosts + Math.min(p.reviewCount, 60) * 0.4) * jitter);
    p.stats.views += views;
    p.stats.calls += Math.round(views * 0.05);
    p.stats.directions += Math.round(views * 0.035);
    p.stats.websiteClicks += Math.round(views * 0.03);
  }
  p.stats.updatedAt = new Date(last + days * DAY).toISOString();
}
