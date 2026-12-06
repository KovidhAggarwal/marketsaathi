import { z } from "zod";
import { TOOL, type AgentContext, type AgentTool, type ApprovalHandler, type ModuleExports, type ToolResult } from "../contract";
import type { ApprovalTask } from "@/lib/types/core";
import { activeCampaign, addCampaign, createTask, logActivity, needsApproval, pendingTasks } from "@/lib/store/core";
import { liveSignals, mergeInsights, worthActing, type InsightDraft } from "@/lib/intel/research";
import { gatherSignals } from "@/lib/watch";
import {
  liveCampaignOptions,
  mockCampaignOptions,
  toTaskOptions,
  type CampaignOption,
  type ChooseCampaignPayload,
} from "@/lib/intel/campaigns";

// MODULE: intel. Trend research -> insights; campaign ideas -> choose_campaign task -> active campaign.

/** After the owner rejects ideas without feedback, wait this long before proposing again. */
export const REPROPOSE_COOLDOWN_DAYS = 2;

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

// ---------- research_trends ----------

const researchTrends: AgentTool = {
  name: TOOL.researchTrends,
  module: "intel",
  description:
    "Scan everything happening around this business: festivals of every religion and region, local events and fairs, wedding/exam seasons, salary week and sale days, weather, big matches, search trends, competitor moves and (live mode) local news from a web search. Saves them as insights. Run daily or before proposing campaigns.",
  input: z.object({}).passthrough(),
  async run(ctx) {
    const gathered = await gatherSignals(ctx.user, ctx.now, {
      mode: ctx.mode,
      clockOffsetDays: ctx.state.core.clockOffsetDays,
      lastSearchAt: ctx.state.intel.watch.lastSearchAt,
    });
    // Web-search findings already come rewritten for this business; only the rest goes through liveSignals.
    const searchHits = gathered.drafts.filter((d) => d.key.startsWith("search:"));
    const facts = gathered.drafts.filter((d) => !d.key.startsWith("search:"));
    let drafts: InsightDraft[] = gathered.drafts;
    let fallback: string | undefined = gathered.notes.length ? gathered.notes.join("; ") : undefined;
    if (ctx.mode === "live") {
      try {
        const live = await liveSignals(ctx.user, ctx.now, facts);
        if (live.length) drafts = [...searchHits, ...live];
      } catch (e) {
        fallback = errMsg(e);
      }
    }

    return ctx.update((s) => {
      const { insights, added, refreshed, expired } = mergeInsights(s.intel.insights, drafts, ctx.now);
      s.intel.insights = insights;
      if (gathered.searched) s.intel.watch.lastSearchAt = new Date().toISOString();
      const worth = worthActing([...added, ...refreshed]);
      const title =
        worth.length === 0
          ? "Checked trends: nothing new to act on"
          : `Found ${worth.length} thing${worth.length === 1 ? "" : "s"} worth acting on`;
      logActivity(s, {
        kind: "research",
        status: "done",
        title,
        detail:
          worth.map((i) => i.title).join(" · ") +
          (fallback ? ` (AI unavailable, used built-in research: ${fallback})` : ""),
        href: "/insights",
      });
      return {
        ok: true,
        summary: `${title}. ${added.length} new, ${refreshed.length} refreshed, ${expired} expired.`,
        data: { added: added.map((i) => i.key), refreshed: refreshed.map((i) => i.key), expired },
      } satisfies ToolResult;
    });
  },
};

// ---------- propose_campaigns ----------

/** Why proposing now would be wrong, or undefined if it's fine. */
export function proposeBlocker(s: AgentContext["state"], now: Date): string | undefined {
  const active = activeCampaign(s);
  if (active) return `Campaign "${active.name}" is already running.`;
  if (pendingTasks(s, "choose_campaign").length) return "Campaign ideas are already waiting for the owner.";
  const last = s.core.tasks.find((t) => t.type === "choose_campaign");
  if (last?.status === "rejected" && !last.ownerNote && last.resolvedAt) {
    const age = now.getTime() - new Date(last.resolvedAt).getTime();
    if (age < REPROPOSE_COOLDOWN_DAYS * 86_400_000) return "Owner said no to the last ideas recently; waiting before suggesting again.";
  }
  return undefined;
}

async function makeOptions(
  ctx: AgentContext,
  opts: { ownerNote?: string; previous?: CampaignOption[] } = {},
): Promise<{ options: CampaignOption[]; generatedBy: "mock" | "live"; fallback?: string }> {
  const insights = ctx.state.intel.insights;
  if (ctx.mode === "live") {
    try {
      return { options: await liveCampaignOptions(ctx.user, ctx.now, insights, opts), generatedBy: "live" };
    } catch (e) {
      const options = mockCampaignOptions(ctx.user, ctx.now, insights, { ownerNote: opts.ownerNote, avoidIds: opts.previous?.map((o) => o.id) });
      return { options, generatedBy: "mock", fallback: errMsg(e) };
    }
  }
  return {
    options: mockCampaignOptions(ctx.user, ctx.now, insights, { ownerNote: opts.ownerNote, avoidIds: opts.previous?.map((o) => o.id) }),
    generatedBy: "mock",
  };
}

