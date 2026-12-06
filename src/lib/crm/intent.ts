import { z } from "zod";
import type { Intent } from "@/lib/types/crm";

export const INTENTS = [
  "price",
  "delivery",
  "cod",
  "bulk_order",
  "purchase",
  "availability",
  "greeting",
  "thanks",
  "complaint",
  "other",
] as const satisfies readonly Intent[];

export type Classification = { intent: Intent; hot: boolean; quantity?: number };

/** Buying signals: these contacts become hot leads. */
export function isHotIntent(intent: Intent) {
  return intent === "bulk_order" || intent === "purchase";
}

const RULES: [Intent, RegExp][] = [
  ["complaint", /\b(leak|toot|broken|kharab|galat|wrong|refund|complain|late ho|nahi aaya|damage)/i],
  ["cod", /\b(cod|cash on delivery|cash pe|cash me)\b/i],
  ["bulk_order", /\b(bulk|office|wholesale|corporate|shaadi|wedding)\b|\b([2-9]|\d{2,})\s*(box|boxes|packet|pack|jar|bottle|kg|piece|pcs|gift)/i],
  ["purchase", /\b(order|book|buy|kharid|le lunga|le lungi|lena hai|chahiye|bhej do|send me)\b/i],
  ["delivery", /\b(deliver|delivery|shipping|ship|courier|bhejte|pahunch|kitne din)\b/i],
  ["price", /\b(price|rate|kitne ka|kitna|cost|kya daam|charges?)\b|₹/i],
  ["availability", /\b(stock|available|milega|hai kya|mil jayega)\b/i],
  ["thanks", /\b(thank|thanks|shukriya|dhanyavaad|tasty|amazing|loved)\b/i],
  ["greeting", /^\s*(hi+|hello|hey|namaste|sat sri akal|ssa)(\s+ji)?[\s!🙏.]*$/iu],
];

/** Free rule-based classifier used in mock mode and as the live fallback. */
export function classifyMock(text: string): Classification {
  const intent = RULES.find(([, re]) => re.test(text))?.[0] ?? "other";
  const qty = text.match(/\b(\d{1,4})\s*(box|boxes|packet|pack|jar|bottle|kg|piece|pcs|gift)/i);
  return { intent, hot: isHotIntent(intent), quantity: qty ? Number(qty[1]) : undefined };
}

const ClassificationSchema = z.object({
  intent: z.enum(INTENTS),
  quantity: z.number().int().nullable(),
});

/** Live mode: Claude reads Hinglish more reliably. Falls back to rules on any error. */
export async function classifyIntent(text: string, mode: "mock" | "live"): Promise<Classification> {
  if (mode !== "live") return classifyMock(text);
  try {
    const { askStructured } = await import("@/lib/ai/structured");
    const out = await askStructured({
      schema: ClassificationSchema,
      prompt: `Classify this customer message to an Indian small business (it may be Hinglish).
Intents: price (asks cost), delivery (asks shipping/area/time), cod (cash on delivery), bulk_order (several units, office/wedding/corporate),
purchase (wants to buy/order one), availability (in stock?), greeting, thanks, complaint (problem with an order), other.
quantity = number of units asked for, or null.

Message: """${text}"""`,
      maxTokens: 300,
    });
    return { intent: out.intent, hot: isHotIntent(out.intent), quantity: out.quantity ?? undefined };
  } catch {
    return classifyMock(text);
  }
}
