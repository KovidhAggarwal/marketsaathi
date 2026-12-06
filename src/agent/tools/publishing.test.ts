import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDemoUser, useTempDb } from "@/test/fixtures";
import { getAutopilot, updateAutopilot } from "@/lib/store/autopilot";
import { addPost } from "@/lib/store/core";
import type { Post } from "@/lib/types/core";
import { resolveTask, runTool } from "../context";
import { planSlots } from "./publishing";
import { istDayKey } from "@/connectors/ist";
import { simulatedPostStats } from "@/connectors/simulated";

// 10:00 IST, Mon 20 Oct 2025 (Diwali build-up)
const T0 = new Date("2025-10-20T04:30:00.000Z");

function istHour(iso: string) {
  const d = new Date(new Date(iso).getTime() + 330 * 60_000);
  return d.getUTCHours() + d.getUTCMinutes() / 60;
}

async function seedDrafts(userId: string, n: number, extra: Partial<Post> = {}) {
  return updateAutopilot(userId, (s) =>
    Array.from({ length: n }, (_, i) =>
      addPost(s, {
        channels: ["instagram", "facebook"],
        kind: i % 2 ? "reel" : "photo",
        caption: `Diwali Gift Box ₹599 post ${i + 1}\nGhar jaisa swaad 🪔`,
        hashtags: ["diwali", "ludhiana"],
        mediaIds: [`m${i}`],
        status: "draft",
        ...extra,
      }).id,
    ),
  );
}

describe("planSlots", () => {
  it("puts posts in 7–9 pm IST, one per day, skipping taken days", () => {
    const posts = [
      { id: "a", kind: "photo" as const },
      { id: "b", kind: "reel" as const },
      { id: "c", kind: "carousel" as const },
    ];
    const today = istDayKey(T0);
    const slots = planSlots(posts, new Set(["2025-10-21"]), T0);
    const days = [...slots.values()].map((s) => istDayKey(new Date(s)));
    expect(days).toEqual([today, "2025-10-22", "2025-10-23"]);
    for (const s of slots.values()) {
      expect(istHour(s)).toBeGreaterThanOrEqual(19);
      expect(istHour(s)).toBeLessThanOrEqual(21);
    }
  });

  it("starts tomorrow when tonight's slot is less than an hour away", () => {
    const late = new Date("2025-10-20T13:45:00.000Z"); // 19:15 IST
    const slots = planSlots([{ id: "a", kind: "photo" }], new Set(), late);
    expect(istDayKey(new Date(slots.get("a")!))).toBe("2025-10-21");
  });
});

