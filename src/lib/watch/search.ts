import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { User } from "@/lib/db";
import { localISODate } from "@/lib/festivals";
import { askStructured, claude, HEAVY_MODEL, SYSTEM_PROMPT } from "@/lib/ai/structured";
import { businessProfile, slug } from "@/lib/intel/profile";
import type { InsightDraft } from "@/lib/intel/research";

// Live mode only: Claude searches the web for what's happening around the business in the next
// three weeks (local events, fairs, matches, closures, news), then we turn the findings into
// insights with source links. Costs money, so the Watchman calls it at most once a day.

export const SEARCH_EVERY_MS = 20 * 3_600_000;
const WINDOW_DAYS = 21;
const MAX_CONTINUATIONS = 3;

const EventsSchema = z.object({
  events: z.array(
    z.object({
      title: z.string(),
      date: z.string().describe("YYYY-MM-DD when it happens, or empty if unknown"),
      kind: z.enum(["local_event", "sports", "news", "shopping", "weather"]),
      detail: z.string(),
      suggestion: z.string(),
      relevance: z.enum(["high", "medium", "low"]),
      url: z.string().describe("source URL from the search results, or empty"),
    }),
  ),
});

/**
 * scope "city": one search shared by every business in the city (the City Scout calls it once per
 * city per day); "business": a search written for one business.
 */
export async function liveLocalSearch(user: User, now: Date, scope: "city" | "business" = "business"): Promise<InsightDraft[]> {
  const p = businessProfile(user);
  const today = localISODate(now);
  const until = localISODate(new Date(now.getTime() + WINDOW_DAYS * 86_400_000));
  const who =
    scope === "city"
      ? `I help small shops and home businesses (food, spices, sweets, clothes, jewellery, beauty, gifts) in ${p.city}, India.`
      : `I run ${p.businessName}, a small ${p.category} business (${p.product}) in ${p.city}, India.`;
  const question = `${who}
Today is ${today}. Search the web for things happening between ${today} and ${until} that could change what my customers buy or when they shop:
local events, fairs, melas, exhibitions, college fests and big functions in or near ${p.city}; big cricket or sports matches Indians will watch; local holidays, bandhs, market closures or road closures; weather warnings; local news a shop owner should know.
List each finding with its date and the source URL. Only include things you found in search results; say plainly if you found little.`;

  const messages: Anthropic.MessageParam[] = [{ role: "user", content: question }];
  let response: Anthropic.Message | undefined;
  for (let i = 0; i <= MAX_CONTINUATIONS; i++) {
    response = await claude().messages.create({
      model: HEAVY_MODEL,
      max_tokens: 6000,
      system: SYSTEM_PROMPT,
      tools: [
        {
          type: "web_search_20260209",
          name: "web_search",
          max_uses: 6,
          user_location: { type: "approximate", city: p.city, country: "IN", timezone: "Asia/Kolkata" },
        },
      ],
      messages,
    });
    if (response.stop_reason !== "pause_turn") break;
    messages.splice(1, messages.length - 1, { role: "assistant", content: response.content });
  }
  if (!response || response.stop_reason === "refusal") throw new Error("The AI declined the local search.");
  const findings = response.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
  if (!findings) return [];

  const res = await askStructured({
    schema: EventsSchema,
    prompt: `Turn these web search findings for ${scope === "city" ? `small businesses in ${p.city}` : `${p.businessName} (${p.category}, ${p.city})`} into a list of events.
Rules: only use what is in the findings; keep the real dates and source URLs; skip anything before ${today} or after ${until}; skip items with nothing to do with a small ${scope === "city" ? "local" : p.category} seller; the suggestion is one cheap, practical marketing action for ${scope === "city" ? "a small local seller" : "this business"}. Simple English, Hinglish OK.

FINDINGS:
${findings}`,
  });

  const nowMs = now.getTime();
  return res.events
    .filter((e) => !e.date || (e.date >= today && e.date <= until))
    .slice(0, 8)
    .map((e) => ({
      key: `search:${e.kind}:${slug(e.title).slice(0, 40)}:${e.date || today}`,
      source: e.kind,
      title: e.title,
      detail: e.detail,
      suggestion: e.suggestion,
      relevance: e.relevance,
      url: e.url || undefined,
      when: e.date || undefined,
      simulated: false,
      expiresAt: new Date((e.date ? new Date(e.date + "T23:59:59").getTime() : nowMs + 7 * 86_400_000)).toISOString(),
    }));
}
