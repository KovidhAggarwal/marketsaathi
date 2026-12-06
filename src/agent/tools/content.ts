import { z } from "zod";
import { TOOL, type AgentContext, type AgentTool, type ApprovalHandler, type ModuleExports } from "../contract";
import { activeCampaign, addPost, createTask, logActivity, pendingTasks } from "@/lib/store/core";
import type { Campaign } from "@/lib/types/core";
import type { MediaAsset, UploadMediaPayload } from "@/lib/types/content";
import { brandLook, campaignFacts } from "@/lib/media/brand";
import { buildShotList } from "@/lib/media/shotlist";
import { writeCaption } from "@/lib/media/captions";
import { renderPostImage } from "@/lib/media/render";
import { editReel } from "@/lib/media/reel";
import { hasFfmpeg } from "@/lib/media/ffmpeg";
import { ensureUserDir, mediaPath, newMediaFile } from "@/lib/media/storage";
import { storage } from "@/lib/storage";
import { findMedia, uploadsForTask } from "@/lib/media/library";

// MODULE: content. Owned by the "content" session (see docs/ARCHITECTURE.md).
// Turns the owner's REAL photos and clips into branded posts and an edited Reel.

const HREF = "/content";

function findCampaign(ctx: AgentContext, id?: string): Campaign | undefined {
  const cs = ctx.state.core.campaigns;
  return (id && cs.find((c) => c.id === id)) || activeCampaign(ctx.state);
}

// ---------------------------------------------------------------- request_media

const requestMediaInput = z.object({ campaignId: z.string().optional() });

const requestMedia: AgentTool<typeof requestMediaInput> = {
  name: TOOL.requestMedia,
  module: "content",
  description:
    "Ask the owner to upload real photos and short video clips for a campaign. Creates an upload_media task with an exact shot list (4 photos + 3 clips). Call when a campaign becomes active and has no media yet.",
  input: requestMediaInput,
  async run(ctx, input) {
    const campaign = findCampaign(ctx, input.campaignId);
    if (!campaign) return { ok: false, summary: "No active campaign to ask photos for." };

    const existing = pendingTasks(ctx.state, "upload_media").find(
      (t) => (t.payload as Partial<UploadMediaPayload>).campaignId === campaign.id,
    );
    if (existing) {
      return { ok: true, summary: `Already waiting for photos for "${campaign.name}".`, data: { taskId: existing.id } };
    }

    const shots = buildShotList(campaignFacts(ctx.user, campaign));
    const photos = shots.filter((s) => s.kind === "photo").length;
    const clips = shots.length - photos;
    const payload: UploadMediaPayload = { campaignId: campaign.id, shots };

    const task = await ctx.update((s) => {
      logActivity(s, {
        kind: "content",
        status: "done",
        title: `Made a shot list for "${campaign.name}": ${photos} photos + ${clips} short clips`,
        href: HREF,
      });
      return createTask(
        s,
        {
          type: "upload_media",
          title: `Send ${photos} photos + ${clips} clips for ${campaign.name}`,
          description: `Shoot these on your phone (real photos work best; we never fake footage). Upload them on the Content page and tap "Done uploading". I'll turn them into branded posts and a Reel.`,
          payload,
        },
        { kind: "content", title: `Waiting for your photos and clips for "${campaign.name}"`, href: HREF },
      );
    });
    return {
      ok: true,
      summary: `Asked the owner for ${photos} photos and ${clips} clips for "${campaign.name}".`,
      data: { taskId: task.id, shots },
    };
  },
};

// ---------------------------------------------------------------- create_post_from_photo

const createPostInput = z.object({ mediaId: z.string(), campaignId: z.string().optional() });

