import { z } from "zod";
import { askStructured } from "@/lib/ai/structured";
import type { CampaignFacts } from "./brand";

export type Caption = { caption: string; hashtags: string[] };

export const CaptionSchema = z.object({
  caption: z.string().describe("Instagram caption, 2-5 short lines, may use 1-3 emojis"),
  hashtags: z.array(z.string()).describe("6-10 hashtags starting with #"),
});

function tag(s: string) {
  return "#" + s.replace(/[^A-Za-z0-9]/g, "");
}

function baseHashtags(brand: string, f: CampaignFacts) {
  const tags = [
    tag(brand),
    f.occasion ? tag(`${f.occasion}Gifts`) : "#FestiveGifts",
    f.occasion ? tag(`Happy${f.occasion}`) : "#MadeWithLove",
    "#HomemadeMasala",
    tag(`${f.city}Foodies`),
    "#VocalForLocal",
    "#ShopSmall",
    "#DesiKitchen",
  ];
  return [...new Set(tags)];
}

/**
 * Deterministic Hinglish caption from campaign facts only (no invented claims).
 * `variant` picks one of a few templates so a batch of posts doesn't repeat itself.
 */
export function mockCaption(opts: {
  kind: "photo" | "reel";
  brand: string;
  facts: CampaignFacts;
  shotHint?: string;
  variant?: number;
}): Caption {
  const { brand, facts: f } = opts;
  const offer = f.offer ?? f.title;
  const fest = f.occasion ?? "festive season";
  const cta = "📲 Order on WhatsApp: DM us or tap the link in bio.";
  const reelLines = [
    `Ghar ki banayi masala, pyaar se pack kiya 🪔`,
    `${fest} ke liye perfect gift: ${offer}.`,
    `Har dabba haathon se bhara, ${f.city} se aapke ghar tak.`,
    cta,
  ];
  const photoTemplates = [
    [`Is ${fest}, gift karo ghar ka swaad ✨`, `${offer}: limited boxes only.`, cta],
    [`Asli ghar wali khushboo, bina kisi shortcut ke 🌶️`, `${offer} ab available hai.`, cta],
    [`Pack kar rahe hain aapke ${fest} orders, apne haathon se 🙏`, `${offer}. Jaldi book karein!`, cta],
    [`Diyon ki roshni aur masale ki khushboo 🪔`, `${offer}: rishtedaaron ke liye best gift.`, cta],
  ];
  const lines =
    opts.kind === "reel" ? reelLines : photoTemplates[(opts.variant ?? 0) % photoTemplates.length];
  return { caption: lines.join("\n"), hashtags: baseHashtags(brand, f) };
}

/** Live caption via Claude, falling back to the mock template if the call fails. */
export async function writeCaption(opts: {
  mode: "mock" | "live";
  kind: "photo" | "reel";
  brand: string;
  facts: CampaignFacts;
  shotHint?: string;
  variant?: number;
  language?: string;
}): Promise<Caption & { source: "mock" | "live" }> {
  if (opts.mode === "live") {
    try {
      const f = opts.facts;
      const out = await askStructured({
        schema: CaptionSchema,
        prompt: [
          `Write an Instagram ${opts.kind === "reel" ? "Reel" : "photo post"} caption for "${opts.brand}", a small business in ${f.city}.`,
          `Product: ${f.product}.`,
          `Campaign: ${f.title}${f.occasion ? ` for ${f.occasion}` : ""}.${f.offer ? ` Offer: ${f.offer}.` : ""}`,
          opts.shotHint ? `The ${opts.kind === "reel" ? "video" : "photo"} shows: ${opts.shotHint}.` : "",
          `Language: ${opts.language ?? "Hinglish (Hindi in Roman script mixed with English)"}.`,
          `End with a call to order on WhatsApp. Use only the facts given: no invented prices, reviews, awards or claims.`,
        ]
          .filter(Boolean)
          .join("\n"),
      });
      const hashtags = out.hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)).slice(0, 12);
      return { caption: out.caption.trim(), hashtags, source: "live" };
    } catch (err) {
      console.error("Live caption failed, using template:", err);
    }
  }
  return { ...mockCaption(opts), source: "mock" };
}
