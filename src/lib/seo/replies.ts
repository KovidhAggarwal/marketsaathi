import { z } from "zod";
import type { User } from "@/lib/db";
import { askStructured, LIGHT_MODEL } from "@/lib/ai/structured";
import type { GbpReview } from "@/lib/types/intel";
import { businessName } from "./profile";
import { pick } from "./random";
import { isLowRating } from "./reviews";

// Review replies: warm, specific, never argue. Low ratings get an apology,
// an invitation to WhatsApp the owner, and a flag so the owner follows up personally.

const has = (text: string, ...words: string[]) => words.some((w) => text.toLowerCase().includes(w));

function firstName(author: string) {
  return author.trim().split(/\s+/)[0] ?? "ji";
}

function signOff(user: User) {
  const owner = firstName(user.onboarding.ownerName);
  return `– ${owner}, ${businessName(user)}`;
}

/** What the customer liked, in a few words, for a specific thank-you. */
function likedThing(text: string, hinglish: boolean): string {
  if (has(text, "gift", "hamper", "diwali", "rishtedaar")) return hinglish ? "gift box sabko pasand aaya" : "the gift box made your gifting special";
  if (has(text, "achaar", "pickle")) return hinglish ? "achaar aapko pasand aaya" : "you enjoyed the achaar";
  if (has(text, "chai")) return hinglish ? "chai masala pasand aaya" : "you loved the chai mix";
  if (has(text, "chole", "rajma")) return hinglish ? "masala se khana aur swaad wala bana" : "the masala made your rajma and chole special";
  if (has(text, "masala", "spice")) return hinglish ? "masala aapko ghar jaisa laga" : "the masala tasted like home to you";
  if (has(text, "packing")) return hinglish ? "packing aapko acchi lagi" : "you liked the packing";
  return hinglish ? "aapko hamara kaam pasand aaya" : "you enjoyed our products";
}

export function mockReply(review: GbpReview, user: User): string {
  const name = firstName(review.author);
  const hinglish = review.language === "hinglish";
  const sign = signOff(user);
  const t = review.text;

  if (isLowRating(review)) {
    const issue = has(t, "late", "din")
      ? hinglish ? "delivery late hui" : "your order was delayed"
      : has(t, "dhakkan", "leak", "tel", "packing")
        ? hinglish ? "jar ki packing theek nahi thi" : "the packing wasn't right"
        : has(t, "wrong", "size", "galat")
          ? hinglish ? "galat pack size pahuncha" : "you received the wrong pack size"
          : hinglish ? "aapka experience accha nahi raha" : "your experience wasn't what it should be";
    return hinglish
      ? `${name} ji, maafi chahte hain ki ${issue}. Yeh hamari galti hai aur hum ise theek karna chahte hain. Please apna order number WhatsApp kar dijiye, hum turant replacement ya refund karenge. ${sign}`
      : `Dear ${name}, we're truly sorry that ${issue}. That's not the experience we want for you. Please WhatsApp us your order number and we'll make it right straight away with a replacement or refund. ${sign}`;
  }

  const liked = likedThing(t, hinglish);
  const extra = has(t, "pricey", "price", "rate", "zyada")
    ? hinglish
      ? " Hum chhote batch mein, bina colour ke banate hain, isliye quality ka khayal rakhte hain."
      : " We make everything in small batches with no artificial colour, so we're glad the quality shows."
    : has(t, "bada jar", "smaller", "trial", "bigger")
      ? hinglish
        ? " Aapka suggestion note kar liya hai, jaldi naye size laayenge!"
        : " Great suggestion, we've noted it and will try new pack sizes soon!"
      : "";
  const thanks = hinglish
    ? pick(["Bahut bahut shukriya", "Dil se dhanyavaad", "Thank you ji"], review.id)
    : pick(["Thank you so much", "Thanks a lot", "We're so happy to hear this"], review.id);
  return hinglish
    ? `${thanks} ${name} ji! Khushi hui ki ${liked}.${extra} Agli baar bhi zaroor order kariye. ${sign}`
    : `${thanks}, ${name}! So glad ${liked}.${extra} See you again soon. ${sign}`;
}

/** Hard rules on top of whatever the AI wrote. */
export function enforceReplyRules(review: GbpReview, reply: string, user: User): string {
  let r = reply.trim().slice(0, 900);
  if (isLowRating(review) && !/whatsapp/i.test(r)) {
    r += review.language === "hinglish"
      ? " Please humein WhatsApp kariye, hum ise theek karenge."
      : " Please WhatsApp us so we can make this right.";
  }
  if (!r) r = mockReply(review, user);
  return r;
}

const RepliesSchema = z.object({
  replies: z.array(z.object({ id: z.string(), reply: z.string() })),
});

/** Live path: one Claude call for all new reviews. */
export async function liveReplies(reviews: GbpReview[], user: User): Promise<Record<string, string>> {
  const out = await askStructured({
    schema: RepliesSchema,
    model: LIGHT_MODEL,
    maxTokens: 3000,
    prompt: `Write public replies to these Google reviews for "${businessName(user)}" (${user.onboarding.product}, ${user.onboarding.city}). Owner: ${user.onboarding.ownerName}.
Rules: warm, short (max 60 words), mention something specific from the review, reply in the same language style as the reviewer (Hinglish if they wrote Hinglish), never argue or blame the customer, never offer discounts that weren't mentioned.
For reviews of 3 stars or lower: apologise sincerely, name the problem, and ask them to WhatsApp us with their order number so we can make it right.
Sign off as "– ${firstName(user.onboarding.ownerName)}, ${businessName(user)}".

Reviews (JSON):
${JSON.stringify(reviews.map((r) => ({ id: r.id, author: r.author, rating: r.rating, text: r.text })))}`,
  });
  return Object.fromEntries(out.replies.map((r) => [r.id, r.reply]));
}