const createPostFromPhoto: AgentTool<typeof createPostInput> = {
  name: TOOL.createPostFromPhoto,
  module: "content",
  description:
    "Turn one of the owner's uploaded photos into a branded 1080x1350 post image (brand name, offer strip) with a caption and hashtags. Creates a draft Post.",
  input: createPostInput,
  async run(ctx, input) {
    const photo = findMedia(ctx.state, input.mediaId);
    if (!photo || photo.kind !== "photo") return { ok: false, summary: `Photo ${input.mediaId} not found.` };
    const campaign = findCampaign(ctx, input.campaignId ?? photo.campaignId);
    const look = brandLook(ctx.user);
    const facts = campaignFacts(ctx.user, campaign);

    // Slow work first, outside update().
    await ensureUserDir(ctx.userId);
    const { id, fileName } = newMediaFile("jpg");
    const store = storage();
    const src = await store.fetchToLocal(ctx.userId, photo.fileName);
    const img = await renderPostImage(src, mediaPath(ctx.userId, fileName), look, facts);
    await store.commit(ctx.userId, fileName, "image/jpeg");
    const variant = ctx.state.content.media.filter((m) => m.kind === "image_out" && m.campaignId === campaign?.id).length;
    const cap = await writeCaption({
      mode: ctx.mode,
      kind: "photo",
      brand: look.name,
      facts,
      variant,
      language: ctx.user.onboarding.language,
    });

    const post = await ctx.update((s) => {
      const p = addPost(s, {
        campaignId: campaign?.id,
        channels: ["instagram", "facebook"],
        kind: "photo",
        caption: cap.caption,
        hashtags: cap.hashtags,
        mediaIds: [id],
        status: "draft",
      });
      const out: MediaAsset = {
        id,
        kind: "image_out",
        fileName,
        mimeType: "image/jpeg",
        uploadedAt: ctx.now.toISOString(),
        sourceIds: [photo.id],
        width: img.width,
        height: img.height,
        sizeBytes: img.sizeBytes,
        campaignId: campaign?.id,
        postId: p.id,
      };
      s.content.media.unshift(out);
      logActivity(s, {
        kind: "content",
        status: "done",
        title: `Made a ${facts.occasion ? `${facts.occasion} ` : ""}post from your photo`,
        detail: cap.caption.split("\n")[0],
        href: HREF,
      });
      return p;
    });
    return { ok: true, summary: `Made a branded post (draft ${post.id}).`, data: { postId: post.id, mediaId: id } };
  },
};

// ---------------------------------------------------------------- edit_reel_from_clips

const editReelInput = z.object({ mediaIds: z.array(z.string()).min(1), campaignId: z.string().optional() });

const editReelFromClips: AgentTool<typeof editReelInput> = {
  name: TOOL.editReelFromClips,
  module: "content",
  description:
    "Edit the owner's uploaded video clips into a 9:16 Reel (trimmed, crossfaded, offer text from the campaign, brand end card). No AI footage or voice. Creates a draft reel Post.",
  input: editReelInput,
  async run(ctx, input) {
    const clips = input.mediaIds
      .map((id) => findMedia(ctx.state, id))
      .filter((m): m is MediaAsset => !!m && m.kind === "clip");
    if (clips.length === 0) return { ok: false, summary: "No uploaded clips found for the Reel." };
    const campaign = findCampaign(ctx, input.campaignId ?? clips[0].campaignId);

    if (!(await hasFfmpeg())) {
      await ctx.update((s) =>
        logActivity(s, {
          kind: "content",
          status: "failed",
          title: "Couldn't edit your Reel: the video tool isn't set up yet",
          detail: "Your clips are saved. Photo posts still work.",
          href: HREF,
        }),
      );
      return { ok: false, summary: "ffmpeg is not installed; Reel skipped." };
    }

    const look = brandLook(ctx.user);
    const facts = campaignFacts(ctx.user, campaign);
    await ensureUserDir(ctx.userId);
    const { id, fileName } = newMediaFile("mp4");
    const store = storage();
    for (const c of clips) await store.fetchToLocal(ctx.userId, c.fileName);
    const res = await editReel({
      clips: clips.map((c) => ({ file: mediaPath(ctx.userId, c.fileName), durationSec: c.durationSec })),
      output: mediaPath(ctx.userId, fileName),
      look,
      facts,
    });
    if (!res.ok) {
      await ctx.update((s) =>
        logActivity(s, {
          kind: "content",
          status: "failed",
          title: "Couldn't edit your Reel",
          detail: res.error,
          href: HREF,
        }),
      );
      return { ok: false, summary: res.error };
    }

    await store.commit(ctx.userId, fileName, "video/mp4");

    const cap = await writeCaption({
      mode: ctx.mode,
      kind: "reel",
      brand: look.name,
      facts,
      language: ctx.user.onboarding.language,
    });
    const post = await ctx.update((s) => {
      const p = addPost(s, {
        campaignId: campaign?.id,
        channels: ["instagram", "facebook"],
        kind: "reel",
        caption: cap.caption,
        hashtags: cap.hashtags,
        mediaIds: [id],
        status: "draft",
      });
      s.content.media.unshift({
        id,
        kind: "reel_out",
        fileName,
        mimeType: "video/mp4",
        uploadedAt: ctx.now.toISOString(),
        sourceIds: clips.map((c) => c.id),
        width: res.width,
        height: res.height,
        durationSec: res.durationSec,
        sizeBytes: res.sizeBytes,
        campaignId: campaign?.id,
        postId: p.id,
      });
      logActivity(s, {
        kind: "content",
        status: "done",
        title: `Edited a ${Math.round(res.durationSec)}-second Reel from your ${clips.length} clip${clips.length > 1 ? "s" : ""}`,
        href: HREF,
      });
      return p;
    });
    return { ok: true, summary: `Edited a Reel (draft ${post.id}).`, data: { postId: post.id, mediaId: id } };
  },
};

