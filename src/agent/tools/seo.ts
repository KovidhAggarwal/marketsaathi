import { z } from "zod";
import { TOOL, type AgentContext, type AgentTool, type ApprovalHandler, type ModuleExports } from "../contract";
import { askStructured, LIGHT_MODEL } from "@/lib/ai/structured";
import { activeCampaign, addPost, createTask, logActivity, needsApproval, pendingTasks } from "@/lib/store/core";
import type { AutopilotState } from "@/lib/types/autopilot";
import type { ApprovalTask, Campaign } from "@/lib/types/core";
import type { GbpPost, GbpReview, GbpSpecialHours, GoogleProfile } from "@/lib/types/intel";
import {
  agentFieldFixes,
  applyFieldFixes,
  businessName,
  describeFixes,
  ensureProfile,
  festivalHours,
  growStats,
  mockOfferPost,
  newGbpPost,
  publishGbpPost,
  type ProfileFieldFixes,
} from "@/lib/seo/profile";
import { enforceReplyRules, liveReplies, mockReply } from "@/lib/seo/replies";
import { isLowRating, simulateNewReviews } from "@/lib/seo/reviews";

// MODULE: seo. Simulated Google Business Profile: offer posts, festival hours,
// profile completeness fixes and review replies. See docs/ARCHITECTURE.md.

const HREF = "/local-seo";

type ProfileUpdatePayload = {
  kind: "profile_update";
  campaignId?: string;
  postId?: string;
  specialHours?: GbpSpecialHours[];
  fields?: ProfileFieldFixes;
};

type ReviewRepliesPayload = {
  kind: "review_replies";
  replies: { reviewId: string; reply: string }[];
};

function snapshotProfile(ctx: AgentContext): { state: AutopilotState; profile: GoogleProfile } {
  const state = structuredClone(ctx.state);
  return { state, profile: ensureProfile(state, ctx.user, ctx.now) };
}

/** Should we draft a Google offer post for this campaign? Not if one is live/pending, or the owner said no. */
function needsCampaignPost(p: GoogleProfile, c: Campaign): { draft: boolean; ownerNote?: string } {
  const latest = p.posts.find((x) => x.campaignId === c.id);
  if (!latest) return { draft: true };
  if (latest.status === "rejected" && latest.ownerNote && !p.posts.some((x) => x.campaignId === c.id && x.status !== "rejected"))
    return { draft: true, ownerNote: latest.ownerNote };
  return { draft: false };
}

const LivePostSchema = z.object({ title: z.string(), text: z.string(), description: z.string() });

async function draftPost(ctx: AgentContext, c: Campaign, ownerNote?: string, wantDescription = false) {
  const mock = mockOfferPost(c, ctx.user);
  if (ctx.mode !== "live") return { ...mock, description: undefined as string | undefined };
  try {
    const out = await askStructured({
      schema: LivePostSchema,
      model: LIGHT_MODEL,
      maxTokens: 1500,
      prompt: `Write a Google Business Profile "offer" post for "${businessName(ctx.user)}" (${ctx.user.onboarding.product}, ${ctx.user.onboarding.city}).
Campaign: ${c.name}. Occasion: ${c.occasion ?? "-"}. Angle: ${c.angle}. Offer: ${c.offer ?? c.name}. Runs ${c.startDate} to ${c.endDate}.
Rules: title max 58 characters; text max 120 words, simple English (a little Hinglish is fine), mention the price/offer and "order on WhatsApp"; no hashtags, no invented claims.
${ownerNote ? `The owner asked for this change: "${ownerNote}".` : ""}
Also write "description": a Google profile business description (max 700 characters) based on: ${ctx.user.onboarding.story} ${ctx.user.profile?.usp ?? ""}.${wantDescription ? "" : " (Return an empty string if you prefer.)"}`,
    });
    return { title: out.title.slice(0, 80), text: out.text.slice(0, 1500), offer: mock.offer, description: out.description.slice(0, 750) || undefined };
  } catch {
    return { ...mock, description: undefined as string | undefined };
  }
}

