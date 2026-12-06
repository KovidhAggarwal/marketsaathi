import sharp from "sharp";
import type { BrandLook, CampaignFacts } from "./brand";

// Branded graphics drawn with sharp + SVG. Only the owner's photo and real campaign facts are used.

export const POST_W = 1080;
export const POST_H = 1350;
export const REEL_W = 1080;
export const REEL_H = 1920;

const FONT = `'Poppins', 'Segoe UI', 'Noto Sans', 'DejaVu Sans', Arial, sans-serif`;

export function escapeXml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!);
}

/** Font size that fits `text` on one line within `maxWidth` px (rough average glyph width). */
function fit(text: string, maxWidth: number, max: number, min = 28) {
  return Math.max(min, Math.min(max, Math.floor(maxWidth / (Math.max(text.length, 1) * 0.56))));
}

/** The strip text for a campaign, e.g. "Diwali Gift Box ₹599". */
export function offerLine(f: CampaignFacts) {
  return (f.offer && f.offer.length <= 40 ? f.offer : f.title).trim();
}

function postOverlaySvg(look: BrandLook, f: CampaignFacts) {
  const offer = offerLine(f);
  const offerSize = fit(offer, POST_W - 120, 72);
  const brand = escapeXml(look.name);
  const brandSize = fit(look.name, 640, 40, 24);
  const pillW = Math.min(POST_W - 96, Math.round(look.name.length * brandSize * 0.6) + 64);
  const stripH = 230;
  const stripY = POST_H - stripH;
  return `<svg width="${POST_W}" height="${POST_H}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#000" stop-opacity="0"/>
      <stop offset="1" stop-color="#000" stop-opacity="0.55"/>
    </linearGradient>
    <linearGradient id="top" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#000" stop-opacity="0.35"/>
      <stop offset="1" stop-color="#000" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect x="0" y="0" width="${POST_W}" height="200" fill="url(#top)"/>
  <rect x="0" y="${stripY - 260}" width="${POST_W}" height="260" fill="url(#fade)"/>
  <rect x="48" y="44" rx="${brandSize}" ry="${brandSize}" width="${pillW}" height="${brandSize * 2}" fill="${look.primary}" fill-opacity="0.92"/>
  <text x="${48 + pillW / 2}" y="${44 + brandSize * 1.35}" text-anchor="middle" font-family="${FONT}" font-size="${brandSize}" font-weight="700" fill="${look.light}">${brand}</text>
  <rect x="0" y="${stripY}" width="${POST_W}" height="${stripH}" fill="${look.primary}"/>
  <rect x="0" y="${stripY}" width="${POST_W}" height="10" fill="${look.accent}"/>
  <text x="60" y="${stripY + 40 + offerSize}" font-family="${FONT}" font-size="${offerSize}" font-weight="800" fill="${look.light}">${escapeXml(offer)}</text>
  <text x="60" y="${POST_H - 48}" font-family="${FONT}" font-size="34" font-weight="600" fill="${look.accent}">Order on WhatsApp</text>
  <text x="${POST_W - 48}" y="${POST_H - 48}" text-anchor="end" font-family="${FONT}" font-size="26" font-weight="500" fill="${look.light}" fill-opacity="0.7">${brand}</text>
</svg>`;
}

/** Owner photo -> branded 1080×1350 JPEG with brand pill, offer strip and subtle logo text. */
export async function renderPostImage(input: string, output: string, look: BrandLook, facts: CampaignFacts) {
  const svg = Buffer.from(postOverlaySvg(look, facts));
  const info = await sharp(input)
    .rotate()
    .resize(POST_W, POST_H, { fit: "cover", position: sharp.strategy.attention })
    .modulate({ saturation: 1.08, brightness: 1.02 })
    .composite([{ input: svg, top: 0, left: 0 }])
    .jpeg({ quality: 90, mozjpeg: true })
    .toFile(output);
  return { width: info.width, height: info.height, sizeBytes: info.size };
}

/** Transparent full-frame 1080×1920 PNG with one caption box (for Reel overlays). */
export async function reelTextPng(look: BrandLook, text: string, where: "top" | "bottom" = "bottom") {
  const size = fit(text, REEL_W - 200, 76, 40);
  const boxW = Math.min(REEL_W - 100, Math.round(text.length * size * 0.6) + 100);
  const boxH = Math.round(size * 2);
  const x = (REEL_W - boxW) / 2;
  const y = where === "top" ? 220 : REEL_H - 420 - boxH;
  const svg = `<svg width="${REEL_W}" height="${REEL_H}" xmlns="http://www.w3.org/2000/svg">
  <rect x="${x}" y="${y}" rx="28" ry="28" width="${boxW}" height="${boxH}" fill="${look.primary}" fill-opacity="0.9"/>
  <rect x="${x}" y="${y + boxH - 8}" width="${boxW}" height="8" fill="${look.accent}"/>
  <text x="${REEL_W / 2}" y="${y + boxH / 2 + size * 0.36}" text-anchor="middle" font-family="${FONT}" font-size="${size}" font-weight="800" fill="${look.light}">${escapeXml(text)}</text>
</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/** Solid 1080×1920 end card: brand name, offer, "Order on WhatsApp". */
export async function reelEndCardPng(look: BrandLook, facts: CampaignFacts) {
  const offer = offerLine(facts);
  const nameSize = fit(look.name, REEL_W - 160, 96, 48);
  const offerSize = fit(offer, REEL_W - 160, 64, 36);
  const svg = `<svg width="${REEL_W}" height="${REEL_H}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${REEL_W}" height="${REEL_H}" fill="${look.primary}"/>
  <rect x="0" y="0" width="${REEL_W}" height="16" fill="${look.accent}"/>
  <rect x="0" y="${REEL_H - 16}" width="${REEL_W}" height="16" fill="${look.accent}"/>
  <text x="${REEL_W / 2}" y="${REEL_H / 2 - 120}" text-anchor="middle" font-family="${FONT}" font-size="${nameSize}" font-weight="800" fill="${look.light}">${escapeXml(look.name)}</text>
  <rect x="${REEL_W / 2 - 80}" y="${REEL_H / 2 - 70}" width="160" height="6" rx="3" fill="${look.accent}"/>
  <text x="${REEL_W / 2}" y="${REEL_H / 2 + 40}" text-anchor="middle" font-family="${FONT}" font-size="${offerSize}" font-weight="700" fill="${look.light}">${escapeXml(offer)}</text>
  <rect x="${REEL_W / 2 - 300}" y="${REEL_H / 2 + 130}" rx="50" ry="50" width="600" height="100" fill="${look.accent}"/>
  <text x="${REEL_W / 2}" y="${REEL_H / 2 + 196}" text-anchor="middle" font-family="${FONT}" font-size="44" font-weight="700" fill="${look.dark}">Order on WhatsApp</text>
  <text x="${REEL_W / 2}" y="${REEL_H / 2 + 320}" text-anchor="middle" font-family="${FONT}" font-size="34" font-weight="500" fill="${look.light}" fill-opacity="0.8">${escapeXml(facts.city)}</text>
</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}