// ---------------------------------------------------------------- upload_media handler

/** Owner tapped "Done uploading" (approved) or "Skip" (rejected) on an upload_media task. */
const onUploadMedia: ApprovalHandler = async (ctx, task) => {
  const payload = task.payload as Partial<UploadMediaPayload>;
  const campaign = findCampaign(ctx, payload.campaignId);

  if (task.status === "rejected") {
    await ctx.update((s) =>
      logActivity(s, {
        kind: "content",
        status: "done",
        title: `Okay, no new photos for ${campaign?.name ?? "this campaign"}. I'll work with what we have.`,
        href: HREF,
      }),
    );
    return { ok: true, summary: "Owner skipped the upload." };
  }

  const { photos, clips } = uploadsForTask(ctx.state, task.id);
  if (photos.length === 0 && clips.length === 0) {
    await ctx.update((s) =>
      logActivity(s, {
        kind: "content",
        status: "waiting",
        title: "I didn't get any photos or clips yet, so I've asked again",
        href: HREF,
      }),
    );
    const again = await ctx.call(TOOL.requestMedia, { campaignId: payload.campaignId });
    return { ok: false, summary: `No uploads on the task. ${again.summary}` };
  }

  const postIds: string[] = [];
  const problems: string[] = [];
  for (const p of photos) {
    const r = await ctx.call(TOOL.createPostFromPhoto, { mediaId: p.id, campaignId: payload.campaignId });
    if (r.ok) postIds.push((r.data as { postId: string }).postId);
    else problems.push(r.summary);
  }
  if (clips.length > 0) {
    const r = await ctx.call(TOOL.editReelFromClips, {
      mediaIds: clips.map((c) => c.id).reverse(), // stored newest-first; edit in upload order
      campaignId: payload.campaignId,
    });
    if (r.ok) postIds.push((r.data as { postId: string }).postId);
    else problems.push(r.summary);
  }

  if (postIds.length === 0) return { ok: false, summary: `Couldn't make any posts. ${problems.join(" ")}` };

  const sched = await ctx.call(TOOL.schedulePosts, { postIds });
  if (!sched.ok) {
    await ctx.update((s) =>
      logActivity(s, {
        kind: "content",
        status: "done",
        title: `${postIds.length} draft post${postIds.length > 1 ? "s are" : " is"} ready for you to see`,
        detail: "Scheduling will start once publishing is switched on.",
        href: HREF,
      }),
    );
  }
  return {
    ok: true,
    summary: `Made ${postIds.length} draft posts from ${photos.length} photos and ${clips.length} clips. ${sched.summary}${problems.length ? ` Issues: ${problems.join(" ")}` : ""}`,
    data: { postIds },
  };
};

export const content: ModuleExports = {
  tools: [requestMedia, createPostFromPhoto, editReelFromClips] as unknown as AgentTool[],
  approvalHandlers: { upload_media: onUploadMedia },
};
