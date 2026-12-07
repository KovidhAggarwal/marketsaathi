import { sql } from "drizzle-orm";
import { z } from "zod";
import { coachTurn } from "@/lib/school/service";
import { db } from "@/lib/db/client";
import { localISODate } from "@/lib/festivals";
import type { JobRow, JobType } from "@/lib/jobs/queue";
import { getAutopilot, updateAutopilot } from "@/lib/store/autopilot";
import { agentNow } from "@/lib/store/core";
import type { InboundMessage } from "@/lib/types/crm";
import { TOOL, type ToolName } from "./contract";
import { resolveTask, runTool } from "./context";
import { scoutCity } from "./city-scout";
import { fastForward, runAgentNow } from "./scheduler";
import { watchOnce } from "./watchman";
import { deliverPending } from "@/lib/meta/deliver";
import { refreshDueTokens } from "@/lib/meta/refresh";
import { fanOutDue, publishChannel } from "./composer";

// What each job type does. Handlers are thin: the real work lives in the modules they call.
// A handler throws to fail (the queue retries with backoff), or returns { state: "skipped" }.

export type HandlerResult = { state?: "done" | "skipped"; result?: unknown; aiCalls?: number };
export type JobHandler = (job: JobRow) => Promise<HandlerResult>;

const biz = (job: JobRow) => {
  if (!job.businessId) throw new Error(`${job.type} job ${job.id} has no business`);
  return job.businessId;
};

/** Daily routine is due once per agent-clock day, from 7 am (same rule as the old 15-min loop). */
export function dailyRunDue(lastRunAt: string | undefined, now: Date) {
  if (process.env.DAILY_AUTORUN === "0" || process.env.WATCH_AUTORUN === "0") return false;
  if (now.getHours() < Number(process.env.DAILY_MIN_HOUR ?? 7)) return false;
  return !lastRunAt || localISODate(new Date(lastRunAt)) !== localISODate(now);
}

const RenderMediaPayload = z.object({
  tool: z.enum([TOOL.createPostFromPhoto, TOOL.editReelFromClips]),
  input: z.record(z.string(), z.unknown()).default({}),
});

const OwnerActionPayload = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("tool"), name: z.string(), input: z.unknown().optional() }),
  z.object({
    kind: z.literal("resolve"),
    taskId: z.string(),
    decision: z.enum(["approved", "rejected", "chosen"]),
    choiceId: z.string().optional(),
    ownerNote: z.string().optional(),
  }),
  z.object({ kind: z.literal("coach"), text: z.string(), lessonId: z.string().optional() }),
]);

export const InboundPayload = z.object({
  channel: z.enum(["instagram_dm", "instagram_comment", "facebook", "whatsapp"]),
  externalId: z.string().min(1),
  text: z.string().min(1).max(4000),
  name: z.string().default("Customer"),
  handle: z.string().optional(),
  phone: z.string().optional(),
  city: z.string().optional(),
  at: z.string().optional(),
});

export const HANDLERS: Record<JobType, JobHandler> = {
  async scout_city(job) {
    if (!job.cityKey) throw new Error("scout_city job without city");
    const r = await scoutCity(job.cityKey, { fanOut: true });
    return { result: r, aiCalls: r.searched ? 2 : 0 };
  },

  async wake_business(job) {
    const r = await watchOnce(biz(job), { manual: !!(job.payload as { manual?: boolean })?.manual });
    return { state: r.ok ? "done" : "skipped", result: r };
  },

  async daily_routine(job) {
    const id = biz(job);
    await (await db()).execute(sql`UPDATE autopilot_settings SET last_daily_on = ${localISODate(new Date())} WHERE business_id = ${id}`);
    const s = await getAutopilot(id);
    if (s.core.settings.paused) return { state: "skipped", result: "paused" };
    // Look around first (cheap), then do the day's work if it hasn't run today on the agent clock.
    const watch = await watchOnce(id);
    if (!dailyRunDue(s.core.lastRunAt, agentNow(s))) return { state: "skipped", result: { watch: watch.summary, routine: "already ran today" } };
    const run = await runAgentNow(id);
    if (!run.ok && run.reason === "error") throw new Error(run.summary);
    return { state: run.ok ? "done" : "skipped", result: run, aiCalls: 4 };
  },

  async run_now(job) {
    const run = await runAgentNow(biz(job));
    return { state: run.ok ? "done" : "skipped", result: run, aiCalls: 4 };
  },

  async fast_forward(job) {
    const days = Number((job.payload as { days?: number })?.days) || 1;
    const r = await fastForward(biz(job), days);
    return { result: r, aiCalls: 4 * r.days };
  },

  async render_media(job) {
    const p = RenderMediaPayload.parse(job.payload);
    const r = await runTool(biz(job), p.tool as ToolName, p.input);
    if (!r.ok) throw new Error(r.summary);
    return { result: r };
  },

  async publish(job) {
    const id = biz(job);
    // One composer post on one channel (its own retries and dead-letter).
    if ((job.payload as { postId?: string })?.postId) return { result: await publishChannel(job) };
    // Clock sweep: composer posts fan out into channel jobs; the agent's own posts publish inline.
    const fanned = await fanOutDue(id);
    const pub = await runTool(id, TOOL.publishDuePosts);
    const metrics = await runTool(id, TOOL.collectMetrics);
    return { result: { fanned, publish: pub.summary, metrics: metrics.summary } };
  },

  /** An owner click from the web app (see src/agent/owner.ts). */
  async owner_action(job) {
    const p = OwnerActionPayload.parse(job.payload);
    const id = biz(job);
    if (p.kind === "coach") {
      // Marketing Coach reply: charges credits and stores both messages (src/lib/school/service.ts).
      const chat = await coachTurn(id, p.text, p.lessonId);
      return { result: chat, aiCalls: 1 };
    }
    const r =
      p.kind === "tool"
        ? await runTool(id, p.name as ToolName, p.input ?? {})
        : await resolveTask(id, p.taskId, p.decision, { choiceId: p.choiceId, ownerNote: p.ownerNote });
    // An approved reply or offer goes out now (connected accounts only; no-op otherwise).
    if (p.kind === "resolve") await deliverPending(id).catch((err) => console.error("[deliver]", err));
    return { result: r, aiCalls: 1 };
  },

  /** A webhook delivered a customer message: queue it for the CRM module and let it answer now. */
  async inbound(job) {
    const id = biz(job);
    const m = InboundPayload.parse(job.payload);
    await updateAutopilot(id, (s) => {
      if (s.crm.seenMessageIds.includes(m.externalId) || s.crm.inboundQueue.some((q) => q.externalId === m.externalId)) return;
      const msg: InboundMessage = { ...m, at: m.at ?? agentNow(s).toISOString() };
      s.crm.inboundQueue.push(msg);
    });
    const r = await runTool(id, TOOL.processInbox);
    // Hand the replies the agent was allowed to send to Meta / WhatsApp (connected accounts only).
    const delivery = await deliverPending(id);
    return { result: { inbox: r, delivery }, aiCalls: 1 };
  },

  /** Daily: keep Meta / WhatsApp tokens fresh; red connection + Live Feed note when one dies. */
  async refresh_tokens() {
    return { result: await refreshDueTokens() };
  },
};
