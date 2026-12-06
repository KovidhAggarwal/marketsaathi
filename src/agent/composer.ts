import { z } from "zod";
import { enqueue, PRIORITY, type JobRow } from "@/lib/jobs/queue";
import { getAutopilot, updateAutopilot } from "@/lib/store/autopilot";
import { addPost, agentNow, findPost, logActivity } from "@/lib/store/core";
import type { AutopilotState } from "@/lib/types/autopilot";
import type { Channel, ChannelPublish, Post } from "@/lib/types/core";
import { getConnector } from "@/connectors";
import { formatIst, istDayKey, istTime } from "@/connectors/ist";
import {
  CHANNEL_NAME,
  COMPOSE_CHANNELS,
  COMPOSE_KINDS,
  channelChecks,
  defaultCaption,
  hasErrors,
  type ComposeChannel,
  type MediaInfo,
} from "@/lib/publishing/composer-rules";
import { mediaUrl, planSlots, postHref } from "./tools/publishing";
import { sendOwnerBroadcast } from "./tools/crm";

// ONE-CLICK COMPOSER. The owner writes a post once and ticks channels; every channel becomes its own
// `publish` job (idempotency key per post + channel, retries with backoff, dead-letter after the last try)
// with its own status on the post. Owner-written posts publish without approval; the agent's posts
// still follow Agent Settings (src/agent/tools/publishing.ts).

export const PUBLISH_ATTEMPTS = 4;

export const ComposeInput = z.object({
  kind: z.enum(COMPOSE_KINDS as [string, ...string[]]).transform((k) => k as (typeof COMPOSE_KINDS)[number]),
  caption: z.string().max(5000).default(""),
  hashtags: z.array(z.string().max(60)).max(40).default([]),
  mediaIds: z.array(z.string()).max(10).default([]),
  channels: z.array(z.enum(COMPOSE_CHANNELS as [string, ...string[]]).transform((c) => c as ComposeChannel)).min(1, "Tick at least one place to post."),
  /** Per-channel caption edits; missing = defaultCaption(). */
  captions: z.record(z.string(), z.string().max(5000)).default({}),
  when: z.discriminatedUnion("mode", [
    z.object({ mode: z.literal("now") }),
    z.object({ mode: z.literal("best") }),
    /** IST wall time from <input type="datetime-local">: "2026-12-07T19:30". */
    z.object({ mode: z.literal("schedule"), at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/) }),
  ]),
});
export type ComposeInput = z.input<typeof ComposeInput>;

export type ComposeResult = { ok: true; postId: string; scheduledFor: string; now: boolean } | { ok: false; error: string };

const mediaInfo = (s: AutopilotState, ids: string[]): MediaInfo[] =>
  ids.map((id) => s.content.media.find((m) => m.id === id)).filter((m): m is NonNullable<typeof m> => !!m);

/** Instagram posts published through the API in the last 24 h (for the 100/day cap). */
export function igPostedToday(s: AutopilotState, now: Date): number {
  const since = now.getTime() - 86_400_000;
  return s.core.posts.filter((p) => {
    const at = p.channelPublish?.instagram?.status === "posted" ? p.channelPublish.instagram.at : p.externalIds?.instagram ? p.publishedAt : undefined;
    return at && new Date(at).getTime() > since;
  }).length;
}

/** Best IST slot for this kind: the agent's evening rule, today if at least an hour away, else tomorrow. */
export function bestTimeFor(kind: Post["kind"], now: Date): string {
  return planSlots([{ id: "x", kind }], new Set(), now).get("x")!;
}

export const channelCaption = (p: Post, c: Channel) =>
  p.captions?.[c] ?? defaultCaption(c as ComposeChannel, p.caption, p.hashtags);

const key = (postId: string, c: Channel, suffix: string) => `publish:${postId}:${c}:${suffix}`;

async function enqueueChannels(businessId: string, postId: string, channels: Channel[], suffix: string) {
  for (const c of channels) {
    await enqueue({
      type: "publish",
      businessId,
      payload: { postId, channel: c },
      priority: PRIORITY.owner,
      maxAttempts: PUBLISH_ATTEMPTS,
      idempotencyKey: key(postId, c, suffix),
    });
  }
}

