import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { createDemoUser, useTempDb } from "@/test/fixtures";
import { rows } from "@/lib/db";
import { queueStats } from "@/lib/jobs/queue";
import { getAutopilot, updateAutopilot } from "@/lib/store/autopilot";
import { agentNow } from "@/lib/store/core";
import type { Post } from "@/lib/types/core";
import { Worker } from "./worker";
import { clockTick } from "./clock";
import { composePost, fanOutDue, retryChannel } from "./composer";
import { channelChecks, defaultCaption, whatsappCost } from "@/lib/publishing/composer-rules";

const quiet = () => undefined;
const publishWorker = () => new Worker({ pools: { publish: 1 }, clock: false, log: quiet });

async function withMedia(userId: string) {
  await updateAutopilot(userId, (s) => {
    const at = new Date().toISOString();
    s.content.media.unshift(
      { id: "img1", kind: "image_out", fileName: "a.jpg", mimeType: "image/jpeg", uploadedAt: at, width: 1080, height: 1350 },
      { id: "png1", kind: "photo", fileName: "b.png", mimeType: "image/png", uploadedAt: at, width: 1080, height: 1080 },
      { id: "vid1", kind: "reel_out", fileName: "r.mp4", mimeType: "video/mp4", uploadedAt: at, width: 1080, height: 1920, durationSec: 20 },
    );
  });
}

const post = async (userId: string, id: string) => (await getAutopilot(userId)).core.posts.find((p) => p.id === id) as Post;

/** "YYYY-MM-DDTHH:MM" in IST, like <input type="datetime-local"> sends. */
const istLocal = (d: Date) => new Date(d.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 16);

