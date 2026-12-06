import {
  PlaybookSchema,
  type BrandSnapshot,
  type FactStatus,
  type Playbook,
  type PlaybookChannel,
} from "./schemas";
import { PLAYBOOK_LIBRARY, type LibraryEntry } from "./playbook-library";

// Brand Playbooks: matching an owner's category to the curated library, checking stored
// playbooks, cleaning live research, and comparing the owner with the brands. All pure, all free.

export { PLAYBOOK_LIBRARY };

/** On a tie (e.g. "honey soap" hits food + beauty) the more specific shelf wins. */
const MATCH_PRIORITY = ["bakery", "beauty", "fashion", "food"];

/** Best curated shelf for free text like "Homemade masala" or "handloom sarees", or null. */
export function matchLibrary(...texts: (string | undefined | null)[]): LibraryEntry | null {
  for (const raw of texts) {
    const text = (raw ?? "").toLowerCase();
    if (!text.trim()) continue;
    const exact = PLAYBOOK_LIBRARY.find((e) => e.key === text.trim() || e.label.toLowerCase() === text.trim());
    if (exact) return exact;
    let best: { entry: LibraryEntry; score: number; rank: number } | null = null;
    for (const entry of PLAYBOOK_LIBRARY) {
      const score = entry.keywords.filter((k) => text.includes(k)).length;
      if (!score) continue;
      const rank = MATCH_PRIORITY.indexOf(entry.key);
      if (!best || score > best.score || (score === best.score && rank < best.rank)) best = { entry, score, rank };
    }
    if (best) return best.entry;
  }
  return null;
}

export function libraryEntry(key: string): LibraryEntry | null {
  return PLAYBOOK_LIBRARY.find((e) => e.key === key) ?? null;
}

/** True only for the current (v2) playbook shape. Older stored playbooks are ignored and re-made. */
export function isCurrentPlaybook(x: unknown): x is Playbook {
  return PlaybookSchema.safeParse(x).success;
}

/** What to show for a category: a stored v2 playbook, else the curated shelf, else nothing. */
export function resolvePlaybook(category: string, stored: unknown): Playbook | null {
  if (isCurrentPlaybook(stored)) return stored;
  return matchLibrary(category)?.book ?? null;
}

/** Mock fallback when no shelf matches: no brands, so the action never charges or saves it. */
export function emptyPlaybook(category: string): Playbook {
  return {
    version: 2,
    category,
    headline: "",
    brands: [],
    patterns: [],
    mode: "curated",
    researchedAt: new Date().toISOString().slice(0, 10),
  };
}

// ---------- live research hygiene ----------

export function normaliseUrl(url: string): string {
  try {
    const u = new URL(url.trim());
    u.hash = "";
    const s = `${u.protocol}//${u.host.toLowerCase().replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "")}${u.search}`;
    return s;
  } catch {
    return url.trim().toLowerCase();
  }
}

/**
 * Live answers may only cite URLs that actually came back from web search. Anything else is
 * dropped, and a "verified" fact left with no real source is downgraded to "unverified".
 */
