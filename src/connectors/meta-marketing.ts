import { GRAPH, callJson } from "./http";
import {
  NotConnectedError,
  type AdStats,
  type AdStatsRequest,
  type CreateAdRequest,
  type UpdateAdRequest,
} from "./types";
import type { AdTargeting } from "@/lib/types/publishing";

/**
 * REAL adapter skeleton: Meta Marketing API (boosting a published post). Type-checked only.
 * Needs ads_management + ads_read (Advanced Access via App Review) and an ad account with a
 * payment method. Budgets are sent in the account currency's minor unit (paise for INR).
 *
 *   1. POST /act_{ad-account-id}/campaigns
 *        { name, objective: "OUTCOME_ENGAGEMENT", status: "PAUSED", special_ad_categories: [] }
 *   2. POST /act_{ad-account-id}/adsets
 *        { name, campaign_id, daily_budget: <paise>, billing_event: "IMPRESSIONS",
 *          optimization_goal: "POST_ENGAGEMENT", bid_strategy: "LOWEST_COST_WITHOUT_CAP",
 *          start_time, end_time,
 *          targeting: { geo_locations: { custom_locations: [{ latitude, longitude, radius, distance_unit: "kilometer" }] },
 *                       age_min, age_max, publisher_platforms: ["facebook","instagram"] },
 *          status: "ACTIVE" }
 *   3. POST /act_{ad-account-id}/adcreatives
 *        FB post: { object_story_id: "{page-id}_{post-id}" }
 *        IG post: { source_instagram_media_id, object_id: page-id }
 *   4. POST /act_{ad-account-id}/ads { name, adset_id, creative: { creative_id }, status: "ACTIVE" }
 *   Pause/resume: POST /{ad-id} { status: "PAUSED" | "ACTIVE" }; budget: POST /{adset-id} { daily_budget }
 *   Stats: GET /{ad-id}/insights?fields=spend,reach,clicks,actions&date_preset=maximum
 *          messages = actions[action_type="onsite_conversion.messaging_conversation_started_7d"]
 *
 * The agent ALSO enforces the owner's caps itself (see optimize_ads): Meta's daily_budget can
 * overspend up to 25% on a given day, so the agent pauses ads before our own caps are reached.
 */

export type MetaAdsCredentials = { accessToken: string; adAccountId: string; pageId: string };

export function metaAdsCredentialsFromEnv(): MetaAdsCredentials | null {
  const accessToken = process.env.META_ADS_ACCESS_TOKEN;
  const adAccountId = process.env.META_AD_ACCOUNT_ID;
  const pageId = process.env.META_PAGE_ID;
  if (!accessToken || !adAccountId || !pageId) return null;
  return { accessToken, adAccountId, pageId };
}

/** Approximate city centres for radius targeting (extend as customers sign up). */
export const CITY_COORDS: Record<string, { lat: number; lng: number }> = {
  ludhiana: { lat: 30.901, lng: 75.8573 },
  amritsar: { lat: 31.634, lng: 74.8723 },
  jalandhar: { lat: 31.326, lng: 75.5762 },
  chandigarh: { lat: 30.7333, lng: 76.7794 },
  delhi: { lat: 28.6139, lng: 77.209 },
  mumbai: { lat: 19.076, lng: 72.8777 },
  jaipur: { lat: 26.9124, lng: 75.7873 },
  bengaluru: { lat: 12.9716, lng: 77.5946 },
};

export function adSetTargeting(t: AdTargeting): Record<string, unknown> {
  const c = CITY_COORDS[t.city.trim().toLowerCase()];
  return {
    geo_locations: c
      ? { custom_locations: [{ latitude: c.lat, longitude: c.lng, radius: t.radiusKm, distance_unit: "kilometer" }] }
      : { countries: ["IN"] },
    age_min: t.ageMin,
    age_max: t.ageMax,
    publisher_platforms: ["facebook", "instagram"],
  };
}

