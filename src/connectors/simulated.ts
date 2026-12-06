import type { Channel, PostKind } from "@/lib/types/core";
import type {
  AdStats,
  AdStatsRequest,
  CreateAdRequest,
  MetricsRequest,
  PlatformConnector,
  PostStats,
  PublishRequest,
  PublishResult,
  UpdateAdRequest,
} from "./types";

/**
 * Simulated platforms: deterministic, seeded numbers at Indian small-business scale.
 * Same post + same clock => same numbers, and numbers only ever grow with time.
 */

/** FNV-1a 32-bit hash -> [0, 1). */
export function seeded(seed: string, salt = ""): number {
  let h = 0x811c9dc5;
  const s = `${seed}|${salt}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) / 4294967296;
}

function between(seed: string, salt: string, min: number, max: number) {
  return min + seeded(seed, salt) * (max - min);
}

const CHANNEL_CODE: Record<Channel, string> = { instagram: "ig", facebook: "fb", google: "gbp", whatsapp: "wa" };

/** Final organic reach a post settles at (a local spice brand with ~1–3k followers). */
function potentialReach(seed: string, channel: Channel, kind: PostKind): number {
  const isReel = kind === "reel";
  const range: [number, number] =
    channel === "instagram"
      ? isReel
        ? [3_000, 18_000]
        : [600, 3_500]
      : channel === "facebook"
        ? isReel
          ? [1_000, 6_000]
          : [300, 2_500]
        : [100, 800];
  return between(seed, "reach", range[0], range[1]);
}

/** Share of final reach reached after `hours`: fast first day, slow long tail. Monotonic, ends at 1. */
export function growthCurve(hours: number): number {
  if (hours <= 0) return 0;
  return 0.85 * (1 - Math.exp(-hours / 18)) + 0.15 * (1 - Math.exp(-hours / 200));
}

export function simulatedPostStats(req: MetricsRequest): PostStats {
  const seed = req.externalId;
  const hours = (req.now.getTime() - new Date(req.publishedAt).getTime()) / 3_600_000;
  const reach = Math.floor(potentialReach(seed, req.channel, req.kind) * growthCurve(hours));
  const likeRate = req.kind === "reel" ? between(seed, "lr", 0.03, 0.06) : between(seed, "lr", 0.04, 0.08);
  return {
    reach,
    likes: Math.floor(reach * likeRate),
    comments: Math.floor(reach * between(seed, "cr", 0.003, 0.01)),
    saves: Math.floor(reach * between(seed, "sr", 0.006, 0.025)),
    shares: Math.floor(reach * between(seed, "shr", 0.004, 0.016)),
  };
}

/** How good an ad's creative is (0.6 = weak, 1.4 = great). Seeded per ad. */
export function adQuality(externalId: string): number {
  return between(externalId, "quality", 0.6, 1.4);
}

/** Meta rarely spends the full budget: 85–100% of the daily budget, seeded per ad per day. */
export function deliveryFactor(adId: string, dayKey: string): number {
  return between(adId, `delivery:${dayKey}`, 0.85, 1.0);
}

/** Results bought by a given spend (India CPM ≈ ₹45–90, CTR ≈ 0.9–2.1%). Monotonic in spend. */
export function simulatedAdStats(externalId: string, spendInr: number): AdStats {
  const q = adQuality(externalId);
  const cpm = between(externalId, "cpm", 45, 90);
  const impressions = (spendInr / cpm) * 1000;
  const clicks = impressions * 0.015 * q;
  return {
    spendInr,
    reach: Math.floor(impressions * 0.72),
    clicks: Math.floor(clicks),
    messages: Math.floor(clicks * 0.12 * q),
  };
}

export class SimulatedConnector implements PlatformConnector {
  readonly name = "Simulated";
  readonly simulated = true;

  async publishPost(req: PublishRequest): Promise<PublishResult> {
    // Practice failures, to see retries and the Retry button: SIM_PUBLISH_FAIL=google,facebook
    if ((process.env.SIM_PUBLISH_FAIL ?? "").split(",").map((s) => s.trim()).includes(req.channel))
      throw new Error(`Practice failure on ${req.channel} (SIM_PUBLISH_FAIL is set)`);
    const code = CHANNEL_CODE[req.channel];
    const id = `sim_${code}_${Math.floor(seeded(req.postId, req.channel) * 1e12)
      .toString()
      .padStart(12, "0")}`;
    return { externalId: id, permalink: undefined };
  }

  async getMetrics(req: MetricsRequest): Promise<PostStats> {
    return simulatedPostStats(req);
  }

  async createAd(req: CreateAdRequest): Promise<{ externalId: string }> {
    return { externalId: `sim_ad_${Math.floor(seeded(req.adId, "ad") * 1e12).toString().padStart(12, "0")}` };
  }

  async updateAd(_req: UpdateAdRequest): Promise<void> {
    void _req;
  }

  async getAdStats(req: AdStatsRequest): Promise<AdStats> {
    return simulatedAdStats(req.externalId, req.spendInr);
  }
}
