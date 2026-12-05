import { randomUUID } from "crypto";
import type { AutopilotState } from "../types/autopilot";
import type {
  ActivityEvent,
  ApprovalTask,
  AutopilotMode,
  Campaign,
  Post,
} from "../types/core";

// Helpers every module uses to write the shared CORE slice.
// They mutate the state object passed in (call them inside updateAutopilot).

const MAX_ACTIVITY = 500;

/** The agent's current time: real time shifted by the demo fast-forward offset. */
export function agentNow(state: AutopilotState, real = new Date()): Date {
  return new Date(real.getTime() + state.core.clockOffsetDays * 86_400_000);
}

export function logActivity(
  state: AutopilotState,
  event: Omit<ActivityEvent, "id" | "at"> & { at?: string },
): ActivityEvent {
  const e: ActivityEvent = { id: randomUUID(), at: event.at ?? agentNow(state).toISOString(), ...event };
  state.core.activity.unshift(e);
  if (state.core.activity.length > MAX_ACTIVITY) state.core.activity.length = MAX_ACTIVITY;
  return e;
}

/** Ask the owner something. Also logs a "waiting" activity line linked to the task. */
export function createTask(
  state: AutopilotState,
  task: Pick<ApprovalTask, "type" | "title" | "description" | "payload"> & {
    options?: ApprovalTask["options"];
  },
  activity?: { kind: ActivityEvent["kind"]; title?: string; href?: string },
): ApprovalTask {
  const t: ApprovalTask = {
    id: randomUUID(),
    createdAt: agentNow(state).toISOString(),
    status: "pending",
    ...task,
  };
  state.core.tasks.unshift(t);
  logActivity(state, {
    kind: activity?.kind ?? "system",
    status: "waiting",
    title: activity?.title ?? `${task.title}: waiting for your approval`,
    taskId: t.id,
    href: activity?.href ?? "/approvals",
  });
  return t;
}

export function pendingTasks(state: AutopilotState, type?: ApprovalTask["type"]) {
  return state.core.tasks.filter((t) => t.status === "pending" && (!type || t.type === type));
}

export function findTask(state: AutopilotState, id: string) {
  return state.core.tasks.find((t) => t.id === id);
}

export function addCampaign(
  state: AutopilotState,
  c: Omit<Campaign, "id" | "createdAt">,
): Campaign {
  const campaign: Campaign = { id: randomUUID(), createdAt: agentNow(state).toISOString(), ...c };
  state.core.campaigns.unshift(campaign);
  return campaign;
}

export function activeCampaign(state: AutopilotState): Campaign | undefined {
  return state.core.campaigns.find((c) => c.status === "active");
}

export function addPost(state: AutopilotState, p: Omit<Post, "id" | "createdAt">): Post {
  const post: Post = { id: randomUUID(), createdAt: agentNow(state).toISOString(), ...p };
  state.core.posts.unshift(post);
  return post;
}

export function findPost(state: AutopilotState, id: string) {
  return state.core.posts.find((p) => p.id === id);
}

/**
 * Does this action need the owner's OK under the current autopilot mode?
 * approve_all: everything. auto_posts: posts/replies go out alone, money & broadcasts need OK.
 * full_auto: nothing (budget caps still apply).
 */
export type ActionKind = "post" | "reply" | "gbp_update" | "ad" | "broadcast" | "campaign";

export function needsApproval(mode: AutopilotMode, action: ActionKind): boolean {
  if (action === "campaign") return mode !== "full_auto"; // strategy choice: owner picks unless full auto
  if (mode === "approve_all") return true;
  if (mode === "auto_posts") return action === "ad" || action === "broadcast";
  return false;
}

/** Remaining ad budget today/this month (INR), given ad spend tracked by the publishing module. */
export function adBudgetLeft(state: AutopilotState, spentTodayInr: number, spentMonthInr: number) {
  const s = state.core.settings;
  return {
    today: Math.max(0, s.adDailyMaxInr - spentTodayInr),
    month: Math.max(0, s.adMonthlyMaxInr - spentMonthInr),
  };
}
