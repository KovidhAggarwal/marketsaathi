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
 *   story:    { media_type: "STORIES", image_url | video_url }  (no caption on stories)
 *   Limit: 100 API-published posts per 24h per IG account (carousel = 1), checked at
 *   /{ig-user-id}/content_publishing_limit. Media must be a public HTTPS URL; JPEG is the only image format.
 *
 * Facebook Page:
 *   photo: POST /{page-id}/photos { url, message } -> { id, post_id }
 *   video: POST /{page-id}/videos { file_url, description } -> { id }
 *   reel:  3-step /{page-id}/video_reels flow (start -> upload by file_url -> finish with description)
 *   story: POST /{page-id}/photo_stories { photo_id } after an unpublished /photos upload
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
export const isVideoUrl = (url: string | undefined) => !!url && /\.(mp4|mov)(\?|$)/i.test(url);

export function igContainerBody(req: PublishRequest): Record<string, unknown> {
  if (req.kind === "story") {
    const url = req.mediaUrls[0];
    return isVideoUrl(url) ? { media_type: "STORIES", video_url: url } : { media_type: "STORIES", image_url: url };
  }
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
      if (req.kind === "reel" || (req.kind === "story" && isVideoUrl(req.mediaUrls[0]))) {
        await this.waitForContainer(creationId, token);
      }
      const published = await callJson<{ id: string }>("Instagram", `${GRAPH}/${c.igUserId}/media_publish`, {
        token,
        bearer: false,
        body: { creation_id: creationId },
      });
      return { externalId: published.id };
    }
    if (req.channel === "facebook") {
      if (req.kind === "reel") return this.publishFacebookReel(c, req);
      if (req.kind === "story") {
        const photo = await callJson<{ id: string }>("Facebook", `${GRAPH}/${c.pageId}/photos`, {
          token,
          bearer: false,
          body: { url: req.mediaUrls[0], published: false },
        });
        const st = await callJson<{ post_id?: string; id?: string }>("Facebook", `${GRAPH}/${c.pageId}/photo_stories`, {
          token,
          bearer: false,
          body: { photo_id: photo.id },
        });
        return { externalId: st.post_id ?? st.id ?? photo.id };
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

  /** Facebook Reels: start an upload session, let Meta pull the file by URL, then publish it. */
  private async publishFacebookReel(c: MetaGraphCredentials, req: PublishRequest): Promise<PublishResult> {
    const token = c.pageAccessToken;
    const start = await callJson<{ video_id: string; upload_url: string }>("Facebook", `${GRAPH}/${c.pageId}/video_reels`, {
      token,
      bearer: false,
      body: { upload_phase: "start" },
    });
    const up = await fetch(start.upload_url, {
      method: "POST",
      headers: { Authorization: `OAuth ${token}`, file_url: req.mediaUrls[0] ?? "" },
    });
    if (!up.ok) throw new Error(`Facebook Reel upload failed (${up.status}).`);
    await callJson("Facebook", `${GRAPH}/${c.pageId}/video_reels`, {
      token,
      bearer: false,
      body: { upload_phase: "finish", video_id: start.video_id, video_state: "PUBLISHED", description: req.caption },
    });
    return { externalId: start.video_id };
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
