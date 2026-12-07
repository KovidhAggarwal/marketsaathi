import { taskType } from "@/lib/store/queries";
import { enqueue, getJob, hasActiveJob, PRIORITY, waitForJob, type JobType, type Pool } from "@/lib/jobs/queue";
import type { TaskStatus } from "@/lib/types/core";
import { TOOL, type ToolName, type ToolResult } from "./contract";
import { isAgentRunning, type RunOutcome } from "./scheduler";
import type { WatchResult } from "./watchman";
import type { CoachMessage } from "@/lib/school/store";

/**
 * OWNER CLICKS -> JOBS. The web app never does agent/AI/media work itself: it enqueues a job and
 * waits (briefly) for a worker to finish it, so the page can still show the result. The same code
 * works with the in-process worker (npm run dev) and with separate `npm run worker` processes.
 * Drop-in replacements for runTool/resolveTask/runAgentNow/fastForward/watchOnce in server code.
 */

const WAIT_MS = Number(process.env.OWNER_WAIT_MS) || 120_000;
const MEDIA_TOOLS: string[] = [TOOL.createPostFromPhoto, TOOL.editReelFromClips];

type Dispatched<T> = { status: "done"; result: T } | { status: "queued" | "failed"; summary: string };

async function dispatch<T>(type: JobType, businessId: string, payload: Record<string, unknown>, opts: { pool?: Pool; waitMs?: number } = {}): Promise<Dispatched<T>> {
  const id = await enqueue({ type, businessId, payload, pool: opts.pool, priority: PRIORITY.owner, maxAttempts: 1 });
  if (id == null) return { status: "failed", summary: "Could not queue that. Please try again." };
  const job = await waitForJob(id, opts.waitMs ?? WAIT_MS);
  if (!job) return { status: "failed", summary: "That job disappeared. Please try again." };
  if (job.state === "done" || job.state === "skipped") return { status: "done", result: job.result as T };
  if (job.state === "dead" || job.state === "failed") return { status: "failed", summary: job.lastError ?? "Something went wrong." };
  return {
    status: "queued",
    summary: "Still working on it in the background: watch the live feed, it will show up there.",
  };
}

const asTool = (d: Dispatched<ToolResult>): ToolResult =>
  d.status === "done" ? d.result : { ok: d.status === "queued", summary: d.summary };

export async function ownerRunTool(userId: string, name: ToolName, input: unknown = {}): Promise<ToolResult> {
  return asTool(
    await dispatch<ToolResult>("owner_action", userId, { kind: "tool", name, input }, { pool: MEDIA_TOOLS.includes(name) ? "media" : "ai" }),
  );
}

export async function ownerResolveTask(
  userId: string,
  taskId: string,
  decision: Extract<TaskStatus, "approved" | "rejected" | "chosen">,
  opts: { choiceId?: string; ownerNote?: string } = {},
): Promise<ToolResult> {
  // Finishing an upload request renders images and Reels: that runs on the media pool.
  const pool: Pool = (await taskType(userId, taskId)) === "upload_media" ? "media" : "ai";
  return asTool(
    await dispatch<ToolResult>("owner_action", userId, { kind: "resolve", taskId, decision, choiceId: opts.choiceId, ownerNote: opts.ownerNote }, { pool }),
  );
}

const BUSY: RunOutcome = { ok: false, reason: "busy", summary: "The agent is already working. Watch the live feed." };

async function agentBusy(userId: string) {
  return isAgentRunning(userId) || (await hasActiveJob(userId, ["run_now", "daily_routine", "fast_forward"]));
}

export async function ownerRunNow(userId: string): Promise<RunOutcome> {
  if (await agentBusy(userId)) return BUSY;
  const d = await dispatch<RunOutcome>("run_now", userId, {});
  if (d.status === "done") return d.result;
  return d.status === "queued" ? { ok: false, reason: "busy", summary: d.summary } : { ok: false, reason: "error", summary: d.summary };
}

export async function ownerFastForward(userId: string, days: number): Promise<{ ok: boolean; days: number; summary: string }> {
  if (await agentBusy(userId)) return { ok: false, days: 0, summary: "The agent is already working. Try again in a moment." };
  const d = await dispatch<{ ok: boolean; days: number; summary: string }>("fast_forward", userId, { days }, { waitMs: 280_000 });
  if (d.status === "done") return d.result;
  return { ok: false, days: 0, summary: d.summary };
}

export async function ownerWatchNow(userId: string): Promise<WatchResult> {
  const d = await dispatch<WatchResult>("wake_business", userId, { manual: true }, { waitMs: 60_000 });
  if (d.status === "done") return d.result;
  return { ok: false, summary: d.summary, alerts: [] };
}

/** One Marketing Coach turn, run by a worker: returns the whole chat after the reply. */
export async function ownerCoachTurn(userId: string, text: string, lessonId?: string): Promise<{ ok: true; chat: CoachMessage[] } | { ok: false; error: string }> {
  const d = await dispatch<CoachMessage[]>("owner_action", userId, { kind: "coach", text, lessonId }, { waitMs: 90_000 });
  if (d.status === "done") return { ok: true, chat: d.result };
  return { ok: false, error: d.summary };
}

export { getJob };
