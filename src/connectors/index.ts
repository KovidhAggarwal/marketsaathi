import type { AutopilotState } from "@/lib/types/autopilot";
import type { ConnectionKey } from "@/lib/types/publishing";
import { GoogleBusinessProfile, googleBusinessCredentialsFromEnv } from "./google-business";
import { MetaGraphPublisher } from "./meta-graph";
import { MetaMarketingAds } from "./meta-marketing";
import { SimulatedConnector } from "./simulated";
import type {
  AdStatsRequest,
  CreateAdRequest,
  MetricsRequest,
  PlatformConnector,
  PublishRequest,
  UpdateAdRequest,
} from "./types";

export * from "./types";
export { SimulatedConnector } from "./simulated";

/**
 * Real platforms behind one PlatformConnector, for ONE business: every call unseals that business's
 * tokens from the vault (src/lib/meta/credentials.ts). Only used once a connection is real (simulated:false).
 */
export class RealConnector implements PlatformConnector {
  readonly name = "Meta + Google";
  readonly simulated = false;
  private gbp = new GoogleBusinessProfile(googleBusinessCredentialsFromEnv());

  constructor(private businessId: string) {}

  private async graph() {
    const { graphCredentials } = await import("@/lib/meta/credentials");
    return new MetaGraphPublisher(await graphCredentials(this.businessId));
  }
  private async ads() {
    const { adsCredentials } = await import("@/lib/meta/credentials");
    return new MetaMarketingAds(await adsCredentials(this.businessId));
  }

  async publishPost(req: PublishRequest) {
    if (req.channel === "google") return this.gbp.publishPost(req);
    if (req.channel === "whatsapp") throw new Error("WhatsApp posts go out as broadcasts (crm module).");
    return (await this.graph()).publishPost(req);
  }
  async getMetrics(req: MetricsRequest) {
    return (await this.graph()).getMetrics(req);
  }
  async createAd(req: CreateAdRequest) {
    return (await this.ads()).createAd(req);
  }
  async updateAd(req: UpdateAdRequest) {
    return (await this.ads()).updateAd(req);
  }
  async getAdStats(req: AdStatsRequest) {
    return (await this.ads()).getAdStats(req);
  }
}

/**
 * Which connector to use for this customer. Simulated (practice, ₹0) unless the connection was made
 * through the real Meta login (META_MODE=live sets simulated:false).
 */
export function getConnector(state: AutopilotState, key: ConnectionKey = "instagram", businessId?: string): PlatformConnector {
  const conn = state.publishing.connections.find((c) => c.key === key);
  if (conn && conn.status === "connected" && !conn.simulated && businessId) return new RealConnector(businessId);
  return new SimulatedConnector();
}

export type ConnectionInfo = {
  key: ConnectionKey;
  label: string;
  icon: string;
  usedFor: string;
  approval: string; // what the platform must approve before real login works
};

export const CONNECTIONS: ConnectionInfo[] = [
  {
    key: "instagram",
    label: "Instagram",
    icon: "📸",
    usedFor: "Posts and Reels from your photos, likes and reach numbers, DMs.",
    approval: "Meta App Review: instagram_content_publish, instagram_basic, instagram_manage_insights.",
  },
  {
    key: "facebook",
    label: "Facebook Page",
    icon: "👍",
    usedFor: "The same posts on your Facebook Page, plus Messenger replies.",
    approval: "Meta App Review: pages_manage_posts, pages_read_engagement, pages_show_list.",
  },
  {
    key: "whatsapp",
    label: "WhatsApp Business",
    icon: "💬",
    usedFor: "Replies to customers and festival offers to past buyers.",
    approval: "Meta business verification + WhatsApp Cloud API number + approved message templates.",
  },
  {
    key: "google",
    label: "Google Business Profile",
    icon: "📍",
    usedFor: "Offers and festival hours on Google Maps, replies to reviews.",
    approval: "Google Business Profile API access approval + business.manage OAuth scope.",
  },
  {
    key: "metaAds",
    label: "Meta Ads",
    icon: "🎯",
    usedFor: "Boosting your best post to people near you, always within your budget caps.",
    approval: "Meta App Review: ads_management, ads_read (Advanced Access) + an ad account with payment set up.",
  },
];

/** "@simransmasale" style handle from a business name. */
export function demoHandle(businessName: string, key: ConnectionKey): string {
  const slug = businessName.toLowerCase().replace(/[^a-z0-9]+/g, "") || "mybusiness";
  if (key === "whatsapp") return "+91 98XXX XXX21";
  if (key === "google") return `${businessName} (Google Maps)`;
  if (key === "metaAds") return `Ad account · ${businessName}`;
  if (key === "facebook") return `fb.com/${slug}`;
  return `@${slug}`;
}
