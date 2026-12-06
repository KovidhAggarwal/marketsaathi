import type { Channel, PostKind } from "@/lib/types/core";
import type { AdTargeting } from "@/lib/types/publishing";

/**
 * The one interface the agent uses to talk to social/ad platforms.
 * SimulatedConnector implements it today (mock mode, ₹0). Real adapters (Meta Graph, Meta Marketing,
 * Google Business Profile) implement the same shapes once the platforms approve the app.
 */

export class NotConnectedError extends Error {
  constructor(public platform: string, hint = "Connect it on the Connections page after platform approval.") {
    super(`${platform} is not connected. ${hint}`);
    this.name = "NotConnectedError";
  }
}

export type PublishRequest = {
  postId: string;
  channel: Channel;
  kind: PostKind;
  caption: string; // final text including hashtags
  /** Absolute public URLs (Meta fetches media from a URL; it cannot read our disk). */
  mediaUrls: string[];
};

export type PublishResult = { externalId: string; permalink?: string };

export type MetricsRequest = {
  externalId: string;
  channel: Channel;
  kind: PostKind;
  publishedAt: string; // ISO
  now: Date; // agent clock
};

export type PostStats = { reach: number; likes: number; comments: number; saves: number; shares: number };

export type CreateAdRequest = {
  adId: string; // our id
  postExternalId?: string; // the published IG/FB post to boost
  dailyBudgetInr: number;
  targeting: AdTargeting;
  startAt: string;
  endAt?: string;
};

export type UpdateAdRequest = {
  externalId: string;
  status?: "active" | "paused";
  dailyBudgetInr?: number;
};

export type AdStatsRequest = {
  externalId: string;
  /** Simulated connector: results are derived from this spend. Real connector ignores it. */
  spendInr: number;
};

export type AdStats = { spendInr: number; reach: number; clicks: number; messages: number };

export interface PlatformConnector {
  readonly name: string;
  readonly simulated: boolean;
  publishPost(req: PublishRequest): Promise<PublishResult>;
  getMetrics(req: MetricsRequest): Promise<PostStats>;
  createAd(req: CreateAdRequest): Promise<{ externalId: string }>;
  updateAd(req: UpdateAdRequest): Promise<void>;
  getAdStats(req: AdStatsRequest): Promise<AdStats>;
}
