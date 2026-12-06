import { z } from "zod";
import type { AgentContext, AgentTool, ApprovalHandler, ModuleExports, ToolResult } from "../contract";
import { TOOL } from "../contract";
import type { AutopilotState } from "@/lib/types/autopilot";
import type { Channel, Post, PostKind } from "@/lib/types/core";
import { createTask, findPost, logActivity, needsApproval, pendingTasks } from "@/lib/store/core";
import { getConnector, type PostStats } from "@/connectors";
import { addIstDays, formatIst, istDayKey, istTime } from "@/connectors/ist";

// MODULE: publishing. Schedules draft posts at good Indian times, publishes them through the
// connector (simulated until platforms approve the app) and keeps their numbers fresh.

/** Channels this module publishes to. Google updates belong to seo; WhatsApp sends belong to crm. */
export const SOCIAL_CHANNELS: Channel[] = ["instagram", "facebook"];

/** Best IST posting time per format: Indian audiences scroll most 7–9 pm. */
export const BEST_SLOT: Record<PostKind, { hour: number; minute: number }> = {
  reel: { hour: 20, minute: 30 },
  photo: { hour: 19, minute: 30 },
  carousel: { hour: 19, minute: 0 },
  story: { hour: 12, minute: 30 }, // lunch-break scroll; stories live 24 h
  gbp_update: { hour: 11, minute: 0 },
};

const CHANNEL_LABEL: Record<Channel, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  google: "Google",
  whatsapp: "WhatsApp",
};

const KIND_LABEL: Record<PostKind, string> = { reel: "Reel", photo: "photo post", carousel: "carousel", story: "story", gbp_update: "Google update" };

export const postHref = (id: string) => `/publishing#post-${id}`;

export function socialChannels(p: Post): Channel[] {
  return p.channels.filter((c) => SOCIAL_CHANNELS.includes(c));
}

export function isSocialPost(p: Post) {
  return p.kind !== "gbp_update" && socialChannels(p).length > 0;
}

export function channelList(p: Post) {
  return socialChannels(p).map((c) => CHANNEL_LABEL[c]).join(" & ");
}

/** Public URL for a media asset (content module serves /api/media/<id>). Meta needs absolute URLs. */
export function mediaUrl(id: string) {
  const base = process.env.PUBLIC_BASE_URL ?? "http://localhost:3000";
  return `${base}/api/media/${id}`;
}

function captionText(p: Post) {
  const tags = p.hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ");
  return tags ? `${p.caption}\n\n${tags}` : p.caption;
}

function shortCaption(p: Post, n = 40) {
  const first = p.caption.split("\n")[0].trim();
  return first.length > n ? `${first.slice(0, n - 1)}…` : first;
}

function hasOpenNote(s: AutopilotState, postId: string) {
  return (s.publishing.postNotes ?? []).some((n) => n.postId === postId && n.open);
}

/**
 * Pick one evening slot per day, starting today if the slot is at least an hour away,
 * skipping days that already have a social post planned. Pure: exported for tests.
 */
export function planSlots(posts: Pick<Post, "id" | "kind">[], takenDays: Set<string>, now: Date): Map<string, string> {
  const out = new Map<string, string>();
  const taken = new Set(takenDays);
  let day = istDayKey(now);
  for (const p of posts) {
    const slot = BEST_SLOT[p.kind];
    for (let guard = 0; guard < 400; guard++) {
      const at = istTime(day, slot.hour, slot.minute);
      if (!taken.has(day) && at.getTime() >= now.getTime() + 60 * 60_000) {
        out.set(p.id, at.toISOString());
        taken.add(day);
        break;
      }
      day = addIstDays(day, 1);
    }
  }
  return out;
}

function plannedDays(s: AutopilotState): Set<string> {
  return new Set(
    s.core.posts
      .filter((p) => isSocialPost(p) && p.scheduledFor && (p.status === "scheduled" || p.status === "awaiting_approval"))
      .map((p) => istDayKey(new Date(p.scheduledFor!))),
  );
}

