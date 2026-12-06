import { GRAPH, callJson } from "./http";
import { NotConnectedError, type MetricsRequest, type PostStats, type PublishRequest, type PublishResult } from "./types";

/**
 * REAL adapter skeleton: Instagram + Facebook Page content publishing via the Meta Graph API.
 * Not runnable until Meta App Review grants the permissions listed in src/connectors/README.md
 * and the owner completes Facebook Login. Type-checked only.
 *
 * Instagram (Business/Creator account linked to a Page):
 *   1. POST /{ig-user-id}/media
 *        photo:    { image_url, caption }
 *        reel:     { media_type: "REELS", video_url, caption, share_to_feed: true }
 *        carousel: children first, each { image_url, is_carousel_item: true },
 *                  then { media_type: "CAROUSEL", children: [containerIds], caption }
 *      -> { id: containerId }
 *   2. (video) poll GET /{containerId}?fields=status_code until "FINISHED"
 *   3. POST /{ig-user-id}/media_publish { creation_id: containerId } -> { id: mediaId }
 *   Insights: GET /{mediaId}/insights?metric=reach,likes,comments,saved,shares
 *   Limit: 50 API-published posts per 24h per IG account. Media must be a public HTTPS URL (JPEG for photos).
 *
 * Facebook Page:
 *   photo: POST /{page-id}/photos { url, message } -> { id, post_id }
 *   video: POST /{page-id}/videos { file_url, description } -> { id }
 *   (Reels on Pages use the 3-step /{page-id}/video_reels upload flow; not needed for the MVP.)
 *   Insights: GET /{post-id}?fields=insights.metric(post_impressions_unique),reactions.summary(true),
 *             comments.summary(true),shares
 */

export type MetaGraphCredentials = {
  pageAccessToken: string; // long-lived Page token from Facebook Login
  pageId: string;
  igUserId?: string; // instagram_business_account id of the Page
};

export function metaGraphCredentialsFromEnv(): MetaGraphCredentials | null {
  const pageAccessToken = process.env.META_PAGE_ACCESS_TOKEN;
  const pageId = process.env.META_PAGE_ID;
  if (!pageAccessToken || !pageId) return null;
  return { pageAccessToken, pageId, igUserId: process.env.META_IG_USER_ID };
}

/** Request bodies, exported so they can be unit-tested without network. */
export function igContainerBody(req: PublishRequest): Record<string, unknown> {
  if (req.kind === "reel") {
    return { media_type: "REELS", video_url: req.mediaUrls[0], caption: req.caption, share_to_feed: true };
  }
  return { image_url: req.mediaUrls[0], caption: req.caption };
}

export class MetaGraphPublisher {
  constructor(private creds: MetaGraphCredentials | null) {}

  private need(): MetaGraphCredentials {
    if (!this.creds) throw new NotConnectedError("Instagram/Facebook");
    return this.creds;
  }

  async publishPost(req: PublishRequest): Promise<PublishResult> {
    const c = this.need();
    const token = c.pageAccessToken;
    if (req.channel === "instagram") {
      if (!c.igUserId) throw new NotConnectedError("Instagram", "Link an Instagram Business account to your Page.");
      let creationId: string;
      if (req.kind === "carousel" && req.mediaUrls.length > 1) {
        const children: string[] = [];
        for (const url of req.mediaUrls.slice(0, 10)) {
          const child = await callJson<{ id: string }>("Instagram", `${GRAPH}/${c.igUserId}/media`, {
            token,
            bearer: false,
            body: { image_url: url, is_carousel_item: true },
          });
          children.push(child.id);
        }
        creationId = (
          await callJson<{ id: string }>("Instagram", `${GRAPH}/${c.igUserId}/media`, {
            token,
            bearer: false,
            body: { media_type: "CAROUSEL", children, caption: req.caption },
          })
        ).id;
      } else {
        creationId = (
          await callJson<{ id: string }>("Instagram", `${GRAPH}/${c.igUserId}/media`, {
            token,
            bearer: false,
            body: igContainerBody(req),
          })
        ).id;
      }
      if (req.kind === "reel") await this.waitForContainer(creationId, token);
      const published = await callJson<{ id: string }>("Instagram", `${GRAPH}/${c.igUserId}/media_publish`, {
        token,
        bearer: false,
        body: { creation_id: creationId },
      });
      return { externalId: published.id };
    }
    if (req.channel === "facebook") {
      if (req.kind === "reel") {
        const v = await callJson<{ id: string }>("Facebook", `${GRAPH}/${c.pageId}/videos`, {
          token,
          bearer: false,
          body: { file_url: req.mediaUrls[0], description: req.caption },
        });
        return { externalId: v.id };
      }
      const p = await callJson<{ id: string; post_id?: string }>("Facebook", `${GRAPH}/${c.pageId}/photos`, {
        token,
        bearer: false,
        body: { url: req.mediaUrls[0], message: req.caption },
      });
      return { externalId: p.post_id ?? p.id };
    }
    throw new Error(`MetaGraphPublisher cannot publish to ${req.channel}`);
  }

  private async waitForContainer(id: string, token: string) {
    for (let i = 0; i < 30; i++) {
      const s = await callJson<{ status_code?: string }>("Instagram", `${GRAPH}/${id}?fields=status_code`, {
        token,
        bearer: false,
      });
      if (s.status_code === "FINISHED") return;
      if (s.status_code === "ERROR") throw new Error("Instagram could not process the video.");
      await new Promise((r) => setTimeout(r, 5000));
    }
    throw new Error("Instagram took too long to process the video.");
  }

  async getMetrics(req: MetricsRequest): Promise<PostStats> {
    const c = this.need();
    const token = c.pageAccessToken;
    if (req.channel === "instagram") {
      const r = await callJson<{ data: { name: string; values: { value: number }[] }[] }>(
        "Instagram",
        `${GRAPH}/${req.externalId}/insights?metric=reach,likes,comments,saved,shares`,
        { token, bearer: false },
      );
      const v = (n: string) => r.data.find((d) => d.name === n)?.values[0]?.value ?? 0;
      return { reach: v("reach"), likes: v("likes"), comments: v("comments"), saves: v("saved"), shares: v("shares") };
    }
    const r = await callJson<{
      insights?: { data: { values: { value: number }[] }[] };
      reactions?: { summary: { total_count: number } };
      comments?: { summary: { total_count: number } };
      shares?: { count: number };
    }>(
      "Facebook",
      `${GRAPH}/${req.externalId}?fields=insights.metric(post_impressions_unique),reactions.summary(true),comments.summary(true),shares`,
      { token, bearer: false },
    );
    return {
      reach: r.insights?.data[0]?.values[0]?.value ?? 0,
      likes: r.reactions?.summary.total_count ?? 0,
      comments: r.comments?.summary.total_count ?? 0,
      saves: 0, // Facebook does not expose saves for Page posts
      shares: r.shares?.count ?? 0,
    };
  }
}