function applyProfileUpdate(s: AutopilotState, p: GoogleProfile, payload: ProfileUpdatePayload, now: Date) {
  if (payload.fields) applyFieldFixes(p, payload.fields);
  if (payload.specialHours?.length) {
    const dates = new Set(payload.specialHours.map((h) => h.date));
    p.specialHours = [...p.specialHours.filter((h) => !dates.has(h.date)), ...payload.specialHours].sort((a, b) =>
      a.date.localeCompare(b.date),
    );
  }
  let post: GbpPost | undefined;
  if (payload.postId) {
    post = p.posts.find((x) => x.id === payload.postId);
    if (post && post.status !== "published") {
      publishGbpPost(p, post, now);
      addPost(s, {
        campaignId: post.campaignId,
        channels: ["google"],
        kind: "gbp_update",
        caption: `${post.title}\n\n${post.text}`,
        hashtags: [],
        mediaIds: [],
        status: "published",
        publishedAt: post.publishedAt,
      });
    }
  }
  return post;
}

function updateTitle(payload: ProfileUpdatePayload, post?: Pick<GbpPost, "title">) {
  const bits: string[] = [];
  if (post) bits.push(`posted “${post.title}”`);
  if (payload.specialHours?.length) bits.push("set festival hours");
  const fixes = describeFixes(payload.fields ?? {});
  if (fixes.length) bits.push(`filled ${fixes.join(", ")}`);
  const text = bits.join(", ");
  return `Google profile: ${text || "updated"}`;
}

const updateGoogleProfile: AgentTool = {
  name: TOOL.updateGoogleProfile,
  module: "seo",
  description:
    "Keep the Google Business Profile fresh: for the active campaign, post the offer and set festival opening hours; also fill missing profile fields (description, highlights, photos, links). Asks the owner first in approve-all mode.",
  input: z.object({}).passthrough(),
  async run(ctx) {
    const { state, profile } = snapshotProfile(ctx);
    if (pendingTasks(state, "approve_gbp_update").some((t) => t.payload.kind === "profile_update")) {
      return { ok: true, summary: "A Google profile update is already waiting for the owner's OK." };
    }
    const campaign = activeCampaign(state);
    const paused = !!profile.pausedUntil && new Date(profile.pausedUntil).getTime() > ctx.now.getTime();
    const postPlan = campaign ? needsCampaignPost(profile, campaign) : { draft: false };
    const hours = campaign?.occasion && !paused
      ? festivalHours(campaign, ctx.now).filter((h) => !profile.specialHours.some((x) => x.date === h.date))
      : [];
    const fields = paused ? {} : agentFieldFixes(profile, state, ctx.user);

    let draft: Awaited<ReturnType<typeof draftPost>> | undefined;
    if (campaign && postPlan.draft) draft = await draftPost(ctx, campaign, postPlan.ownerNote, !!fields.description);
    if (draft?.description && fields.description) fields.description = draft.description;

    const hasFields = describeFixes(fields).length > 0;
    if (!draft && !hours.length && !hasFields) {
      await ctx.update((s) => growStats(ensureProfile(s, ctx.user, ctx.now), ctx.now));
      return { ok: true, summary: "Google profile is already up to date." };
    }

    return ctx.update((s) => {
      const p = ensureProfile(s, ctx.user, ctx.now);
      growStats(p, ctx.now);
      const post = draft
        ? newGbpPost({
            kind: "offer",
            title: draft.title,
            text: draft.text,
            offer: draft.offer,
            campaignId: campaign?.id,
            status: "awaiting_approval",
            createdAt: ctx.now.toISOString(),
          })
        : undefined;
      if (post) p.posts.unshift(post);
      const payload: ProfileUpdatePayload = {
        kind: "profile_update",
        campaignId: campaign?.id,
        postId: post?.id,
        specialHours: hours.length ? hours : undefined,
        fields: hasFields ? fields : undefined,
      };

      if (needsApproval(s.core.settings.mode, "gbp_update")) {
        const lines = [
          post ? `Google post: “${post.title}”\n${post.text}` : "",
          hours.length ? `Festival hours: ${hours.map((h) => `${h.date} ${h.hours}`).join(" · ")}` : "",
          hasFields ? `Fill in: ${describeFixes(fields).join(", ")}` : "",
        ].filter(Boolean);
        const task = createTask(
          s,
          {
            type: "approve_gbp_update",
            title: post ? `Google post: ${post.title}` : "Google profile improvements",
            description: lines.join("\n\n"),
            payload,
          },
          { kind: "seo", title: "Google profile update ready: waiting for your OK", href: HREF },
        );
        return { ok: true, summary: `Drafted a Google profile update; asked the owner (task ${task.id}).`, data: { taskId: task.id } };
      }

      const published = applyProfileUpdate(s, p, payload, ctx.now);
      logActivity(s, { kind: "seo", status: "done", title: updateTitle(payload, published), href: HREF });
      return { ok: true, summary: updateTitle(payload, published) };
    });
  },
};

