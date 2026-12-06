import { aiMode } from "@/lib/ai/provider";
import { MockRuntime } from "./mock";
import type { AgentRuntime } from "./types";

export { MockRuntime, istDayOfWeek } from "./mock";
export * from "./types";

/** Live Claude planner when AI_MODE=live + key; otherwise the free scripted routine. */
export async function getRuntime(): Promise<AgentRuntime> {
  if (aiMode() === "live") {
    const { ClaudeRuntime } = await import("./claude");
    return new ClaudeRuntime();
  }
  return new MockRuntime();
}