/** INR -> paise (Meta's minor unit for INR accounts). */
export const toPaise = (inr: number) => Math.round(inr * 100);

export class MetaMarketingAds {
  constructor(private creds: MetaAdsCredentials | null) {}

  private need(): MetaAdsCredentials {
    if (!this.creds) throw new NotConnectedError("Meta Ads");
    return this.creds;
  }

  /** externalId format: "{adId}|{adSetId}" so budget updates can reach the ad set. */
  async createAd(req: CreateAdRequest): Promise<{ externalId: string }> {
    const c = this.need();
    if (!req.postExternalId) throw new Error("Meta Ads needs the published post id to boost.");
    const act = `${GRAPH}/act_${c.adAccountId}`;
    const opts = { token: c.accessToken, bearer: false as const };
    const campaign = await callJson<{ id: string }>("Meta Ads", `${act}/campaigns`, {
      ...opts,
      body: { name: `MarketSaathi boost ${req.adId}`, objective: "OUTCOME_ENGAGEMENT", status: "PAUSED", special_ad_categories: [] },
    });
    const adset = await callJson<{ id: string }>("Meta Ads", `${act}/adsets`, {
      ...opts,
      body: {
        name: `Boost ${req.adId}`,
        campaign_id: campaign.id,
        daily_budget: toPaise(req.dailyBudgetInr),
        billing_event: "IMPRESSIONS",
        optimization_goal: "POST_ENGAGEMENT",
        bid_strategy: "LOWEST_COST_WITHOUT_CAP",
        start_time: req.startAt,
        end_time: req.endAt,
        targeting: adSetTargeting(req.targeting),
        status: "ACTIVE",
      },
    });
    const isIg = !req.postExternalId.includes("_");
    const creative = await callJson<{ id: string }>("Meta Ads", `${act}/adcreatives`, {
      ...opts,
      body: isIg
        ? { source_instagram_media_id: req.postExternalId, object_id: c.pageId }
        : { object_story_id: req.postExternalId },
    });
    const ad = await callJson<{ id: string }>("Meta Ads", `${act}/ads`, {
      ...opts,
      body: { name: `Boost ${req.adId}`, adset_id: adset.id, creative: { creative_id: creative.id }, status: "ACTIVE" },
    });
    await callJson("Meta Ads", `${GRAPH}/${campaign.id}`, { ...opts, body: { status: "ACTIVE" } });
    return { externalId: `${ad.id}|${adset.id}` };
  }

  async updateAd(req: UpdateAdRequest): Promise<void> {
    const c = this.need();
    const [adId, adSetId] = req.externalId.split("|");
    const opts = { token: c.accessToken, bearer: false as const };
    if (req.status) {
      await callJson("Meta Ads", `${GRAPH}/${adId}`, { ...opts, body: { status: req.status === "active" ? "ACTIVE" : "PAUSED" } });
    }
    if (req.dailyBudgetInr !== undefined && adSetId) {
      await callJson("Meta Ads", `${GRAPH}/${adSetId}`, { ...opts, body: { daily_budget: toPaise(req.dailyBudgetInr) } });
    }
  }

  async getAdStats(req: AdStatsRequest): Promise<AdStats> {
    const c = this.need();
    const [adId] = req.externalId.split("|");
    const r = await callJson<{
      data: { spend?: string; reach?: string; clicks?: string; actions?: { action_type: string; value: string }[] }[];
    }>("Meta Ads", `${GRAPH}/${adId}/insights?fields=spend,reach,clicks,actions&date_preset=maximum`, {
      token: c.accessToken,
      bearer: false,
    });
    const row = r.data[0] ?? {};
    const msg = row.actions?.find((a) => a.action_type === "onsite_conversion.messaging_conversation_started_7d");
    return {
      spendInr: Number(row.spend ?? 0),
      reach: Number(row.reach ?? 0),
      clicks: Number(row.clicks ?? 0),
      messages: Number(msg?.value ?? 0),
    };
  }
}
