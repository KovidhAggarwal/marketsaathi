import type { User } from "@/lib/db";
import type { Campaign } from "@/lib/types/core";

export type BrandLook = {
  name: string;
  primary: string; // strip / end card background
  accent: string; // highlights
  light: string; // text on primary
  dark: string;
};

const HEX = /^#[0-9a-f]{6}$/i;
const FALLBACK = { primary: "#C2410C", accent: "#D4A017", light: "#FFF8EE", dark: "#2B1A10" };

function luminance(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Brand name + colours from the user's brand kit, with safe fallbacks. */
export function brandLook(user: User): BrandLook {
  const name = (user.chosenName || user.onboarding.businessName || user.onboarding.ownerName || "My Shop").trim();
  const palette = (user.brandKit?.palette ?? []).map((p) => p.hex).filter((h) => HEX.test(h));
  // Primary must be dark enough for white text; accent anything distinct.
  const primary = palette.find((h) => luminance(h) < 0.25) ?? FALLBACK.primary;
  const accent = palette.find((h) => h !== primary && luminance(h) >= 0.2 && luminance(h) < 0.8) ?? FALLBACK.accent;
  const light = palette.find((h) => luminance(h) > 0.8) ?? FALLBACK.light;
  const dark = palette.find((h) => h !== primary && luminance(h) < 0.06) ?? FALLBACK.dark;
  return { name, primary, accent, light, dark };
}

export type CampaignFacts = {
  title: string; // "Diwali Gift Box ₹599"
  occasion?: string;
  offer?: string;
  price?: string; // "₹599"
  product: string;
  city: string;
};

/** Only real facts from the campaign + profile; overlays and captions may use nothing else. */
export function campaignFacts(user: User, campaign?: Campaign): CampaignFacts {
  const title = campaign?.name ?? user.onboarding.product;
  const price = (campaign?.offer ?? "").match(/₹\s?[\d,]+/)?.[0] ?? title.match(/₹\s?[\d,]+/)?.[0];
  return {
    title,
    occasion: campaign?.occasion,
    offer: campaign?.offer,
    price: price?.replace(/\s/g, ""),
    product: user.onboarding.product,
    city: user.onboarding.city,
  };
}
