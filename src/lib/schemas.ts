import { z } from "zod";

// Every AI output (mock or live Claude) must match these shapes,
// so the UI never cares which provider produced the data.

export const OnboardingInputSchema = z.object({
  ownerName: z.string().min(1),
  businessName: z.string().default(""),
  product: z.string().min(2),
  category: z.string().min(2),
  city: z.string().min(2),
  targetCustomer: z.string().default(""),
  priceRange: z.string().default(""),
  monthlyBudget: z.string().default(""),
  language: z.string().default("Hindi + English"),
  story: z.string().default(""),
});
export type OnboardingInput = z.infer<typeof OnboardingInputSchema>;

export const BrandProfileSchema = z.object({
  summary: z.string(),
  persona: z.object({
    name: z.string(),
    age: z.string(),
    description: z.string(),
    painPoints: z.array(z.string()),
    whereTheyAreOnline: z.array(z.string()),
  }),
  usp: z.string(),
  pricePosition: z.enum(["budget", "mid", "premium"]),
  tone: z.string(),
  contentPillars: z.array(z.string()),
  firstSteps: z.array(z.string()),
});
export type BrandProfile = z.infer<typeof BrandProfileSchema>;

export const BrandKitSchema = z.object({
  nameIdeas: z.array(
    z.object({ name: z.string(), tagline: z.string(), why: z.string() }),
  ),
  palette: z.array(z.object({ name: z.string(), hex: z.string() })),
  fonts: z.object({ heading: z.string(), body: z.string() }),
  voice: z.object({ do: z.array(z.string()), dont: z.array(z.string()) }),
});
export type BrandKit = z.infer<typeof BrandKitSchema>;

export const CalendarPostSchema = z.object({
  day: z.number(),
  date: z.string(),
  format: z.enum(["Reel", "Carousel", "Photo", "Story"]),
  pillar: z.string(),
  idea: z.string(),
  caption: z.string(),
  hashtags: z.array(z.string()),
  bestTime: z.string(),
  festival: z.string().nullable(),
});
export const ContentCalendarSchema = z.object({
  posts: z.array(CalendarPostSchema),
});
export type CalendarPost = z.infer<typeof CalendarPostSchema>;
export type ContentCalendar = z.infer<typeof ContentCalendarSchema>;

// ---- Brand Playbooks (v2) ----
// Stored as JSON per category (shared by every user). Every number carries a status so the UI can
// show what is sourced, what is approximate and what could not be verified. Never present a guess as fact.

export const FactStatusSchema = z.enum(["verified", "approx", "unverified"]);
export type FactStatus = z.infer<typeof FactStatusSchema>;

export const PlaybookChannelSchema = z.enum([
  "instagram",
  "whatsapp",
  "word_of_mouth",
  "own_website",
  "marketplaces",
  "own_stores",
  "retail_shelves",
  "influencers",
  "tv_print",
  "quick_commerce",
]);
export type PlaybookChannel = z.infer<typeof PlaybookChannelSchema>;

export const PlaybookSourceSchema = z.object({
  id: z.string().describe("short id like s1, referenced by facts"),
  title: z.string(),
  url: z.string(),
});

export const PlaybookStatSchema = z.object({
  label: z.string().describe("e.g. 'Started with', 'Revenue FY24'"),
  value: z.string().describe("e.g. '₹80 loan', '₹505 cr'"),
  status: FactStatusSchema,
  sourceIds: z.array(z.string()),
});

export const TurningPointSchema = z.object({
  when: z.string().describe("year or 'YYYY–YYYY'; 'unknown' if not sure"),
  kind: z.enum([
    "start",
    "product",
    "milestone",
    "channel",
    "pricing",
    "packaging",
    "community",
    "influencer",
    "funding",
    "retail",
    "mistake",
  ]),
  title: z.string().describe("max ~8 words"),
  detail: z.string().describe("one or two sentences"),
  figure: z.string().nullable().describe("the number that matters, e.g. '₹6,196 first-year sales', or null"),
  status: FactStatusSchema,
  sourceIds: z.array(z.string()),
});

export const CopyMoveSchema = z.object({
  type: z.enum(["post", "offer", "whatsapp", "packaging", "community", "listing"]),
  title: z.string().describe("the move in under 10 words"),
  how: z.string().describe("exact steps a one-person shop can do this week"),
  cost: z.string().describe("rupee cost, between ₹0 and ₹5,000, e.g. '₹0' or '₹300–₹800'"),
  time: z.string().describe("e.g. '30 min', '1 evening'"),
});
export type CopyMove = z.infer<typeof CopyMoveSchema>;

export const BrandSnapshotSchema = z.object({
  positioning: z.string().describe("their one-line promise"),
  priceBand: z.enum(["budget", "mid", "premium"]),
  pricePoint: z.string().describe("typical price of the hero product, e.g. '₹399 for 200 g', or 'unknown'"),
  channels: z.array(PlaybookChannelSchema),
  story: z.string().describe("the story they tell in one line"),
  visualStyle: z.string().describe("look & feel in one line"),
});
export type BrandSnapshot = z.infer<typeof BrandSnapshotSchema>;

export const PlaybookBrandSchema = z.object({
  name: z.string(),
  founded: z.string(),
  origin: z.string(),
  founders: z.string(),
  tagline: z.string().describe("one line: from what to what"),
  stats: z.array(PlaybookStatSchema).describe("2–4 headline numbers"),
  whyItWorked: z.string().describe("one sentence"),
  turningPoints: z.array(TurningPointSchema),
  copyThis: z.array(CopyMoveSchema).describe("2–3 moves sized for ₹0–₹5,000"),
  dontCopy: z.array(z.object({ what: z.string(), why: z.string() })),
  snapshot: BrandSnapshotSchema,
  sources: z.array(PlaybookSourceSchema),
});
export type PlaybookBrand = z.infer<typeof PlaybookBrandSchema>;

export const PlaybookSchema = z.object({
  version: z.literal(2),
  category: z.string(),
  headline: z.string().describe("one punchy line summing up how brands in this category grew"),
  brands: z.array(PlaybookBrandSchema),
  patterns: z.array(z.object({ title: z.string(), detail: z.string() })),
  mode: z.enum(["curated", "live"]),
  researchedAt: z.string().describe("YYYY-MM-DD"),
});
export type Playbook = z.infer<typeof PlaybookSchema>;