// ---------------------------------------------------------------- schedule_posts

const scheduleInput = z.object({
  postIds: z.array(z.string()).optional().describe("Only these draft posts. Default: all drafts."),
});

const schedulePosts: AgentTool<typeof scheduleInput> = {
  name: TOOL.schedulePosts,
  module: "publishing",
  description:
    "Give every draft Instagram/Facebook post a good Indian time slot (7–9 pm, one per day). In approve-all mode each post becomes an approve_post task for the owner; otherwise it is scheduled directly.",
  input: scheduleInput,
  async run(ctx, input) {
    return ctx.update((s) => {
      const mode = s.core.settings.mode;
      const ask = needsApproval(mode, "post");
      const alreadyAsked = new Set(pendingTasks(s, "approve_post").map((t) => String(t.payload.postId)));
      const drafts = s.core.posts
        .filter(
          (p) =>
            p.status === "draft" &&
            isSocialPost(p) &&
            !alreadyAsked.has(p.id) &&
            !hasOpenNote(s, p.id) &&
            (!input.postIds || input.postIds.includes(p.id)),
        )
        .reverse() // core keeps posts newest-first; oldest first keeps creation order on ties
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      if (drafts.length === 0) return { ok: true, summary: "No draft posts to schedule." } satisfies ToolResult;

      const slots = planSlots(drafts, plannedDays(s), ctx.now);
      const scheduled: { id: string; at: string }[] = [];
      for (const d of drafts) {
        const post = findPost(s, d.id)!;
        const at = slots.get(post.id);
        if (!at) continue;
        post.scheduledFor = at;
        const when = formatIst(at);
        if (ask) {
          post.status = "awaiting_approval";
          createTask(
            s,
            {
              type: "approve_post",
              title: `Post this ${KIND_LABEL[post.kind]} on ${when}?`,
              description: `${channelList(post)} · "${shortCaption(post, 120)}"`,
              payload: { postId: post.id, scheduledFor: at, mediaIds: post.mediaIds },
            },
            { kind: "post", title: `Your ${KIND_LABEL[post.kind]} for ${when} is waiting for your OK` },
          );
        } else {
          post.status = "scheduled";
        }
        scheduled.push({ id: post.id, at });
      }
      const n = scheduled.length;
      const first = formatIst(scheduled[0].at);
      logActivity(s, {
        kind: "post",
        status: ask ? "waiting" : "done",
        title: ask
          ? `Planned ${n} post${n > 1 ? "s" : ""} for the best evening times. Please approve them`
          : `Scheduled ${n} post${n > 1 ? "s" : ""} for the best evening times`,
        detail: `First one goes out ${first} (IST). People in India scroll most between 7 and 9 pm, so we post one a day then.`,
        href: "/publishing",
      });
      return {
        ok: true,
        summary: `${ask ? "Asked approval for" : "Scheduled"} ${n} post(s), first ${first}.`,
        data: { scheduled, needsApproval: ask },
      } satisfies ToolResult;
    });
  },
};

// ---------------------------------------------------------------- approve_post

