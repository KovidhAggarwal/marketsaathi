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

export const PlaybookSchema = z.object({
  category: z.string(),
  brands: z.array(
    z.object({
      name: z.string(),
      founded: z.string(),
      origin: z.string(),
      oneLiner: z.string(),
      timeline: z.array(z.object({ when: z.string(), event: z.string() })),
      didRight: z.array(z.string()),
      mistakes: z.array(z.string()),
      copyThis: z.array(z.string()),
    }),
  ),
  patterns: z.array(z.string()),
});
export type Playbook = z.infer<typeof PlaybookSchema>;
