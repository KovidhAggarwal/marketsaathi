import type { Channel, PostKind } from "@/lib/types/core";

// What each channel accepts, as rules the composer checks before anything is queued.
// Pure and client-safe: the composer page runs the same checks live as the owner types.
// Sources (checked 6 Dec 2026): docs/META-CONNECT.md §3 and §10.

/** A channel tick in the composer. IG feed/Reel/story is the same channel; the post kind decides which. */
export type ComposeChannel = "facebook" | "instagram" | "google" | "whatsapp";
export const COMPOSE_CHANNELS: ComposeChannel[] = ["facebook", "instagram", "google", "whatsapp"];

export type ComposeKind = Exclude<PostKind, "gbp_update">;
export const COMPOSE_KINDS: ComposeKind[] = ["photo", "carousel", "reel", "story"];

export const CHANNEL_NAME: Record<Channel, string> = {
  facebook: "Facebook Page",
  instagram: "Instagram",
  google: "Google Business Profile",
  whatsapp: "WhatsApp broadcast",
};

export const KIND_NAME: Record<ComposeKind, string> = { photo: "Photo", carousel: "Carousel", reel: "Reel / video", story: "Story" };

/** Meta's India marketing message rate per delivered message (docs/META-CONNECT.md §4). */
export const WHATSAPP_MARKETING_INR = 0.8631;
/** Instagram: API-published posts per rolling 24 hours (a carousel counts as one). */
export const IG_DAILY_CAP = 100;

export const LIMITS = {
  instagram: { caption: 2200, hashtags: 30, carouselMin: 2, carouselMax: 10, minRatio: 4 / 5, maxRatio: 1.91, reelMaxSec: 15 * 60, storyMaxSec: 60 },
  facebook: { caption: 63206, niceCaption: 480, hashtags: 3, carouselMax: 10 },
  google: { caption: 1500 },
  whatsapp: { caption: 1024 },
} as const;

/** The media facts the checks need (a MediaAsset without server-only fields). */
export type MediaInfo = { id: string; kind: string; mimeType: string; width?: number; height?: number; durationSec?: number };

export type Check = { level: "error" | "warn" | "ok"; text: string };

const tag = (h: string) => (h.startsWith("#") ? h : `#${h.replace(/\s+/g, "")}`);
const isVideo = (m: MediaInfo) => m.mimeType.startsWith("video/") || m.kind === "clip" || m.kind === "reel_out";