const approvePost: ApprovalHandler = async (ctx, task) => {
  const postId = String(task.payload.postId ?? "");
  const note = task.ownerNote?.trim();
  return ctx.update((s) => {
    const post = findPost(s, postId);
    if (!post) return { ok: true, summary: "Saved. That post no longer exists, so there is nothing to change." };
    if (task.status === "rejected") {
      post.status = "rejected";
      logActivity(s, {
        kind: "post",
        status: "done",
        title: `Okay, we won't post "${shortCaption(post)}"`,
        href: postHref(post.id),
        taskId: task.id,
      });
      return { ok: true, summary: "Post rejected." };
    }
    if (note) {
      post.status = "draft";
      s.publishing.postNotes ??= [];
      s.publishing.postNotes.unshift({ postId: post.id, note, at: ctx.now.toISOString(), open: true });
      logActivity(s, {
        kind: "post",
        status: "waiting",
        title: `Noted your change for "${shortCaption(post)}". Kept it as a draft`,
        detail: `You said: "${note}". It won't go out until it's updated or you schedule it from Posts & Ads.`,
        href: postHref(post.id),
        taskId: task.id,
      });
      return { ok: true, summary: `Owner asked for a change: ${note}` };
    }
    post.status = "scheduled";
    if (!post.scheduledFor) post.scheduledFor = ctx.now.toISOString();
    const due = new Date(post.scheduledFor).getTime() <= ctx.now.getTime();
    logActivity(s, {
      kind: "post",
      status: "done",
      title: due
        ? `Approved! "${shortCaption(post)}" will go out shortly`
        : `Approved! "${shortCaption(post)}" goes out ${formatIst(post.scheduledFor)}`,
      href: postHref(post.id),
      taskId: task.id,
    });
    return { ok: true, summary: `Post scheduled for ${post.scheduledFor}.` };
  });
};

// ---------------------------------------------------------------- publish_due_posts

const publishInput = z.object({});

const publishDuePosts: AgentTool<typeof publishInput> = {
  name: TOOL.publishDuePosts,
  module: "publishing",
  description: "Publish every scheduled post whose time has come (simulated until Instagram/Facebook are really connected).",
  input: publishInput,
  async run(ctx) {
    const due = ctx.state.core.posts.filter(
      (p) =>
        p.status === "scheduled" &&
        !p.channelPublish && // composer posts publish one job per channel (src/agent/composer.ts)
        isSocialPost(p) &&
        p.scheduledFor &&
        new Date(p.scheduledFor).getTime() <= ctx.now.getTime(),
    );
    if (due.length === 0) return { ok: true, summary: "No posts due yet." };

    const connector = getConnector(ctx.state, "instagram", ctx.userId);
    // Slow work (network) first, outside update().
    const outcomes: { postId: string; ids: Partial<Record<Channel, string>>; error?: string }[] = [];
    for (const p of due) {
      const ids: Partial<Record<Channel, string>> = {};
      try {
        for (const channel of socialChannels(p)) {
          const r = await connector.publishPost({
            postId: p.id,
            channel,
            kind: p.kind,
            caption: captionText(p),
            mediaUrls: p.mediaIds.map(mediaUrl),
          });
          ids[channel] = r.externalId;
        }
        outcomes.push({ postId: p.id, ids });
      } catch (err) {
        outcomes.push({ postId: p.id, ids, error: err instanceof Error ? err.message : String(err) });
      }
    }

    return ctx.update((s) => {
      let published = 0;
      let failed = 0;
      for (const o of outcomes) {
        const post = findPost(s, o.postId);
        if (!post || post.status !== "scheduled") continue; // changed meanwhile
        post.externalIds = { ...post.externalIds, ...o.ids };
        if (o.error) {
          post.status = "failed";
          failed++;
          logActivity(s, {
            kind: "post",
            status: "failed",
            title: `Couldn't post "${shortCaption(post)}"`,
            detail: o.error,
            href: postHref(post.id),
          });
          continue;
        }
        post.status = "published";
        // When the demo clock jumps ahead, record the real slot time so numbers grow realistically.
        const slot = new Date(post.scheduledFor!);
        post.publishedAt = (slot.getTime() < ctx.now.getTime() ? slot : ctx.now).toISOString();
        post.metrics = { reach: 0, likes: 0, comments: 0, saves: 0, shares: 0, updatedAt: ctx.now.toISOString() };
        published++;
        logActivity(s, {
          kind: "post",
          status: "done",
          at: post.publishedAt,
          title: `Posted your ${KIND_LABEL[post.kind]} on ${channelList(post)}`,
          detail: `"${shortCaption(post, 80)}"${connector.simulated ? " (simulated until your accounts are really connected)" : ""}`,
          href: postHref(post.id),
        });
      }
      return {
        ok: failed === 0,
        summary: `Published ${published} post(s)${failed ? `, ${failed} failed` : ""}.`,
        data: { published, failed },
      };
    });
  },
};

