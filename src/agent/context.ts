import { getUser } from "@/lib/db";
import { aiMode } from "@/lib/ai/provider";
import { getAutopilot, updateAutopilot } from "@/lib/store/autopilot";
import { agentNow, findTask, logActivity } from "@/lib/store/core";
import type { AgentContext, ToolName, ToolResult } from "./contract";
import { getApprovalHandler, getTool } from "./registry";
import type { TaskStatus } from "@/lib/types/core";

export async function buildContext(userId: string): Promise<AgentContext> {
  const user = await getUser(userId);
  if (!user) throw new Error(`Unknown user ${userId}`);
  const state = await getAutopilot(userId);
  return {
    userId,
    user,
    mode: aiMode(),
    state,
    now: agentNow(state),
    update: (fn) => updateAutopilot(userId, fn),
    call: (name, input) => runTool(userId, name, input ?? {}),
  };
}

/** Run one tool by name. Unknown/unbuilt tools return ok:false instead of throwing. */
export async function runTool(userId: string, name: ToolName, input: unknown = {}): Promise<ToolResult> {
  const tool = getTool(name);
  if (!tool) return { ok: false, summary: `Tool ${name} is not available yet.` };
  const ctx = await buildContext(userId);
  const parsed = tool.input.safeParse(input);
  if (!parsed.success) return { ok: false, summary: `Bad input for ${name}: ${parsed.error.message}` };
  try {
    return await tool.run(ctx, parsed.data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await ctx.update((s) => {
      logActivity(s, { kind: "system", status: "failed", title: `Something went wrong (${name})`, detail: msg });
    });
    return { ok: false, summary: `${name} failed: ${msg}` };
  }
}

/**
 * The owner answered an approval task. Marks it resolved, then runs the owning module's handler.
 * decision: "approved" | "rejected" | "chosen" (with choiceId). ownerNote = "change something" text.
 */
export async function resolveTask(
  userId: string,
  taskId: string,
  decision: Extract<TaskStatus, "approved" | "rejected" | "chosen">,
  opts: { choiceId?: string; ownerNote?: string } = {},
): Promise<ToolResult> {
  const task = await updateAutopilot(userId, (s) => {
    const t = findTask(s, taskId);
    if (!t || t.status !== "pending") return null;
    t.status = decision;
    t.resolvedAt = agentNow(s).toISOString();
    t.choiceId = opts.choiceId;
    t.ownerNote = opts.ownerNote;
    return { ...t };
  });
  if (!task) return { ok: false, summary: "This request was already answered or no longer exists." };

  const handler = getApprovalHandler(task.type);
  if (!handler) return { ok: true, summary: "Saved. (No handler for this task type yet.)" };
  const ctx = await buildContext(userId);
  try {
    return await handler(ctx, task);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, summary: `Handling your answer failed: ${msg}` };
  }
}