describe("publishing tools", () => {
  beforeEach(() => {
    useTempDb();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(T0);
  });
  afterEach(() => vi.useRealTimers());

  it("approve_all: schedule_posts creates one approve_post task per draft, no duplicates", async () => {
    const user = await createDemoUser();
    const ids = await seedDrafts(user.id, 3);
    const res = await runTool(user.id, "schedule_posts");
    expect(res.ok).toBe(true);
    let s = await getAutopilot(user.id);
    const posts = ids.map((id) => s.core.posts.find((p) => p.id === id)!);
    expect(posts.every((p) => p.status === "awaiting_approval" && p.scheduledFor)).toBe(true);
    expect(new Set(posts.map((p) => istDayKey(new Date(p.scheduledFor!)))).size).toBe(3);
    expect(s.core.tasks.filter((t) => t.type === "approve_post")).toHaveLength(3);
    expect(s.core.activity.some((a) => a.href === "/publishing")).toBe(true);

    await runTool(user.id, "schedule_posts");
    s = await getAutopilot(user.id);
    expect(s.core.tasks.filter((t) => t.type === "approve_post")).toHaveLength(3);
  });

  it("auto_posts: schedules directly without tasks, ignores Google updates", async () => {
    const user = await createDemoUser();
    await updateAutopilot(user.id, (s) => {
      s.core.settings.mode = "auto_posts";
    });
    await seedDrafts(user.id, 2);
    const [gbp] = await seedDrafts(user.id, 1, { kind: "gbp_update", channels: ["google"] });
    await runTool(user.id, "schedule_posts");
    const s = await getAutopilot(user.id);
    expect(s.core.posts.filter((p) => p.status === "scheduled")).toHaveLength(2);
    expect(s.core.posts.find((p) => p.id === gbp)!.status).toBe("draft");
    expect(s.core.tasks).toHaveLength(0);
  });

  it("approve_post: approved -> scheduled, rejected -> rejected, note -> draft kept aside", async () => {
    const user = await createDemoUser();
    const [a, b, c] = await seedDrafts(user.id, 3);
    await runTool(user.id, "schedule_posts");
    let s = await getAutopilot(user.id);
    const task = (id: string) => s.core.tasks.find((t) => t.payload.postId === id)!.id;
    await resolveTask(user.id, task(a), "approved");
    await resolveTask(user.id, task(b), "rejected");
    await resolveTask(user.id, task(c), "approved", { ownerNote: "Use the red box photo instead" });
    s = await getAutopilot(user.id);
    const st = (id: string) => s.core.posts.find((p) => p.id === id)!.status;
    expect(st(a)).toBe("scheduled");
    expect(st(b)).toBe("rejected");
    expect(st(c)).toBe("draft");
    expect(s.publishing.postNotes![0]).toMatchObject({ postId: c, open: true });

    // The draft with an open note is not re-proposed.
    await runTool(user.id, "schedule_posts");
    s = await getAutopilot(user.id);
    expect(s.core.tasks.filter((t) => t.status === "pending")).toHaveLength(0);
  });

  it("publish_due_posts publishes only due posts, with external ids per channel", async () => {
    const user = await createDemoUser();
    await updateAutopilot(user.id, (s) => {
      s.core.settings.mode = "full_auto";
    });
    const ids = await seedDrafts(user.id, 2);
    await runTool(user.id, "schedule_posts");

    // Before 7 pm nothing is due.
    expect((await runTool(user.id, "publish_due_posts")).summary).toMatch(/No posts due/);

    vi.setSystemTime(new Date("2025-10-20T15:00:00.000Z")); // 20:30 IST day 1
    const res = await runTool(user.id, "publish_due_posts");
    expect(res.ok).toBe(true);
    const s = await getAutopilot(user.id);
    const first = s.core.posts.find((p) => p.id === ids[0])!;
    const second = s.core.posts.find((p) => p.id === ids[1])!;
    expect(first.status).toBe("published");
    expect(first.externalIds?.instagram).toMatch(/^sim_ig_/);
    expect(first.externalIds?.facebook).toMatch(/^sim_fb_/);
    expect(second.status).toBe("scheduled");
    expect(s.core.activity[0].href).toBe(`/publishing#post-${first.id}`);
    expect(s.core.activity[0].title).toMatch(/Posted your photo post on Instagram & Facebook/);
  });

  it("collect_metrics grows numbers over time at Indian small-business scale", async () => {
    const user = await createDemoUser();
    await updateAutopilot(user.id, (s) => {
      s.core.settings.mode = "full_auto";
    });
    const [id] = await seedDrafts(user.id, 1);
    await runTool(user.id, "schedule_posts");
    vi.setSystemTime(new Date("2025-10-20T15:00:00.000Z"));
    await runTool(user.id, "publish_due_posts");

    vi.setSystemTime(new Date("2025-10-21T04:30:00.000Z")); // next morning
    await runTool(user.id, "collect_metrics");
    const m1 = (await getAutopilot(user.id)).core.posts.find((p) => p.id === id)!.metrics!;
    vi.setSystemTime(new Date("2025-10-24T04:30:00.000Z"));
    await runTool(user.id, "collect_metrics");
    const m2 = (await getAutopilot(user.id)).core.posts.find((p) => p.id === id)!.metrics!;

    expect(m1.reach).toBeGreaterThan(0);
    expect(m2.reach).toBeGreaterThan(m1.reach);
    expect(m2.likes).toBeGreaterThanOrEqual(m1.likes);
    expect(m2.reach).toBeLessThan(10_000); // photo on IG+FB for a small local brand
    expect(m2.likes).toBeLessThan(m2.reach * 0.1);
  });

  it("simulated metrics are deterministic and monotonic", () => {
    const base = { externalId: "sim_ig_1", channel: "instagram" as const, kind: "reel" as const, publishedAt: T0.toISOString() };
    let prev = -1;
    for (const h of [1, 6, 24, 72, 240]) {
      const a = simulatedPostStats({ ...base, now: new Date(T0.getTime() + h * 3_600_000) });
      const b = simulatedPostStats({ ...base, now: new Date(T0.getTime() + h * 3_600_000) });
      expect(a).toEqual(b);
      expect(a.reach).toBeGreaterThan(prev);
      prev = a.reach;
    }
    expect(prev).toBeGreaterThanOrEqual(2_500);
    expect(prev).toBeLessThanOrEqual(18_000);
  });
});