describe("composer rules", () => {
  it("tailors the caption per channel", () => {
    const cap = "Naya Diwali stock aa gaya! #sale bhi hai";
    const tags = Array.from({ length: 35 }, (_, i) => `tag${i}`);
    const ig = defaultCaption("instagram", cap, tags);
    expect(ig.match(/#tag/g)!.length).toBe(30);
    expect(defaultCaption("facebook", cap, tags).match(/#tag/g)!.length).toBe(3);
    const g = defaultCaption("google", cap, tags);
    expect(g).not.toContain("#");
    expect(defaultCaption("google", "x ".repeat(2000), []).length).toBeLessThanOrEqual(1500);
  });

  it("blocks what a platform would reject", () => {
    const jpg = { id: "a", kind: "image_out", mimeType: "image/jpeg", width: 1080, height: 1350 };
    const png = { ...jpg, id: "b", mimeType: "image/png" };
    const wide = { ...jpg, id: "c", width: 3000, height: 1000 };
    const vid = { id: "v", kind: "reel_out", mimeType: "video/mp4", width: 1080, height: 1920 };
    const err = (c: Parameters<typeof channelChecks>[0], i: Parameters<typeof channelChecks>[1]) =>
      channelChecks(c, i).filter((x) => x.level === "error").map((x) => x.text);

    expect(err("instagram", { kind: "photo", caption: "hi", media: [jpg] })).toEqual([]);
    expect(err("instagram", { kind: "photo", caption: "hi", media: [png] })[0]).toMatch(/JPEG/);
    expect(err("instagram", { kind: "photo", caption: "hi", media: [wide] })[0]).toMatch(/4:5/);
    expect(err("instagram", { kind: "photo", caption: "#a ".repeat(31), media: [jpg] })[0]).toMatch(/30 hashtags/);
    expect(err("instagram", { kind: "photo", caption: "hi", media: [jpg], igPostedToday: 100 })[0]).toMatch(/100/);
    expect(err("google", { kind: "reel", caption: "hi", media: [vid] })[0]).toMatch(/single photo/);
    expect(err("facebook", { kind: "reel", caption: "hi", media: [jpg] })[0]).toMatch(/one video/);
    expect(err("instagram", { kind: "carousel", caption: "hi", media: [jpg] })[0]).toMatch(/at least 2/);
    expect(whatsappCost(50).text).toContain("₹43.16");
  });
});

describe("one-click composer", () => {
  beforeEach(() => {
    useTempDb();
    process.env.DAILY_AUTORUN = "0";
  });
  afterEach(() => {
    delete process.env.SIM_PUBLISH_FAIL;
    delete process.env.DAILY_AUTORUN;
  });

  it("posts once to three channels as three jobs with three statuses, without approval", async () => {
    const u = await createDemoUser();
    await withMedia(u.id);
    // Even in approve-all mode, the owner's own post goes straight out.
    await updateAutopilot(u.id, (s) => void (s.core.settings.mode = "approve_all"));
    const r = await composePost(u.id, { kind: "photo", caption: "Diwali gift boxes are here!", hashtags: ["diwali", "jaipur"], mediaIds: ["img1"], channels: ["facebook", "instagram", "google"], when: { mode: "now" } });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    let p = await post(u.id, r.postId);
    expect(p.origin).toBe("owner");
    expect(Object.values(p.channelPublish!).map((c) => c!.status)).toEqual(["queued", "queued", "queued"]);
    const keys = await rows<{ idempotency_key: string }>(sql`SELECT idempotency_key FROM jobs WHERE type = 'publish' ORDER BY id`);
    expect(keys.map((k) => k.idempotency_key)).toEqual(["facebook", "instagram", "google"].map((c) => `publish:${r.postId}:${c}:now`));

    expect(await publishWorker().drain()).toBe(3);
    p = await post(u.id, r.postId);
    expect(p.status).toBe("published");
    for (const c of ["facebook", "instagram", "google"] as const) {
      expect(p.channelPublish![c]).toMatchObject({ status: "posted" });
      expect(p.externalIds![c]).toMatch(/^sim_/);
    }
    const s = await getAutopilot(u.id);
    expect(s.core.tasks.filter((t) => t.type === "approve_post")).toHaveLength(0);
    const feed = s.core.activity.map((a) => a.title);
    expect(feed).toEqual(expect.arrayContaining(["Posted on Facebook Page", "Posted on Instagram", "Posted on Google Business Profile"]));
    // Running the agent's publisher afterwards does not post it again.
    expect(await fanOutDue(u.id)).toBe(0);
  });

  it("schedules for later and the clock publishes it when the time comes", async () => {
    const u = await createDemoUser();
    await withMedia(u.id);
    const now = agentNow(await getAutopilot(u.id));
    const r = await composePost(u.id, { kind: "reel", caption: "Packing 100 gift boxes ⚡", mediaIds: ["vid1"], channels: ["facebook", "instagram"], when: { mode: "schedule", at: istLocal(new Date(now.getTime() + 3 * 3_600_000)) } });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect((await post(u.id, r.postId)).channelPublish!.instagram!.status).toBe("scheduled");

    await clockTick("test");
    await publishWorker().drain(); // nothing due yet (may run the daily token check)
    expect((await post(u.id, r.postId)).status).toBe("scheduled");

    await updateAutopilot(u.id, (s) => void (s.core.clockOffsetDays = 1)); // demo clock jumps a day
    await clockTick("test");
    await publishWorker().drain();
    const p = await post(u.id, r.postId);
    expect(p.status).toBe("published");
    expect(p.channelPublish!.facebook!.status).toBe("posted");
    expect(p.channelPublish!.instagram!.status).toBe("posted");
  });

  it("retries a failing channel with backoff, dead-letters it, and Retry posts only that channel", async () => {
    const u = await createDemoUser();
    await withMedia(u.id);
    process.env.SIM_PUBLISH_FAIL = "google";
    const r = await composePost(u.id, { kind: "photo", caption: "Open till 10 pm today", mediaIds: ["img1"], channels: ["facebook", "google"], when: { mode: "now" } });
    if (!r.ok) throw new Error(r.error);
    const w = publishWorker();
    await w.drain();
    let p = await post(u.id, r.postId);
    expect(p.channelPublish!.facebook!.status).toBe("posted");
    expect(p.channelPublish!.google).toMatchObject({ status: "retrying", attempts: 1 });
    for (let i = 0; i < 3; i++) {
      await rows(sql`UPDATE jobs SET run_at = now() WHERE state = 'queued' RETURNING id`);
      await w.drain();
    }
    p = await post(u.id, r.postId);
    expect(p.channelPublish!.google).toMatchObject({ status: "failed", attempts: 4 });
    expect(p.status).toBe("published"); // Facebook worked
    expect(await queueStats()).toMatchObject({ dead: 1 });

    delete process.env.SIM_PUBLISH_FAIL;
    expect(await retryChannel(u.id, r.postId, "google")).toBe(true);
    expect(await retryChannel(u.id, r.postId, "facebook")).toBe(false); // not failed
    await w.drain();
    p = await post(u.id, r.postId);
    expect(p.channelPublish!.google!.status).toBe("posted");
    expect(p.channelPublish!.facebook!.externalId).toBe(p.externalIds!.facebook); // not re-posted
  });

  it("sends WhatsApp as a broadcast to opted-in customers, and rejects what a channel can't take", async () => {
    const u = await createDemoUser();
    await withMedia(u.id);
    const bad = await composePost(u.id, { kind: "photo", caption: "hi", mediaIds: ["png1"], channels: ["instagram"], when: { mode: "now" } });
    expect(bad).toMatchObject({ ok: false, error: expect.stringMatching(/^Instagram: .*JPEG/) });
    const past = await composePost(u.id, { kind: "photo", caption: "hi", mediaIds: ["img1"], channels: ["facebook"], when: { mode: "schedule", at: "2020-01-01T10:00" } });
    expect(past).toMatchObject({ ok: false });

    const r = await composePost(u.id, { kind: "photo", caption: "Diwali offer: 20% off gift boxes", mediaIds: ["img1"], channels: ["whatsapp"], when: { mode: "now" } });
    if (!r.ok) throw new Error(r.error);
    await publishWorker().drain();
    const s = await getAutopilot(u.id);
    const p = s.core.posts.find((x) => x.id === r.postId)!;
    expect(p.channelPublish!.whatsapp!.status).toBe("posted");
    const sent = p.channelPublish!.whatsapp!.sent!;
    expect(sent).toBeGreaterThan(0);
    expect(sent).toBe(s.crm.contacts.filter((c) => c.optedIn).length);
    expect(s.crm.broadcasts[0]).toMatchObject({ status: "sent", text: "Diwali offer: 20% off gift boxes" });
  });
});