// ---------------------------------------------------------------- collect_metrics

const metricsInput = z.object({});

export function engagement(m?: Pick<PostStats, "likes" | "comments" | "saves" | "shares">) {
  if (!m) return 0;
  return m.likes + 2 * m.comments + 3 * m.saves + 3 * m.shares;
}

async function fetchStats(ctx: AgentContext, p: Post): Promise<PostStats | null> {
  const connector = getConnector(ctx.state, "instagram", ctx.userId);
  const total: PostStats = { reach: 0, likes: 0, comments: 0, saves: 0, shares: 0 };
  let any = false;
  for (const [channel, externalId] of Object.entries(p.externalIds ?? {}) as [Channel, string][]) {
    if (!externalId || !SOCIAL_CHANNELS.includes(channel)) continue;
    const m = await connector.getMetrics({ externalId, channel, kind: p.kind, publishedAt: p.publishedAt!, now: ctx.now });
    total.reach += m.reach;
    total.likes += m.likes;
    total.comments += m.comments;
    total.saves += m.saves;
    total.shares += m.shares;
    any = true;
  }
  return any ? total : null;
}

const collectMetrics: AgentTool<typeof metricsInput> = {
  name: TOOL.collectMetrics,
  module: "publishing",
  description: "Refresh reach, likes, comments, saves and shares on every published post.",
  input: metricsInput,
  async run(ctx) {
    const published = ctx.state.core.posts.filter((p) => p.status === "published" && p.publishedAt);
    if (published.length === 0) return { ok: true, summary: "No published posts yet." };
    const fresh = new Map<string, PostStats>();
    for (const p of published) {
      const m = await fetchStats(ctx, p);
      if (m) fresh.set(p.id, m);
    }
    return ctx.update((s) => {
      let grew = 0;
      let reach = 0;
      let best: Post | undefined;
      for (const [id, m] of fresh) {
        const post = findPost(s, id);
        if (!post) continue;
        const before = post.metrics?.reach ?? 0;
        // Numbers never go down (platforms can revise slightly; we keep the max to avoid confusing owners).
        post.metrics = {
          reach: Math.max(m.reach, post.metrics?.reach ?? 0),
          likes: Math.max(m.likes, post.metrics?.likes ?? 0),
          comments: Math.max(m.comments, post.metrics?.comments ?? 0),
          saves: Math.max(m.saves, post.metrics?.saves ?? 0),
          shares: Math.max(m.shares, post.metrics?.shares ?? 0),
          updatedAt: ctx.now.toISOString(),
        };
        if (post.metrics.reach > before) grew++;
        reach += post.metrics.reach;
        if (!best || engagement(post.metrics) > engagement(best.metrics)) best = post;
      }
      if (grew > 0) {
        logActivity(s, {
          kind: "post",
          status: "done",
          title: `Checked your posts: ${reach.toLocaleString("en-IN")} people reached so far`,
          detail: best
            ? `Best so far: "${shortCaption(best)}" with ${best.metrics!.likes.toLocaleString("en-IN")} likes and ${best.metrics!.saves.toLocaleString("en-IN")} saves.`
            : undefined,
          href: "/publishing",
        });
      }
      return { ok: true, summary: `Updated numbers on ${fresh.size} post(s); total reach ${reach}.`, data: { reach, grew } };
    });
  },
};

export const publishing: ModuleExports = {
  tools: [schedulePosts, publishDuePosts, collectMetrics] as unknown as AgentTool[],
  approvalHandlers: { approve_post: approvePost },
};
