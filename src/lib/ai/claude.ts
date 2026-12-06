import type Anthropic from "@anthropic-ai/sdk";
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
import { askStructured, claude, HEAVY_MODEL, LIGHT_MODEL, SYSTEM_PROMPT } from "./structured";
import { collectSearchUrls, sanitizeLivePlaybook } from "../playbooks";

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

  /**
   * Live research: Claude searches the web first, then the findings are turned into the playbook
   * schema with askStructured(). Only URLs that came back from search may be cited; anything
   * else is stripped and "verified" facts without a real source are downgraded.
   */
  async playbook(category: string) {
    const question = `I sell "${category}" from home in India and I'm a first-time seller.
Research 4 brands in this category that grew from small to big, mostly Indian founder-led or D2C stories (one legacy brand is fine).
For each, search for: founding year, city and founders; the first product; early numbers (starting money, first ₹1 lakh or ₹1 crore month, revenue by year); the channel that broke out (Instagram, WhatsApp, marketplaces, shops, Shark Tank, creators); pricing moves; packaging; influencer or community plays; one public mistake or setback.
Write every number with its year and the source URL right next to it. If you can't find a number, write "not found". Never estimate.`;

    const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: question }];
    const blocks: unknown[] = [];
    let text = "";
    for (let i = 0; i <= 3; i++) {
      const res = await claude().beta.messages.create({
        model: HEAVY_MODEL,
        max_tokens: 8000,
        system: SYSTEM_PROMPT,
        tools: [{ type: "web_search_20260209", name: "web_search", max_uses: 10, user_location: { type: "approximate", country: "IN", timezone: "Asia/Kolkata" } }],
        messages,
      });
      blocks.push(...res.content);
      if (res.stop_reason === "refusal") throw new Error("The AI declined this research.");
      if (res.stop_reason !== "pause_turn") {
        text = res.content
          .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
          .map((b) => b.text)
          .join("\n")
          .trim();
        break;
      }
      messages.splice(1, messages.length - 1, { role: "assistant", content: res.content });
    }
    const sources = collectSearchUrls(blocks);
    if (!text || sources.length === 0) throw new Error("Web search found nothing usable for this category. Try a broader word.");

    const book = await askStructured({
      model: HEAVY_MODEL,
      schema: PlaybookSchema,
      maxTokens: 16000,
      effort: "medium",
      prompt: `Turn these web findings into a brand playbook for a tiny Indian "${category}" seller with a ₹0–₹5,000 budget.
Rules:
- version 2, mode "live", category "${category}". 3–4 brands.
- Use ONLY facts in the findings. Each brand lists the sources it uses (ids s1, s2… with the exact URL from the SOURCES list). Every stat and turning point lists its sourceIds.
- status: "verified" only if a listed source states it; "approx" if rounded or sources differ slightly; "unverified" if sources conflict. Never put a number in a figure or stat that isn't in the findings.
- turningPoints: 4–6 per brand, oldest first, covering first product, a money milestone, the breakout channel, a pricing/packaging/community move and one mistake (kind "mistake").
- whyItWorked: one sentence. tagline: "from X → to Y".
- copyThis: exactly 3 concrete moves a one-person shop can do THIS week (a post, an offer, a WhatsApp move), each with cost between ₹0 and ₹5,000 and time needed. dontCopy: 1–2 things that only worked because of money or scale.
- snapshot: their positioning, price band, hero price if found (else "unknown"), channels, story and visual style.
- patterns: 4 patterns shared by these brands, each with a one-line detail naming the brands.
- Simple English a first-time seller understands.

SOURCES (cite only these URLs):
${sources.map((s) => `- ${s.title}: ${s.url}`).join("\n")}

FINDINGS:
${text}`,
    });
    return sanitizeLivePlaybook(
      { ...book, category, researchedAt: new Date().toISOString().slice(0, 10) },
      sources.map((s) => s.url),
    );
  }
}