export function sanitizeLivePlaybook(book: Playbook, foundUrls: Iterable<string>): Playbook {
  const found = new Set([...foundUrls].map(normaliseUrl));
  const fix = (status: FactStatus, ids: string[], valid: Set<string>) => {
    const sourceIds = ids.filter((id) => valid.has(id));
    return { sourceIds, status: status === "verified" && sourceIds.length === 0 ? ("unverified" as const) : status };
  };
  return {
    ...book,
    version: 2,
    mode: "live",
    brands: book.brands.map((b) => {
      const sources = b.sources.filter((s) => /^https?:\/\//i.test(s.url) && found.has(normaliseUrl(s.url)));
      const valid = new Set(sources.map((s) => s.id));
      return {
        ...b,
        sources,
        stats: b.stats.map((s) => ({ ...s, ...fix(s.status, s.sourceIds, valid) })),
        turningPoints: b.turningPoints.map((t) => ({ ...t, ...fix(t.status, t.sourceIds, valid) })),
        copyThis: b.copyThis.slice(0, 3),
      };
    }),
  };
}

// ---------- owner vs brands ----------

export const CHANNEL_LABEL: Record<PlaybookChannel, string> = {
  instagram: "Instagram",
  whatsapp: "WhatsApp",
  word_of_mouth: "Word of mouth",
  own_website: "Own website",
  marketplaces: "Amazon / Flipkart / Meesho",
  own_stores: "Own shops",
  retail_shelves: "Other shops' shelves",
  influencers: "Creators / influencers",
  tv_print: "TV / newspaper",
  quick_commerce: "Blinkit / Zepto / Instamart",
};

/** The cheapest way for a tiny shop to start on each channel. */
const CHANNEL_FIRST_STEP: Record<PlaybookChannel, { step: string; href?: string }> = {
  instagram: { step: "Switch to an Instagram Business account and post 3 Reels this week.", href: "/guides#instagram" },
  whatsapp: { step: "Set up WhatsApp Business with a catalogue of your top 5 products.", href: "/guides#whatsapp" },
  word_of_mouth: { step: "Give your last 10 buyers a ‘bring a friend, both get ₹50 off’ card." },
  own_website: { step: "Start with a free link page (Instagram shop or WhatsApp catalogue link) before paying for a website." },
  marketplaces: { step: "List your single best-seller on one marketplace (Meesho or Amazon) to test demand." },
  own_stores: { step: "Book one Sunday stall at a local flea market or society mela before thinking about rent." },
  retail_shelves: { step: "Put 10 packs in 2 nearby shops on sale-or-return and check back every week." },
  influencers: { step: "Send free product to 5 local creators with 1k–10k followers, no script.", href: "/content" },
  tv_print: { step: "Skip this: your budget works harder on Reels and WhatsApp." },
  quick_commerce: { step: "Not yet: quick-commerce needs scale. Do same-day local delivery on WhatsApp instead." },
};

export type OwnerSnapshot = {
  name: string;
  positioning: string | null;
  priceBand: BrandSnapshot["priceBand"] | null;
  pricePoint: string | null;
  channels: PlaybookChannel[];
  story: string | null;
  visualStyle: string | null;
};

export type ComparisonRow = {
  key: "positioning" | "price" | "channels" | "story" | "visual";
  label: string;
  you: string;
  brands: { name: string; value: string }[];
  gap: string;
  firstStep: string;
  href?: string;
  /** true = you already match what the winners do here. */
  ok: boolean;
};

const BAND_LABEL = { budget: "Budget", mid: "Mid-range", premium: "Premium" } as const;

function majority<T extends string>(xs: T[]): T | null {
  const counts = new Map<T, number>();
  for (const x of xs) counts.set(x, (counts.get(x) ?? 0) + 1);
  let best: T | null = null;
  let n = 0;
  for (const [k, v] of counts) if (v > n) [best, n] = [k, v];
  return best;
}

export function channelUsage(book: Playbook): { channel: PlaybookChannel; usedBy: string[] }[] {
  const map = new Map<PlaybookChannel, string[]>();
  for (const b of book.brands) for (const c of b.snapshot.channels) map.set(c, [...(map.get(c) ?? []), b.name]);
  return [...map.entries()]
    .map(([channel, usedBy]) => ({ channel, usedBy }))
    .sort((a, b) => b.usedBy.length - a.usedBy.length);
}

/** Channels that need scale or big money: shown on the map, never flagged as a tiny shop's gap. */
export const LATER_CHANNELS: PlaybookChannel[] = ["tv_print", "quick_commerce"];

/** A channel most winners use (2+ brands), that a tiny shop could start now, and the owner lacks. */
export function isChannelGap(channel: PlaybookChannel, usedBy: number, ownerChannels: PlaybookChannel[]) {
  return usedBy >= 2 && !ownerChannels.includes(channel) && !LATER_CHANNELS.includes(channel);
}

/** Channels a tiny shop can actually start this week, in order of preference. */
const CHEAP_CHANNELS: PlaybookChannel[] = ["instagram", "whatsapp", "influencers", "word_of_mouth", "marketplaces", "retail_shelves", "own_stores", "own_website"];

export function compareWithOwner(book: Playbook, owner: OwnerSnapshot): ComparisonRow[] {
  const brands = book.brands;
  const pick = (f: (s: BrandSnapshot) => string) => brands.map((b) => ({ name: b.name, value: f(b.snapshot) }));
  const rows: ComparisonRow[] = [];

  // Positioning
  rows.push(
    owner.positioning
      ? {
          key: "positioning",
          label: "Promise",
          you: owner.positioning,
          brands: pick((s) => s.positioning),
          gap: "You have a promise. The winners repeat theirs everywhere: bio, packs, every caption.",
          firstStep: "Put your one-line promise in your Instagram bio and on your pack sticker this week.",
          ok: true,
        }
      : {
          key: "positioning",
          label: "Promise",
          you: "Not written yet",
          brands: pick((s) => s.positioning),
          gap: "Each winner can be described in one line. Customers can't yet say what makes you different.",
          firstStep: "Finish this line: ‘___ for ___ who want ___.’ Your brand profile can draft it for you.",
          href: "/dashboard",
          ok: false,
        },
  );

  // Price
  const bands = brands.map((b) => b.snapshot.priceBand);
  const common = majority(bands);
  const youBand = owner.priceBand;
  let priceGap: string;
  let priceStep: string;
  if (!youBand) {
    priceGap = "Your price position isn't set, so your posts can't signal value clearly.";
    priceStep = "Write your price for one hero product and compare it with 3 local sellers.";
  } else if (common && youBand === common) {
    priceGap = `You're ${BAND_LABEL[youBand].toLowerCase()}, like most of these brands. Compete on story and trust, not discounts.`;
    priceStep = "Add one gift-ready version of your hero product priced ₹100–₹200 higher.";
  } else if (youBand === "budget") {
    priceGap = "You're cheaper than most winners here. They grew by charging for trust and gifting, not by being cheapest.";
    priceStep = "Make a premium gift box of your best item and post why it's worth more.";
  } else if (youBand === "premium") {
    priceGap = "You're priced above most of these brands. Premium needs proof: process, ingredients, packaging.";
    priceStep = "Post a ‘why it costs more’ carousel: ingredients, hours, what you don't add.";
  } else {
    priceGap = "You sit in the middle. Make the value obvious with a hero product and a gift option.";
    priceStep = "Pick one hero product and show its price on screen in your next Reel.";
  }
  rows.push({
    key: "price",
    label: "Price",
    you: youBand ? `${BAND_LABEL[youBand]}${owner.pricePoint ? ` (${owner.pricePoint})` : ""}` : owner.pricePoint || "Not set",
    brands: pick((s) => `${BAND_LABEL[s.priceBand]}${s.pricePoint && s.pricePoint !== "unknown" ? ` · ${s.pricePoint}` : ""}`),
    gap: priceGap,
    firstStep: priceStep,
    ok: !!youBand && youBand === common,
  });

  // Channels
  const usage = channelUsage(book);
  const missing = usage.filter((u) => isChannelGap(u.channel, u.usedBy.length, owner.channels));
  const missingCheap = CHEAP_CHANNELS.filter((c) => missing.some((m) => m.channel === c));
  // Instagram + WhatsApp are the free foundation; set those up before chasing what big brands do.
  const foundation = (["instagram", "whatsapp"] as const).find((c) => !owner.channels.includes(c));
  const next = foundation ?? missingCheap[0] ?? CHEAP_CHANNELS.find((c) => !owner.channels.includes(c));
  rows.push({
    key: "channels",
    label: "Where they sell",
    you: owner.channels.length ? owner.channels.map((c) => CHANNEL_LABEL[c]).join(", ") : "No channels set up yet",
    brands: pick((s) => s.channels.map((c) => CHANNEL_LABEL[c]).join(", ")),
    gap: missing.length
      ? `${missing.length} channel${missing.length > 1 ? "s" : ""} most winners use that you don't: ${missing
          .slice(0, 3)
          .map((m) => CHANNEL_LABEL[m.channel])
          .join(", ")}.`
      : "You're on the channels most of these brands use. Now post consistently.",
    firstStep: next ? CHANNEL_FIRST_STEP[next].step : "Post 3 times a week on every channel you have.",
    href: next ? CHANNEL_FIRST_STEP[next].href : undefined,
    ok: missing.length === 0 && !foundation,
  });

  // Story
  rows.push({
    key: "story",
    label: "Story",
    you: owner.story || "Not told yet",
    brands: pick((s) => s.story),
    gap: owner.story
      ? "You have a story. The winners tell it in the first 3 seconds of their content."
      : "Every brand here has a ‘why we started’ story. Yours isn't out there yet.",
    firstStep: owner.story
      ? "Turn your story into a 30-second Reel and pin it to the top of your profile."
      : "Record a 30-second Reel: why you started, who taught you, what you refuse to compromise on.",
    ok: !!owner.story,
  });

  // Visual
  rows.push({
    key: "visual",
    label: "Look & feel",
    you: owner.visualStyle || "No brand kit yet",
    brands: pick((s) => s.visualStyle),
    gap: owner.visualStyle
      ? "You have a look. Use exactly the same colours and font on every post and pack."
      : "Winners are recognisable from one photo. Without fixed colours and fonts, your posts look like anyone's.",
    firstStep: owner.visualStyle
      ? "Make 3 Canva templates in your brand colours and use only those for a month."
      : "Make your free brand kit: 5 colours + 2 fonts, then use them everywhere.",
    href: owner.visualStyle ? undefined : "/brand-kit",
    ok: !!owner.visualStyle,
  });

  return rows;
}

/** Rough price band from an owner's "₹200-₹500"-style text, used when no brand profile exists yet. */
export function guessPriceBand(priceRange: string): BrandSnapshot["priceBand"] | null {
  const nums = (priceRange.replace(/,/g, "").match(/\d+/g) ?? []).map(Number).filter((n) => n > 0);
  if (!nums.length) return null;
  const top = Math.max(...nums);
  if (top < 300) return "budget";
  if (top <= 1500) return "mid";
  return "premium";
}

/**
 * URLs that really came back from Claude's web_search tool: search results and text citations.
 * Kept loosely typed so it survives SDK type changes.
 */
export function collectSearchUrls(blocks: unknown[]): { url: string; title: string }[] {
  const out = new Map<string, { url: string; title: string }>();
  const add = (url: unknown, title: unknown) => {
    if (typeof url === "string" && /^https?:\/\//i.test(url) && !out.has(normaliseUrl(url))) {
      out.set(normaliseUrl(url), { url, title: typeof title === "string" ? title : url });
    }
  };
  for (const b of blocks) {
    if (!b || typeof b !== "object") continue;
    const block = b as { type?: string; content?: unknown; citations?: unknown };
    if (block.type === "web_search_tool_result" && Array.isArray(block.content)) {
      for (const r of block.content as { url?: unknown; title?: unknown }[]) add(r?.url, r?.title);
    }
    if (block.type === "text" && Array.isArray(block.citations)) {
      for (const c of block.citations as { url?: unknown; title?: unknown }[]) add(c?.url, c?.title);
    }
  }
  return [...out.values()];
}
