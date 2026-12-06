import { beforeEach, describe, expect, it } from "vitest";
import { promises as fs } from "fs";
import path from "path";
import sharp from "sharp";
import { createDemoUser, useTempDb } from "@/test/fixtures";
import { getAutopilot, updateAutopilot } from "@/lib/store/autopilot";
import { addCampaign } from "@/lib/store/core";
import { resolveTask, runTool } from "../context";
import { TOOL } from "../contract";
import { ingestUpload } from "@/lib/media/ingest";
import { mediaPath } from "@/lib/media/storage";
import { ffmpeg, hasFfmpeg, probeVideo } from "@/lib/media/ffmpeg";
import { planReel } from "@/lib/media/reel";
import type { UploadMediaPayload } from "@/lib/types/content";

async function setup() {
  const user = await createDemoUser();
  const campaign = await updateAutopilot(user.id, (s) =>
    addCampaign(s, {
      name: "Diwali Gift Box ₹599",
      occasion: "Diwali",
      startDate: "2026-10-20",
      endDate: "2026-11-08",
      status: "active",
      angle: "Homemade masala gift box for family",
      offer: "Diwali Gift Box ₹599",
    }),
  );
  return { user, campaign };
}

async function testPhoto(w = 1600, h = 1200) {
  return sharp({ create: { width: w, height: h, channels: 3, background: { r: 200, g: 120, b: 40 } } })
    .jpeg()
    .toBuffer();
}

async function addUpload(userId: string, data: Buffer, name: string, mime: string, taskId?: string) {
  const res = await ingestUpload({ userId, data, originalName: name, mimeType: mime, uploadedAt: new Date().toISOString(), taskId });
  if (!res.ok) throw new Error(res.error);
  await updateAutopilot(userId, (s) => {
    s.content.media.unshift(res.asset);
  });
  return res.asset;
}

const ffmpegAvailable = await hasFfmpeg();

async function testClip(dir: string, name: string, color: string, seconds = 6) {
  const file = path.join(dir, name);
  const r = await ffmpeg([
    "-f", "lavfi", "-i", `color=c=${color}:s=360x640:d=${seconds}:r=24`,
    "-c:v", "libx264", "-pix_fmt", "yuv420p", file,
  ]);
  if (r.code !== 0) throw new Error(r.stderr);
  return fs.readFile(file);
}