// ---------- reviews ----------

const replyToReviews: AgentTool = {
  name: TOOL.replyToReviews,
  module: "seo",
  description:
    "Check the Google profile for new reviews and reply politely and specifically. Never argues; unhappy (3★ or lower) reviews get an apology, an invitation to WhatsApp, and are flagged for the owner.",
  input: z.object({}).passthrough(),
  async run(ctx) {
    // 1) Fetch (simulate) new reviews: fast, so done straight in update().
    const { fresh, todo, waiting } = await ctx.update((s) => {
      const p = ensureProfile(s, ctx.user, ctx.now);
      const added = simulateNewReviews(p, ctx.userId, ctx.now);
      if (added.length) {
        logActivity(s, {
          kind: "seo",
          status: "done",
          title: `${added.length} new Google review${added.length > 1 ? "s" : ""} (${added.map((r) => `${r.rating}★`).join(", ")})`,
          href: HREF,
        });
      }
      const pendingIds = new Set(
        pendingTasks(s, "approve_gbp_update")
          .filter((t) => t.payload.kind === "review_replies")
          .flatMap((t) => (t.payload as ReviewRepliesPayload).replies.map((r) => r.reviewId)),
      );
      return {
        fresh: added.length,
        waiting: pendingIds.size,
        todo: p.reviews.filter((r) => !r.reply && !r.draftReply && !r.ownerSkipped && !pendingIds.has(r.id)).map((r) => ({ ...r })),
      };
    });
    if (!todo.length) {
      return {
        ok: true,
        summary: waiting
          ? `${fresh} new review(s); ${waiting} reply/replies still waiting for the owner's OK.`
          : `${fresh} new review(s); every review already has a reply.`,
      };
    }

    // 2) Write replies (AI before update).
    let replies: Record<string, string> = {};
    if (ctx.mode === "live") {
      try {
        replies = await liveReplies(todo, ctx.user);
      } catch {
        replies = {};
      }
    }
    const final = todo.map((r) => ({
      review: r,
      reply: enforceReplyRules(r, replies[r.id] ?? mockReply(r, ctx.user), ctx.user),
    }));

    // 3) Save: publish or ask, per autopilot mode.
    return ctx.update((s) => {
      const p = ensureProfile(s, ctx.user, ctx.now);
      const byId = new Map(p.reviews.map((r) => [r.id, r]));
      const auto = !needsApproval(s.core.settings.mode, "reply");
      const low: GbpReview[] = [];
      for (const { review, reply } of final) {
        const r = byId.get(review.id);
        if (!r || r.reply) continue;
        if (isLowRating(r)) {
          r.flagged = true;
          low.push(r);
        }
        if (auto) {
          r.reply = reply;
          r.repliedAt = ctx.now.toISOString();
          r.draftReply = undefined;
        } else r.draftReply = reply;
      }
      for (const r of low) {
        logActivity(s, {
          kind: "seo",
          status: "done",
          title: `${r.author.split(" ")[0]} left a ${r.rating}★ review: ${auto ? "I apologised and asked them to WhatsApp you" : "apology drafted"}. Please give them a call.`,
          detail: r.text,
          href: HREF,
        });
      }
      if (auto) {
        logActivity(s, {
          kind: "seo",
          status: "done",
          title: `Replied to ${final.length} Google review${final.length > 1 ? "s" : ""}`,
          href: HREF,
        });
        return { ok: true, summary: `Replied to ${final.length} review(s); ${low.length} flagged for the owner.` };
      }
      const payload: ReviewRepliesPayload = {
        kind: "review_replies",
        replies: final.map((f) => ({ reviewId: f.review.id, reply: f.reply })),
      };
      const task = createTask(
        s,
        {
          type: "approve_gbp_update",
          title: `Reply to ${final.length} Google review${final.length > 1 ? "s" : ""}`,
          description: final
            .map((f) => `${f.review.rating}★ ${f.review.author}: “${f.review.text}”\n→ ${f.reply}`)
            .join("\n\n"),
          payload,
        },
        { kind: "seo", title: `Review replies ready: waiting for your OK`, href: HREF },
      );
      return {
        ok: true,
        summary: `Drafted ${final.length} review repl${final.length > 1 ? "ies" : "y"}; asked the owner (task ${task.id}).`,
        data: { taskId: task.id },
      };
    });
  },
};