/** Save the composed post. "now" queues one publish job per channel at once; otherwise the clock does. */
export async function composePost(businessId: string, raw: ComposeInput): Promise<ComposeResult> {
  const parsed = ComposeInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the form." };
  const input = parsed.data;

  const r = await updateAutopilot(businessId, (s): ComposeResult => {
    const now = agentNow(s);
    const media = mediaInfo(s, input.mediaIds);
    if (media.length !== input.mediaIds.length) return { ok: false, error: "One of the photos or videos is gone. Pick again." };
    const captions: Partial<Record<Channel, string>> = {};
    for (const c of input.channels) {
      const text = input.captions[c] ?? defaultCaption(c, input.caption, input.hashtags);
      const checks = channelChecks(c, { kind: input.kind, caption: text, media, igPostedToday: input.when.mode === "now" ? igPostedToday(s, now) : 0 });
      const bad = checks.find((x) => x.level === "error");
      if (hasErrors(checks)) return { ok: false, error: `${CHANNEL_NAME[c]}: ${bad!.text}` };
      if (input.captions[c] !== undefined) captions[c] = text;
    }
    const scheduledFor =
      input.when.mode === "now"
        ? now.toISOString()
        : input.when.mode === "best"
          ? bestTimeFor(input.kind, now)
          : istTime(input.when.at.slice(0, 10), Number(input.when.at.slice(11, 13)), Number(input.when.at.slice(14, 16))).toISOString();
    if (input.when.mode === "schedule" && new Date(scheduledFor).getTime() < now.getTime() - 60_000)
      return { ok: false, error: "That time has already passed. Pick a later time or post now." };

    const isNow = input.when.mode === "now";
    const at = now.toISOString();
    const channelPublish: Partial<Record<Channel, ChannelPublish>> = {};
    for (const c of input.channels) channelPublish[c] = { status: isNow ? "queued" : "scheduled", at };
    const post = addPost(s, {
      channels: input.channels,
      kind: input.kind,
      caption: input.caption,
      hashtags: input.hashtags,
      mediaIds: input.mediaIds,
      scheduledFor,
      status: "scheduled",
      origin: "owner",
      captions,
      channelPublish,
    });
    const where = input.channels.map((c) => CHANNEL_NAME[c]).join(", ");
    logActivity(s, {
      kind: "post",
      status: "done", // each channel logs its own outcome
      title: isNow ? `Posting your ${input.kind} to ${where}` : `Scheduled your ${input.kind} for ${formatIst(scheduledFor)} on ${where}`,
      detail: `"${short(input.caption)}" · one job per channel, each with its own status.`,
      href: postHref(post.id),
    });
    return { ok: true, postId: post.id, scheduledFor, now: isNow };
  });
  if (r.ok && r.now) await enqueueChannels(businessId, r.postId, input.channels, "now");
  return r;
}

/** Clock sweep: composer posts whose time has come get their channel jobs. Returns how many jobs. */
export async function fanOutDue(businessId: string): Promise<number> {
  const due = await updateAutopilot(businessId, (s) => {
    const now = agentNow(s);
    const out: { postId: string; channels: Channel[]; at: string }[] = [];
    for (const p of s.core.posts) {
      if (p.status !== "scheduled" || !p.channelPublish || !p.scheduledFor) continue;
      if (new Date(p.scheduledFor).getTime() > now.getTime()) continue;
      const chans = (Object.keys(p.channelPublish) as Channel[]).filter((c) => p.channelPublish![c]!.status === "scheduled");
      if (!chans.length) continue;
      for (const c of chans) p.channelPublish[c] = { ...p.channelPublish[c]!, status: "queued", at: now.toISOString() };
      out.push({ postId: p.id, channels: chans, at: p.scheduledFor });
    }
    return out;
  });
  for (const d of due) await enqueueChannels(businessId, d.postId, d.channels, d.at);
  return due.reduce((n, d) => n + d.channels.length, 0);
}

export const ChannelJobPayload = z.object({ postId: z.string(), channel: z.enum(["facebook", "instagram", "google", "whatsapp"]) });

/** The post's overall status from its channels: published once every channel is done and one worked. */
function settle(p: Post, now: Date) {
  const states = Object.values(p.channelPublish ?? {}).map((c) => c!.status);
  if (states.some((x) => x === "scheduled" || x === "queued" || x === "retrying")) return;
  const posted = states.filter((x) => x === "posted").length;
  if (posted === 0) {
    p.status = "failed";
    return;
  }
  if (p.status !== "published") {
    p.status = "published";
    const slot = p.scheduledFor ? new Date(p.scheduledFor) : now;
    p.publishedAt = (slot.getTime() < now.getTime() ? slot : now).toISOString();
    p.metrics ??= { reach: 0, likes: 0, comments: 0, saves: 0, shares: 0, updatedAt: now.toISOString() };
  }
}