describe("content module", () => {
  let dir: string;
  beforeEach(() => {
    dir = useTempDb();
  });

  it("request_media creates an upload_media task with a shot list", async () => {
    const { user, campaign } = await setup();
    const res = await runTool(user.id, TOOL.requestMedia, { campaignId: campaign.id });
    expect(res.ok).toBe(true);

    const s = await getAutopilot(user.id);
    const task = s.core.tasks.find((t) => t.type === "upload_media");
    expect(task?.status).toBe("pending");
    const payload = task!.payload as UploadMediaPayload;
    expect(payload.campaignId).toBe(campaign.id);
    expect(payload.shots.filter((x) => x.kind === "photo")).toHaveLength(4);
    expect(payload.shots.filter((x) => x.kind === "clip")).toHaveLength(3);
    expect(payload.shots.some((x) => /diyas/.test(x.label))).toBe(true);
    expect(s.core.activity.some((a) => a.href === "/content")).toBe(true);

    // Asking twice doesn't duplicate the task.
    await runTool(user.id, TOOL.requestMedia, { campaignId: campaign.id });
    const s2 = await getAutopilot(user.id);
    expect(s2.core.tasks.filter((t) => t.type === "upload_media")).toHaveLength(1);
  });

  it("request_media fails gracefully without a campaign", async () => {
    const user = await createDemoUser();
    const res = await runTool(user.id, TOOL.requestMedia, {});
    expect(res.ok).toBe(false);
  });

  it("create_post_from_photo makes a 1080x1350 branded image and a draft post", async () => {
    const { user, campaign } = await setup();
    const photo = await addUpload(user.id, await testPhoto(), "box.jpg", "image/jpeg");
    expect(photo.width).toBe(1600);

    const res = await runTool(user.id, TOOL.createPostFromPhoto, { mediaId: photo.id, campaignId: campaign.id });
    expect(res.ok, res.summary).toBe(true);

    const s = await getAutopilot(user.id);
    const post = s.core.posts[0];
    expect(post.status).toBe("draft");
    expect(post.kind).toBe("photo");
    expect(post.campaignId).toBe(campaign.id);
    expect(post.caption).toContain("₹599");
    expect(post.hashtags.length).toBeGreaterThan(3);

    const out = s.content.media.find((m) => m.id === post.mediaIds[0])!;
    expect(out.kind).toBe("image_out");
    expect(out.sourceIds).toEqual([photo.id]);
    expect(out.postId).toBe(post.id);
    const meta = await sharp(mediaPath(user.id, out.fileName)).metadata();
    expect([meta.width, meta.height]).toEqual([1080, 1350]);
  });

  it("rejects unsupported uploads and keeps files inside the user folder", async () => {
    const user = await createDemoUser();
    const bad = await ingestUpload({
      userId: user.id,
      data: Buffer.from("hello"),
      originalName: "notes.txt",
      mimeType: "text/plain",
      uploadedAt: new Date().toISOString(),
    });
    expect(bad.ok).toBe(false);
    expect(() => mediaPath(user.id, "../db.json")).toThrow();
    expect(() => mediaPath("../x", "a.jpg")).toThrow();
  });

  it("plans reel overlays only from campaign facts", () => {
    const plan = planReel(
      [{ file: "a", durationSec: 8 }, { file: "b", durationSec: 2 }, { file: "c", durationSec: 6 }],
      { title: "Diwali Gift Box ₹599", offer: "Diwali Gift Box ₹599", price: "₹599", product: "masala", city: "Ludhiana" },
    );
    expect(plan.items.map((i) => i.text)).toEqual(["Diwali Gift Box ₹599", undefined, "Order on WhatsApp"]);
    expect(plan.items[1].duration).toBe(2);
    expect(plan.totalSec).toBeGreaterThan(8);
  });

  it.skipIf(!ffmpegAvailable)("edit_reel_from_clips makes a 1080x1920 Reel draft", async () => {
    const { user, campaign } = await setup();
    const a = await addUpload(user.id, await testClip(dir, "a.mp4", "orange"), "pour.mp4", "video/mp4");
    const b = await addUpload(user.id, await testClip(dir, "b.mp4", "brown", 4), "seal.mp4", "video/mp4");
    expect(a.durationSec).toBeCloseTo(6, 0);

    const res = await runTool(user.id, TOOL.editReelFromClips, { mediaIds: [a.id, b.id], campaignId: campaign.id });
    expect(res.ok, res.summary).toBe(true);

    const s = await getAutopilot(user.id);
    const post = s.core.posts[0];
    expect(post.kind).toBe("reel");
    expect(post.status).toBe("draft");
    const out = s.content.media.find((m) => m.id === post.mediaIds[0])!;
    expect(out.kind).toBe("reel_out");
    const info = await probeVideo(mediaPath(user.id, out.fileName));
    expect([info.width, info.height]).toEqual([1080, 1920]);
    expect(info.durationSec!).toBeGreaterThan(6);
    expect(info.durationSec!).toBeLessThan(12);
  }, 120_000);

  it("finishing the upload task turns uploads into draft posts", async () => {
    const { user, campaign } = await setup();
    const req = await runTool(user.id, TOOL.requestMedia, { campaignId: campaign.id });
    const taskId = (req.data as { taskId: string }).taskId;
    await addUpload(user.id, await testPhoto(), "1.jpg", "image/jpeg", taskId);
    await addUpload(user.id, await testPhoto(1000, 1400), "2.jpg", "image/jpeg", taskId);
    if (ffmpegAvailable) {
      await addUpload(user.id, await testClip(dir, "c.mp4", "red", 3), "c.mp4", "video/mp4", taskId);
    }

    const res = await resolveTask(user.id, taskId, "approved");
    expect(res.ok, res.summary).toBe(true);
    const s = await getAutopilot(user.id);
    expect(s.core.posts.filter((p) => p.kind === "photo")).toHaveLength(2);
    expect(s.core.posts.filter((p) => p.kind === "reel")).toHaveLength(ffmpegAvailable ? 1 : 0);
    expect(s.core.tasks.find((t) => t.id === taskId)?.status).toBe("approved");
  }, 120_000);

  it("finishing with no uploads asks again", async () => {
    const { user, campaign } = await setup();
    const req = await runTool(user.id, TOOL.requestMedia, { campaignId: campaign.id });
    const res = await resolveTask(user.id, (req.data as { taskId: string }).taskId, "approved");
    expect(res.ok).toBe(false);
    const s = await getAutopilot(user.id);
    expect(s.core.tasks.filter((t) => t.type === "upload_media" && t.status === "pending")).toHaveLength(1);
  });
});