/** The caption each channel gets unless the owner edits it: IG all tags, FB short + 3 tags, Google no tags. */
export function defaultCaption(channel: ComposeChannel, caption: string, hashtags: string[]): string {
  const text = caption.trim();
  const tags = hashtags.map(tag).filter((h) => h.length > 1);
  switch (channel) {
    case "instagram": {
      const t = tags.slice(0, LIMITS.instagram.hashtags).join(" ");
      return t ? `${text}\n\n${t}` : text;
    }
    case "facebook": {
      const first = shorten(text, LIMITS.facebook.niceCaption);
      const t = tags.slice(0, LIMITS.facebook.hashtags).join(" ");
      return t ? `${first}\n\n${t}` : first;
    }
    case "google":
      return shorten(text.replace(/(^|\s)#[\p{L}\p{N}_]+/gu, "").trim(), LIMITS.google.caption);
    case "whatsapp":
      return shorten(text, LIMITS.whatsapp.caption);
  }
}

/** Cut at a sentence or word boundary, with an ellipsis. */
export function shorten(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const stop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "), cut.lastIndexOf("\n"));
  if (stop > max * 0.5) return cut.slice(0, stop + 1).trim();
  const sp = cut.lastIndexOf(" ");
  return `${(sp > max * 0.5 ? cut.slice(0, sp) : cut).trim()}…`;
}

/** Which channels can take this kind of post at all. */
export function channelSupports(channel: ComposeChannel, kind: ComposeKind): boolean {
  if (channel === "google") return kind === "photo"; // GBP local posts: one photo (PHOTO media only)
  return true; // FB, IG and WhatsApp take all four
}

/**
 * Everything that would stop (error) or weaken (warn) this post on one channel.
 * `igPostedToday` = posts published to Instagram through the API in the last 24 hours.
 */
export function channelChecks(
  channel: ComposeChannel,
  input: { kind: ComposeKind; caption: string; media: MediaInfo[]; igPostedToday?: number },
): Check[] {
  const { kind, caption, media } = input;
  const out: Check[] = [];
  const videos = media.filter(isVideo);
  const images = media.filter((m) => !isVideo(m));

  if (!channelSupports(channel, kind)) {
    out.push({ level: "error", text: `${CHANNEL_NAME[channel]} only takes a single photo post, not a ${KIND_NAME[kind].toLowerCase()}.` });
    return out;
  }
  // Media count and type per kind (all channels).
  if (channel !== "whatsapp" || media.length) {
    if (media.length === 0) out.push({ level: "error", text: "Pick a photo or video first." });
    else if (kind === "reel" && videos.length !== 1) out.push({ level: "error", text: "A Reel needs exactly one video." });
    else if (kind === "photo" && (images.length !== 1 || videos.length)) out.push({ level: "error", text: "A photo post takes one photo." });
    else if (kind === "story" && media.length !== 1) out.push({ level: "error", text: "A story is one photo or one video." });
    else if (kind === "carousel") {
      const max = LIMITS.instagram.carouselMax;
      if (media.length < LIMITS.instagram.carouselMin) out.push({ level: "error", text: "A carousel needs at least 2 photos or videos." });
      if (media.length > max) out.push({ level: "error", text: `A carousel takes at most ${max} items.` });
    }
  }

  if (channel === "instagram") {
    const L = LIMITS.instagram;
    if (caption.length > L.caption) out.push({ level: "error", text: `Instagram captions stop at ${L.caption} characters (yours: ${caption.length}).` });
    const tags = (caption.match(/#[\p{L}\p{N}_]+/gu) ?? []).length;
    if (tags > L.hashtags) out.push({ level: "error", text: `Instagram allows ${L.hashtags} hashtags (yours: ${tags}).` });
    if (images.some((m) => !/jpe?g/i.test(m.mimeType)))
      out.push({ level: "error", text: "Instagram only accepts JPEG photos through the API. Save this photo as JPEG and pick it again." });
    for (const m of media) {
      if (!m.width || !m.height) continue;
      const r = m.width / m.height;
      if (kind === "reel" || kind === "story") {
        if (Math.abs(r - 9 / 16) > 0.06) out.push({ level: "warn", text: `${KIND_NAME[kind]}s look best at 9:16 (tall). This one is ${m.width}×${m.height}, so Instagram adds bars or crops it.` });
      } else if (r < L.minRatio - 0.01 || r > L.maxRatio + 0.01) {
        out.push({ level: "error", text: `Instagram feed photos must be between 4:5 (tall) and 1.91:1 (wide). This one is ${m.width}×${m.height}.` });
      }
    }
    if (kind === "story" && videos[0]?.durationSec && videos[0].durationSec > L.storyMaxSec)
      out.push({ level: "warn", text: `Story videos over ${L.storyMaxSec} s are cut into parts.` });
    if (kind === "reel" && videos[0]?.durationSec && videos[0].durationSec > L.reelMaxSec)
      out.push({ level: "error", text: "Reels published through the API can be at most 15 minutes." });
    if ((input.igPostedToday ?? 0) >= IG_DAILY_CAP)
      out.push({ level: "error", text: `Instagram's limit of ${IG_DAILY_CAP} API posts in 24 hours is used up. Schedule it for later.` });
  }

  if (channel === "facebook") {
    if (caption.length > LIMITS.facebook.caption) out.push({ level: "error", text: "That caption is longer than Facebook allows." });
    else if (caption.length > LIMITS.facebook.niceCaption)
      out.push({ level: "warn", text: `Facebook shows about ${LIMITS.facebook.niceCaption} characters before "See more". Shorter works better.` });
  }

  if (channel === "google") {
    if (caption.length > LIMITS.google.caption) out.push({ level: "error", text: `Google posts stop at ${LIMITS.google.caption} characters (yours: ${caption.length}).` });
    if (/#[\p{L}\p{N}_]+/u.test(caption)) out.push({ level: "warn", text: "Hashtags do nothing on Google. We left them out of the suggested caption." });
  }

  if (channel === "whatsapp") {
    if (caption.length > LIMITS.whatsapp.caption) out.push({ level: "error", text: `WhatsApp media captions stop at ${LIMITS.whatsapp.caption} characters.` });
    if (!caption.trim()) out.push({ level: "error", text: "Write the message customers will get." });
  }

  if (!caption.trim() && channel !== "whatsapp") out.push({ level: "warn", text: "No caption. Posts with a line of text get more replies." });
  if (!out.some((c) => c.level !== "ok")) out.push({ level: "ok", text: "Ready." });
  return out;
}

export const hasErrors = (checks: Check[]) => checks.some((c) => c.level === "error");

/** "≈ ₹43.16 for 50 people" */
export function whatsappCost(optedIn: number) {
  const total = Math.round(optedIn * WHATSAPP_MARKETING_INR * 100) / 100;
  return { total, text: `≈ ₹${total.toLocaleString("en-IN", { minimumFractionDigits: 2 })} for ${optedIn} opted-in customer${optedIn === 1 ? "" : "s"} (₹${WHATSAPP_MARKETING_INR} each, charged by Meta)` };
}

/** What MarketSaathi can never post to, and why. Shown in the composer, mirrored in docs/META-CONNECT.md §10. */
export const CANNOT_AUTOMATE: { what: string; why: string }[] = [
  { what: "Your personal Facebook profile", why: "Meta gives apps no permission to post on personal profiles. Only Pages." },
  { what: "Facebook Groups", why: "Meta removed the Groups posting API on 22 April 2024." },
  { what: "Facebook Marketplace", why: "There is no public API to list items. Use the Marketplace helper on Connections." },
  { what: "WhatsApp Status", why: "There is no API for Status. We send a broadcast to opted-in customers instead." },
  { what: "A personal Instagram account", why: "Instagram only lets apps post to professional (Business or Creator) accounts linked to a Facebook Page." },
];
