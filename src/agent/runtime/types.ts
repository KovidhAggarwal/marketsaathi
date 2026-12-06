import type { ToolName, ToolResult } from "../contract";

/** Runs one tool for a user. Defaults to `runTool` from context.ts; tests inject stubs. */
export type ToolRunner = (userId: string, name: ToolName, input?: unknown) => Promise<ToolResult>;

export type RunStep = {
  tool: ToolName;
  ok: boolean;
  /** true when the tool isn't built yet / wasn't needed, so nothing happened. */
  skipped: boolean;
  summary: string;
};

export type RunReport = {
  runtime: "mock" | "claude";
  steps: RunStep[];
  /** One plain-language line for the activity feed. */
  summary: string;
};

export interface AgentRuntime {
  readonly name: RunReport["runtime"];
  /** Do one day's work for this user. Never throws for a single tool failing. */
  run(userId: string): Promise<RunReport>;
}

/** runTool's answer for a tool another module hasn't built yet. */
export function isNotBuilt(res: ToolResult): boolean {
  return !res.ok && /not available yet/i.test(res.summary);
}

export function toStep(tool: ToolName, res: ToolResult): RunStep {
  return { tool, ok: res.ok, skipped: isNotBuilt(res), summary: res.summary };
}

/** "Did 6 things, 3 not set up yet, 1 problem" */
export function summarizeSteps(steps: RunStep[]): string {
  const done = steps.filter((s) => s.ok).length;
  const skipped = steps.filter((s) => s.skipped).length;
  const failed = steps.filter((s) => !s.ok && !s.skipped).length;
  const parts = [`Did ${done} ${done === 1 ? "job" : "jobs"}`];
  if (skipped) parts.push(`${skipped} not set up yet`);
  if (failed) parts.push(`${failed} had a problem`);
  return parts.join(", ");
}