// ---------- approval handler ----------

const approveGbpUpdate: ApprovalHandler = async (ctx, task: ApprovalTask) => {
  const approved = task.status === "approved" || task.status === "chosen";
  const payload = task.payload as ProfileUpdatePayload | ReviewRepliesPayload;

  return ctx.update((s) => {
    const p = ensureProfile(s, ctx.user, ctx.now);

    if (payload.kind === "review_replies") {
      const byId = new Map(p.reviews.map((r) => [r.id, r]));
      let n = 0;
      for (const { reviewId, reply } of payload.replies ?? []) {
        const r = byId.get(reviewId);
        if (!r || r.reply) continue;
        if (approved) {
          r.reply = r.draftReply ?? reply;
          r.repliedAt = ctx.now.toISOString();
          n++;
        } else if (!task.ownerNote) {
          r.ownerSkipped = true; // owner said no: don't redraft forever
        }
        r.draftReply = undefined;
      }
      const title = approved
        ? `Replied to ${n} Google review${n === 1 ? "" : "s"}`
        : task.ownerNote
          ? "Okay, I'll rewrite those review replies"
          : "Okay, I won't reply to those reviews";
      logActivity(s, { kind: "seo", status: "done", title, detail: task.ownerNote, taskId: task.id, href: HREF });
      return { ok: true, summary: title };
    }

    const post = payload.postId ? p.posts.find((x) => x.id === payload.postId) : undefined;
    if (!approved) {
      if (post && post.status === "awaiting_approval") {
        post.status = "rejected";
        post.ownerNote = task.ownerNote;
      }
      // A plain "no": give the owner a week's break from profile suggestions.
      if (!task.ownerNote) p.pausedUntil = new Date(ctx.now.getTime() + 7 * 86_400_000).toISOString();
      const title = task.ownerNote ? "Okay, I'll redo the Google update with your changes" : "Okay, skipped that Google update";
      logActivity(s, { kind: "seo", status: "done", title, detail: task.ownerNote, taskId: task.id, href: HREF });
      return { ok: true, summary: title };
    }
    p.pausedUntil = undefined;
    const published = applyProfileUpdate(s, p, payload, ctx.now);
    const title = updateTitle(payload, published);
    logActivity(s, { kind: "seo", status: "done", title, taskId: task.id, href: HREF });
    return { ok: true, summary: title };
  });
};

export const seo: ModuleExports = {
  tools: [updateGoogleProfile, replyToReviews],
  approvalHandlers: { approve_gbp_update: approveGbpUpdate },
};
