import { z } from "zod";
import type { User } from "@/lib/db";
import type { Campaign } from "@/lib/types/core";
import type { Faq, Intent } from "@/lib/types/crm";

// Replies are built ONLY from facts we actually have: the onboarding answers, the active
// campaign and answers the owner taught us (FAQs). Anything else => "we'll confirm" + flag.

export type BusinessFacts = {
  businessName: string;
  ownerName: string;
  city: string;
  product: string;
  priceRange?: string;
  campaign?: { name: string; offer?: string; endDate?: string };
  faqs: Faq[];
};

export type DraftReply = {
  text: string;
  /** The agent couldn't answer from known facts: the owner has to step in. */
  needsOwner: boolean;
  reason?: string;
};

export function businessFacts(user: User, campaign: Campaign | undefined, faqs: Faq[]): BusinessFacts {
  const o = user.onboarding;
  return {
    businessName: user.chosenName || o.businessName || "our shop",
    ownerName: o.ownerName,
    city: o.city,
    product: o.product,
    priceRange: o.priceRange || undefined,
    campaign: campaign ? { name: campaign.name, offer: campaign.offer, endDate: campaign.endDate } : undefined,
    faqs,
  };
}

const firstName = (name: string) => name.split(/\s+/)[0] || name;

function faqFor(f: BusinessFacts, intent: Intent) {
  return f.faqs.find((q) => q.intent === intent)?.answer;
}

function offerLine(f: BusinessFacts): string {
  if (!f.campaign) return "";
  return f.campaign.offer ? `${f.campaign.name} (${f.campaign.offer})` : f.campaign.name;
}

const CONFIRM = "Iske baare mein hum confirm karke aapko jaldi batate hain 🙏";

/** Free, rule-based reply used in mock mode and whenever the live answer fails the safety check. */
export function composeReplyMock(intent: Intent, customerName: string, f: BusinessFacts): DraftReply {
  const hi = `${firstName(customerName)} ji`;
  const offer = offerLine(f);
  const known = faqFor(f, intent);
  const askOwner = (reason: string, lead: string, tail = CONFIRM): DraftReply => ({
    text: `${lead} ${tail}`.trim(),
    needsOwner: true,
    reason,
  });

  switch (intent) {
    case "price": {
      if (known) return { text: `${hi}, ${known}`, needsOwner: false };
      const parts = [offer && `Abhi ${offer} chal raha hai.`, f.priceRange && `Hamare products ${f.priceRange} ke beech hain.`]
        .filter(Boolean)
        .join(" ");
      if (!parts) return askOwner("Customer asked the price and no price is saved yet.", `Namaste ${hi}!`);
      return { text: `Namaste ${hi}! ${parts} Order karna ho toh naam aur address bhej dijiye.`, needsOwner: false };
    }
    case "delivery":
      if (known) return { text: `${hi}, ${known}`, needsOwner: false };
      return askOwner("Customer asked about delivery. Tell me your delivery areas/time once and I'll reuse it.", `Namaste ${hi}! Hum ${f.city} se hain.`);
    case "cod":
      if (known) return { text: `${hi}, ${known}`, needsOwner: false };
      return askOwner("Customer asked about cash on delivery. Tell me once and I'll reuse it.", `Namaste ${hi}!`);
    case "bulk_order":
      if (known) return { text: `Wah ${hi}, bahut badhiya! ${known}`, needsOwner: false };
      return askOwner(
        "Bulk order enquiry (hot lead). Please confirm the bulk price/discount.",
        `Wah ${hi}, bahut badhiya! 🙌 Aapka bulk order note kar liya hai.${offer ? ` Abhi ${offer} chal raha hai.` : ""}`,
        "Bulk rate hum confirm karke jaldi batate hain 🙏",
      );
    case "purchase":
      return {
        text: `Shukriya ${hi}! 🙌${offer ? ` ${offer}.` : ""} Order ke liye apna naam, pura address aur pin code bhej dijiye.`,
        needsOwner: false,
      };
    case "availability":
      if (known) return { text: `${hi}, ${known}`, needsOwner: false };
      if (offer) return { text: `Haan ${hi}, ${offer} abhi chal raha hai! Kitne chahiye?`, needsOwner: false };
      return askOwner("Customer asked if something is in stock.", `Namaste ${hi}!`, "Stock check karke hum jaldi batate hain 🙏");
    case "greeting":
      return {
        text: `Namaste ${hi}! ${f.businessName} mein aapka swagat hai 🙏${offer ? ` Abhi ${offer} chal raha hai.` : ""} Bataiye, kya chahiye?`,
        needsOwner: false,
      };
    case "thanks":
      return { text: `Bahut shukriya ${hi}! 🙏 Aapka pyaar hi hamari taakat hai.`, needsOwner: false };
    case "complaint":
      return askOwner(
        "Customer has a problem with an order. Please reply personally.",
        `Sorry ${hi}, aapko pareshani hui.`,
        "Hum aapse personally baat karke isse theek karenge 🙏",
      );
    default:
      return askOwner("I wasn't sure how to answer this.", `Namaste ${hi}! Message ke liye shukriya.`);
  }
}

/** Every ₹ amount mentioned in the facts. A reply may only quote these. */
export function knownPrices(f: BusinessFacts): Set<string> {
  const text = [f.priceRange, f.campaign?.name, f.campaign?.offer, ...f.faqs.map((q) => q.answer)].join(" ");
  return new Set(extractPrices(text));
}

export function extractPrices(text: string): string[] {
  return [...text.matchAll(/(?:₹|rs\.?\s*|inr\s*)\s*([\d,]+)/gi)].map((m) => m[1].replaceAll(",", ""));
}

/** True when the reply quotes only prices that exist in the facts. */
export function replyIsGrounded(reply: string, f: BusinessFacts): boolean {
  const ok = knownPrices(f);
  return extractPrices(reply).every((p) => ok.has(p));
}

const ReplySchema = z.object({
  reply: z.string(),
  needsOwner: z.boolean(),
  reason: z.string(),
});

/** Live mode: Claude writes the reply from the facts; falls back to the rule reply if it invents a price or fails. */
export async function composeReply(
  intent: Intent,
  customerName: string,
  customerText: string,
  f: BusinessFacts,
  mode: "mock" | "live",
): Promise<DraftReply> {
  const fallback = composeReplyMock(intent, customerName, f);
  if (mode !== "live") return fallback;
  try {
    const { askStructured } = await import("@/lib/ai/structured");
    const out = await askStructured({
      schema: ReplySchema,
      prompt: `Write a short, warm WhatsApp/Instagram reply (Hinglish, max 2 sentences) for ${f.businessName}.
Customer ${customerName} wrote: """${customerText}""" (intent: ${intent}).

FACTS (the ONLY things you may state):
${JSON.stringify(f, null, 2)}

Rules: never invent prices, discounts, delivery areas, delivery times, COD or return policies that are not in FACTS.
If the answer is not in FACTS, say "${CONFIRM}" and set needsOwner=true with a one-line reason for the owner.
Complaints always need the owner. Refer to the business as "hum".`,
      maxTokens: 600,
    });
    const reply = { text: out.reply.trim(), needsOwner: out.needsOwner || fallback.needsOwner, reason: out.reason || fallback.reason };
    if (!reply.text || !replyIsGrounded(reply.text, f)) return fallback;
    return reply;
  } catch {
    return fallback;
  }
}
