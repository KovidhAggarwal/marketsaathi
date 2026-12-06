import { callJson } from "./http";
import { NotConnectedError, type PublishRequest, type PublishResult } from "./types";

/**
 * REAL adapter skeleton: Google Business Profile (used by the seo module; publishing can also
 * mirror a post as a GBP update). Type-checked only.
 *
 *   Local post: POST https://mybusiness.googleapis.com/v4/accounts/{accountId}/locations/{locationId}/localPosts
 *     { languageCode: "en-IN", summary, topicType: "STANDARD" | "OFFER" | "EVENT",
 *       callToAction: { actionType: "ORDER" | "CALL" | "LEARN_MORE", url },
 *       media: [{ mediaFormat: "PHOTO", sourceUrl }],
 *       offer?: { couponCode, redeemOnlineUrl, termsConditions }, event?: { title, schedule } }
 *   Review reply: PUT .../locations/{locationId}/reviews/{reviewId}/reply { comment }
 *   Hours: PATCH https://mybusinessbusinessinformation.googleapis.com/v1/locations/{locationId}?updateMask=specialHours
 *   Performance: GET https://businessprofileperformance.googleapis.com/v1/locations/{locationId}:getDailyMetricsTimeSeries
 *   Needs OAuth scope https://www.googleapis.com/auth/business.manage and Google's Business Profile
 *   API access approval (request form; default quota is 0 until approved).
 */

const GBP = "https://mybusiness.googleapis.com/v4";

export type GoogleBusinessCredentials = { accessToken: string; accountId: string; locationId: string };

export function googleBusinessCredentialsFromEnv(): GoogleBusinessCredentials | null {
  const accessToken = process.env.GOOGLE_ACCESS_TOKEN;
  const accountId = process.env.GBP_ACCOUNT_ID;
  const locationId = process.env.GBP_LOCATION_ID;
  if (!accessToken || !accountId || !locationId) return null;
  return { accessToken, accountId, locationId };
}

export function localPostBody(req: PublishRequest, ctaUrl?: string): Record<string, unknown> {
  return {
    languageCode: "en-IN",
    summary: req.caption.slice(0, 1500),
    topicType: "STANDARD",
    ...(ctaUrl ? { callToAction: { actionType: "ORDER", url: ctaUrl } } : {}),
    ...(req.mediaUrls[0] ? { media: [{ mediaFormat: "PHOTO", sourceUrl: req.mediaUrls[0] }] } : {}),
  };
}

export class GoogleBusinessProfile {
  constructor(private creds: GoogleBusinessCredentials | null) {}

  private need() {
    if (!this.creds) throw new NotConnectedError("Google Business Profile");
    return this.creds;
  }

  async publishPost(req: PublishRequest, ctaUrl?: string): Promise<PublishResult> {
    const c = this.need();
    const r = await callJson<{ name: string; searchUrl?: string }>(
      "Google",
      `${GBP}/accounts/${c.accountId}/locations/${c.locationId}/localPosts`,
      { token: c.accessToken, body: localPostBody(req, ctaUrl) },
    );
    return { externalId: r.name, permalink: r.searchUrl };
  }

  async replyToReview(reviewId: string, comment: string): Promise<void> {
    const c = this.need();
    await callJson("Google", `${GBP}/accounts/${c.accountId}/locations/${c.locationId}/reviews/${reviewId}/reply`, {
      token: c.accessToken,
      method: "PUT",
      body: { comment },
    });
  }
}
