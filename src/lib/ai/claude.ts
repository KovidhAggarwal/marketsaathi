import type { AIProvider } from "./provider";
import {
  BrandKitSchema,
  BrandProfileSchema,
  ContentCalendarSchema,
  PlaybookSchema,
  type OnboardingInput,
  type BrandProfile,
} from "../schemas";
import { localISODate, type Festival } from "../festivals";
import { askStructured, HEAVY_MODEL, LIGHT_MODEL } from "./structured";

export class ClaudeProvider implements AIProvider {
  readonly mode = "live" as const;

  brandProfile(input: OnboardingInput) {
    return askStructured({
      model: HEAVY_MODEL,
      schema: BrandProfileSchema,
      maxTokens: 4000,
      prompt: `Create a brand profile for this new seller.
Owner details (JSON): ${JSON.stringify(input)}
Give: a 2-sentence summary, one target customer persona, the unique selling point,
price position, tone of voice, 4 content pillars and 5 concrete first steps for this week.`,
    });
  }

  brandKit(input: OnboardingInput, profile: BrandProfile) {
    return askStructured({
      model: HEAVY_MODEL,
      schema: BrandKitSchema,
      maxTokens: 3000,
      prompt: `Create a brand kit.
Owner details: ${JSON.stringify(input)}
Brand profile: ${JSON.stringify(profile)}
Give 5 brand name ideas (keep the owner's business name as the first idea if they gave one) each with a tagline and why it works,
a 5-colour palette with hex codes that suits the product, a Google Fonts heading + body pairing,
and 4 voice do's and 4 don'ts.`,
    });
  }

  calendar(
    input: OnboardingInput,
    profile: BrandProfile,
    brandName: string,
    startDate: Date,
    festivals: Festival[],
  ) {
    return askStructured({
      model: LIGHT_MODEL,
      schema: ContentCalendarSchema,
      maxTokens: 16000,
      prompt: `Create a 30-day Instagram/Facebook content calendar for "${brandName}".
Owner details: ${JSON.stringify(input)}
Brand profile: ${JSON.stringify(profile)}
Day 1 is ${localISODate(startDate)}. Use real dates (YYYY-MM-DD).
Upcoming festivals to tie in on or a few days before their date: ${JSON.stringify(festivals)}
Mix Reels (at least 12), Carousels, Photos and Stories. Write captions in ${input.language},
max 60 words each, 5-8 relevant hashtags, and a best posting time in IST.`,
    });
  }

  playbook(category: string) {
    return askStructured({
      model: HEAVY_MODEL,
      schema: PlaybookSchema,
      maxTokens: 8000,
      prompt: `Write a brand playbook for the Indian "${category}" category for a beginner seller.
Pick 4 well-known successful brands in this category (mix of legacy and newer direct-to-consumer brands).
For each: founding year and origin, a one-line summary, 3-5 timeline milestones, what they did right,
public mistakes or setbacks, and what a tiny new seller can copy this week.
Use only widely reported facts. If you are not sure of a year, write "unknown" rather than guessing.
End with 4 patterns common to all of them.`,
    });
  }
}