/** One `publish` job = one post on one channel. Throws to let the queue retry (until the last attempt). */
export async function publishChannel(job: Pick<JobRow, "businessId" | "payload" | "attempts" | "maxAttempts">) {
  const businessId = job.businessId!;
  const { postId, channel } = ChannelJobPayload.parse(job.payload);
  const s = await getAutopilot(businessId);
  const post = findPost(s, postId);
  const cur = post?.channelPublish?.[channel];
  if (!post || !cur) return { skipped: "post or channel gone" };
  if (cur.status === "posted") return { skipped: "already posted" };

  const connector = getConnector(s, channel === "whatsapp" ? "whatsapp" : channel, businessId);
  let externalId: string | undefined;
  let error: string | undefined;
  if (channel !== "whatsapp") {
    try {
      const r = await connector.publishPost({
        postId,
        channel,
        kind: post.kind,
        caption: channelCaption(post, channel),
        mediaUrls: post.mediaIds.map(mediaUrl),
      });
      externalId = r.externalId;
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
    }
  }
  const last = job.attempts >= job.maxAttempts;

  const result = await updateAutopilot(businessId, (st) => {
    const p = findPost(st, postId);
    const c = p?.channelPublish?.[channel];
    if (!p || !c || c.status === "posted") return { skipped: true };
    const now = agentNow(st);
    const at = now.toISOString();
    if (channel === "whatsapp") {
      const b = sendOwnerBroadcast(st, channelCaption(p, "whatsapp"), now);
      p.channelPublish![channel] = { status: "posted", externalId: b.broadcastId, sent: b.sent, attempts: job.attempts, at };
      p.externalIds = { ...p.externalIds, whatsapp: b.broadcastId };
      settle(p, now);
      return { posted: true, sent: b.sent };
    }
    if (error) {
      p.channelPublish![channel] = { ...c, status: last ? "failed" : "retrying", error, attempts: job.attempts, at };
      logActivity(st, {
        kind: "post",
        status: last ? "failed" : "running",
        title: last ? `Couldn't post on ${CHANNEL_NAME[channel]} after ${job.attempts} tries` : `${CHANNEL_NAME[channel]} didn't take the post. Trying again soon`,
        detail: `${error}${last ? " · Press Retry on the post when it's fixed." : ""}`,
        href: postHref(p.id),
      });
      settle(p, now);
      return { failed: true };
    }
    p.channelPublish![channel] = { status: "posted", externalId, attempts: job.attempts, at };
    p.externalIds = { ...p.externalIds, [channel]: externalId };
    settle(p, now);
    logActivity(st, {
      kind: "post",
      status: "done",
      title: `Posted on ${CHANNEL_NAME[channel]}`,
      detail: `"${short(p.caption)}"${connector.simulated ? " (practice: simulated until your accounts are really connected)" : ""}`,
      href: postHref(p.id),
    });
    return { posted: true, externalId };
  });
  // The queue retries with backoff; after the last try it moves the job to the dead-letter state.
  if (error) throw new Error(error);
  return result;
}

/** Owner pressed Retry on a failed channel: a fresh job (new idempotency key). */
export async function retryChannel(businessId: string, postId: string, channel: Channel): Promise<boolean> {
  const n = await updateAutopilot(businessId, (s) => {
    const p = findPost(s, postId);
    const c = p?.channelPublish?.[channel];
    if (!p || !c || c.status !== "failed") return 0;
    const now = agentNow(s);
    p.channelPublish![channel] = { ...c, status: "queued", error: undefined, at: now.toISOString() };
    p.status = "scheduled";
    logActivity(s, { kind: "post", status: "running", title: `Trying ${CHANNEL_NAME[channel]} again`, href: postHref(p.id) });
    return true;
  });
  if (!n) return false;
  await enqueueChannels(businessId, postId, [channel], `retry:${Date.now()}`);
  return true;
}

export function short(text: string, n = 60) {
  const first = text.split("\n")[0].trim();
  return first.length > n ? `${first.slice(0, n - 1)}…` : first;
}

/** Caption ideas the agent already wrote (calendar ideas and its drafts). No AI call. */
export function captionSuggestions(s: AutopilotState, calendar: { caption: string; hashtags: string[]; date?: string }[] = [], now = new Date()) {
  const today = istDayKey(now);
  const fromCalendar = calendar
    .filter((c) => !c.date || c.date >= today)
    .slice(0, 4)
    .map((c) => ({ caption: c.caption, hashtags: c.hashtags, from: "Content calendar" }));
  const fromDrafts = s.core.posts
    .filter((p) => p.origin !== "owner" && p.caption)
    .slice(0, 4)
    .map((p) => ({ caption: p.caption, hashtags: p.hashtags, from: "Agent draft" }));
  const seen = new Set<string>();
  return [...fromCalendar, ...fromDrafts].filter((x) => !seen.has(x.caption) && seen.add(x.caption)).slice(0, 6);
}
