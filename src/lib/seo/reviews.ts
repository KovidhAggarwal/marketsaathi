import type { GbpReview, GoogleProfile } from "@/lib/types/intel";
import { hash, unit } from "./random";
import { DAY, istDate, istMidnight, addDays } from "./time";

// SIMULATED incoming Google reviews: mostly happy 4–5 stars in English or Hinglish,
// with an occasional 2–3 star complaint so the owner sees how those are handled.

type ReviewSeed = Pick<GbpReview, "author" | "rating" | "text" | "language">;

export const REVIEW_POOL: ReviewSeed[] = [
  { author: "Harpreet Gill", rating: 5, language: "hinglish", text: "Garam masala bilkul ghar jaisa hai! Mummy ne bhi taareef ki. Packing bhi bahut acchi thi." },
  { author: "Rohit Malhotra", rating: 5, language: "en", text: "Ordered the achaar for my parents in Delhi. Arrived in 2 days, tastes exactly like my nani's. Will order again." },
  { author: "Neha Arora", rating: 4, language: "en", text: "Lovely fresh spices, you can smell the difference. Slightly pricey but worth it." },
  { author: "Gurpreet Sandhu", rating: 5, language: "hinglish", text: "Diwali gift box sab rishtedaaron ko diya, sabne poocha kahan se liya. Thank you ji!" },
  { author: "Ankit Sharma", rating: 5, language: "en", text: "Best chole masala in Ludhiana. Quick reply on WhatsApp and home delivery the same evening." },
  { author: "Simarjeet Kaur", rating: 4, language: "hinglish", text: "Mirchi achaar ekdum mast hai. Bas thoda aur bada jar hona chahiye." },
  { author: "Pooja Bansal", rating: 5, language: "en", text: "Gifted the hamper to my office team. Beautiful packing and everyone loved the masala chai mix." },
  { author: "Manpreet Singh", rating: 2, language: "hinglish", text: "Order 3 din late aaya aur ek jar ka dhakkan dheela tha, thoda tel nikal gaya. Taste theek tha." },
  { author: "Kavya Iyer", rating: 5, language: "en", text: "Authentic Punjabi flavours, no artificial colour. My kids now eat rajma happily!" },
  { author: "Deepak Verma", rating: 4, language: "hinglish", text: "Achha product hai, rate thoda zyada laga par quality top hai." },
  { author: "Jasleen Bedi", rating: 3, language: "en", text: "Masala was good but I got the wrong pack size and had to message twice to sort it out." },
  { author: "Arjun Mehta", rating: 5, language: "en", text: "Small business with a big heart. Aunty personally called to check if I liked it. 10/10." },
  { author: "Ritu Khanna", rating: 5, language: "hinglish", text: "Pehli baar online masala liya aur bilkul dhokha nahi hua. Fresh aur khushbudaar." },
  { author: "Sahil Chopra", rating: 4, language: "en", text: "Good taste and honest quantity. Would love a smaller trial pack." },
];

function toReview(seed: ReviewSeed, at: Date, id: string): GbpReview {
  return { id, at: at.toISOString(), ...seed };
}

/** Three older reviews already on the profile when it is first connected (no replies yet). */
export function seedReviews(userId: string, now: Date): GbpReview[] {
  const picks = [REVIEW_POOL[1], REVIEW_POOL[2], REVIEW_POOL[0]];
  return picks.map((r, i) =>
    toReview(r, new Date(now.getTime() - (21 - i * 8) * DAY), `rv-seed-${hash(userId + i).toString(36)}`),
  ).reverse();
}

export function recalcRating(p: GoogleProfile) {
  p.reviewCount = p.reviews.length;
  p.rating = p.reviews.length
    ? Math.round((p.reviews.reduce((n, r) => n + r.rating, 0) / p.reviews.length) * 10) / 10
    : 0;
}

/**
 * Adds the reviews that "arrived" since the last check: about one every two days,
 * deterministic per user and day. Returns the new reviews (newest first).
 */
export function simulateNewReviews(p: GoogleProfile, userId: string, now: Date): GbpReview[] {
  const lastCheck = p.lastReviewCheckAt ? new Date(p.lastReviewCheckAt) : new Date(now.getTime() - DAY);
  const today = istDate(now);
  let day = addDays(istDate(lastCheck), 1);
  const added: GbpReview[] = [];
  let guard = 0;
  while (day <= today && guard++ < 21) {
    if (unit(`${userId}:review:${day}`) < 0.55) {
      const used = new Set(p.reviews.map((r) => r.text));
      const fresh = REVIEW_POOL.filter((r) => !used.has(r.text));
      const pool = fresh.length ? fresh : REVIEW_POOL;
      const seed = pool[hash(`${userId}:${day}`) % pool.length];
      const hour = 9 + (hash(`${day}:h`) % 11);
      const at = new Date(Math.min(istMidnight(day).getTime() + hour * 3_600_000, now.getTime()));
      const review = toReview(seed, at, `rv-${hash(`${userId}:${day}:${seed.author}`).toString(36)}`);
      if (!p.reviews.some((r) => r.id === review.id)) {
        p.reviews.unshift(review);
        added.unshift(review);
      }
    }
    day = addDays(day, 1);
  }
  p.lastReviewCheckAt = now.toISOString();
  recalcRating(p);
  return added;
}

export function isLowRating(r: Pick<GbpReview, "rating">) {
  return r.rating <= 3;
}