/** Create the choose_campaign task (inside update). Returns null if something else got there first. */
function createChooseTask(
  ctx: AgentContext,
  payload: ChooseCampaignPayload,
  fallback?: string,
): Promise<ApprovalTask | null> {
  return ctx.update((s) => {
    // Re-check inside the atomic write (the runtime may have raced us). A rejection *with* a note
    // never triggers the cooldown, so regenerated ideas pass.
    if (proposeBlocker(s, ctx.now)) return null;
    const occ = payload.occasion ?? "next";
    return createTask(
      s,
      {
        type: "choose_campaign",
        title: `Pick your ${occ} campaign`,
        description:
          (payload.ownerNote
            ? `New ideas based on your note: "${payload.ownerNote}". `
            : `I looked at festivals, trends and competitors. `) +
          `Pick one and I'll plan the posts, ask you for photos and run it.` +
          (fallback ? " (AI was unavailable, so these are built-in ideas.)" : ""),
        options: toTaskOptions(payload.options),
        payload: payload as unknown as Record<string, unknown>,
      },
      {
        kind: "idea",
        title: `Made ${payload.options.length} ${occ} campaign ideas: pick one`,
        href: "/approvals",
      },
    );
  });
}

/** Turn a chosen option into the active campaign, then ask content for media. */
async function activate(ctx: AgentContext, option: CampaignOption, how: string): Promise<ToolResult> {
  const result = await ctx.update((s) => {
    const existing = activeCampaign(s);
    if (existing) return { campaign: existing, created: false };
    const campaign = addCampaign(s, {
      name: option.name,
      occasion: option.occasion,
      startDate: option.startDate,
      endDate: option.endDate,
      status: "active",
      angle: option.angle,
      offer: option.offer,
    });
    logActivity(s, {
      kind: "idea",
      status: "done",
      title: `Started campaign: ${option.name}`,
      detail: `${how} Offer: ${option.offer}. Runs ${option.startDate} to ${option.endDate}.`,
      href: "/insights",
    });
    return { campaign, created: true };
  });
  if (!result.created) {
    return { ok: false, summary: `"${result.campaign.name}" is already running; not starting another.` };
  }
  const media = await ctx.call(TOOL.requestMedia, { campaignId: result.campaign.id });
  return {
    ok: true,
    summary: `Campaign "${option.name}" is active.${media.ok ? ` ${media.summary}` : " (Photo request step not available yet.)"}`,
    data: { campaignId: result.campaign.id, requestMedia: media.ok },
  };
}

const ProposeInput = z.object({ ownerNote: z.string().optional() }).passthrough();

const proposeCampaigns: AgentTool<typeof ProposeInput> = {
  name: TOOL.proposeCampaigns,
  module: "intel",
  description:
    "Propose 3 distinct campaign ideas (offer, angle, dates, why now, effort) based on current insights and ask the owner to pick one. Skips if a campaign is already active or ideas are waiting.",
  input: ProposeInput,
  async run(ctx, input) {
    const blocker = proposeBlocker(ctx.state, ctx.now);
    if (blocker) return { ok: true, summary: `Skipped: ${blocker}` };

    const { options, generatedBy, fallback } = await makeOptions(ctx, { ownerNote: input.ownerNote });
    const payload: ChooseCampaignPayload = {
      options,
      occasion: options[0]?.occasion,
      round: 1,
      ownerNote: input.ownerNote,
      generatedBy,
    };

    if (!needsApproval(ctx.state.core.settings.mode, "campaign")) {
      return activate(ctx, options[0], "Full autopilot picked the strongest idea.");
    }

    const task = await createChooseTask(ctx, payload, fallback);
    if (!task) return { ok: true, summary: "Skipped: something changed while making ideas." };
    return {
      ok: true,
      summary: `Proposed ${options.length} campaigns: ${options.map((o) => o.name).join(" / ")}. Waiting for the owner to pick.`,
      data: { taskId: task.id },
    };
  },
};

// ---------- choose_campaign handler ----------

const chooseCampaign: ApprovalHandler = async (ctx, task) => {
  const payload = task.payload as unknown as ChooseCampaignPayload;
  const options = payload.options ?? [];
  const note = task.ownerNote?.trim() || undefined;

  if (task.status === "chosen" || task.status === "approved") {
    const picked =
      options.find((o) => o.id === task.choiceId) ??
      (task.status === "approved" && !task.choiceId && !note ? options[0] : undefined);
    if (picked) return activate(ctx, picked, note ? `You picked it (note: "${note}").` : "You picked it.");
    if (!note) return { ok: false, summary: "That choice wasn't one of the options." };
  }

  if (note) {
    // "Change something": make fresh ideas that follow the note.
    const { options: fresh, generatedBy, fallback } = await makeOptions(ctx, { ownerNote: note, previous: options });
    const next = await createChooseTask(
      ctx,
      { options: fresh, occasion: fresh[0]?.occasion ?? payload.occasion, round: (payload.round ?? 1) + 1, ownerNote: note, generatedBy },
      fallback,
    );
    if (!next) return { ok: true, summary: "Noted. A campaign is already running or new ideas are already waiting." };
    return { ok: true, summary: `Made new ideas from your note: ${fresh.map((o) => o.name).join(" / ")}.`, data: { taskId: next.id } };
  }

  // Plain rejection.
  await ctx.update((s) => {
    logActivity(s, {
      kind: "idea",
      status: "done",
      title: "Okay, skipping these campaign ideas",
      detail: `I'll suggest fresh ones in about ${REPROPOSE_COOLDOWN_DAYS} days. Tell me what you'd like and I'll do it sooner.`,
      href: "/insights",
    });
  });
  return { ok: true, summary: "Owner rejected the ideas; will re-propose later." };
};

export const intel: ModuleExports = {
  tools: [researchTrends, proposeCampaigns as unknown as AgentTool],
  approvalHandlers: { choose_campaign: chooseCampaign },
};
