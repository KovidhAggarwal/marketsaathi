// PUBLISHING + ADS + CONNECTIONS SLICE: owned by the "publishing" module.

export type ConnectionKey = "instagram" | "facebook" | "whatsapp" | "google" | "metaAds";

export type Connection = {
  key: ConnectionKey;
  status: "connected" | "disconnected" | "error";
  handle?: string; // e.g. @simransmasale
  connectedAt?: string;
  simulated: boolean; // true until real OAuth is approved and configured
};

export type AdStatus = "awaiting_approval" | "active" | "paused" | "completed" | "rejected";

export type Ad = {
  id: string;
  postId: string;
  dailyBudgetInr: number;
  status: AdStatus;
  audience: string;
  startedAt?: string;
  spendInr: number;
  results: { reach: number; clicks: number; messages: number };
};

export type PublishingSlice = {
  connections: Connection[];
  ads: Ad[];
};

export function defaultPublishingSlice(): PublishingSlice {
  return { connections: [], ads: [] };
}
