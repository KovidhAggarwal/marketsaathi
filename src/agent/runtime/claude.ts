import type Anthropic from "@anthropic-ai/sdk";
import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { BetaRunnableTool } from "@anthropic-ai/sdk/lib/tools/BetaRunnableTool";
import { getUser } from "@/lib/db";
import { getAutopilot, updateAutopilot } from "@/lib/store/autopilot";
import { agentNow, logActivity } from "@/lib/store/core";
import { claude, HEAVY_MODEL, SYSTEM_PROMPT } from "@/lib/ai/structured";
import type { AgentTool, ToolName } from "../contract";
import { runTool } from "../context";
import { allTools } from "../registry";
import { businessSummary, stateSummary } from "./summary";
import { summarizeSteps, toStep, type AgentRuntime, type RunReport, type RunStep, type ToolRunner } from "./types";

/** Hard limit on tool calls per daily run, so one run can't spiral (cost + noise). */
export const MAX_TOOL_CALLS = 12;

const PLANNER_RULES = `You are running today's marketing work for this business as an autonomous agent.
Each tool is one job done by the app (research, posts, ads, customer replies, Google profile, reports).
How to work:
- Look at the state below, decide what is useful TODAY, and call the tools in a sensible order
  (research before proposing campaigns; schedule before publishing; collect metrics before boosting).
- Don't propose campaigns while one is active or the owner is still choosing one.
- Call each tool at most once unless a result clearly says to retry. You have at most ${MAX_TOOL_CALLS} tool calls.
- If a tool says it isn't available yet, skip it and carry on.
- Tools already respect the autopilot mode and ad budget caps; never try to get around them.
- Content must come from the owner's real photos and clips. Never invent footage, people or reviews.
- When you are done, reply with 1-2 short, plain sentences for the owner about what you did today.`;

/**
 * Live planner: Claude picks which tools to run via the SDK tool runner (Messages API).
 * Chosen over Managed Agents because every tool is our own server function sharing our DB.
 * Needs AI_MODE=live + ANTHROPIC_API_KEY, so it is type-checked but not exercised in tests.
 */
export class ClaudeRuntime implements AgentRuntime {
  readonly name = "claude" as const;

  constructor(
    private readonly runner: ToolRunner = runTool,
    private readonly client: () => Anthropic = claude,
  ) {}

  async run(userId: string): Promise<RunReport> {
    const user = await getUser(userId);
    if (!user) throw new Error(`Unknown user ${userId}`);
    const state = await getAutopilot(userId);
    const steps: RunStep[] = [];

    const tools = allTools().map((t) => this.wrap(userId, t, steps));
    if (tools.length === 0) {
      return { runtime: this.name, steps, summary: "No agent tools are set up yet." };
    }

    const system = [
      SYSTEM_PROMPT,
      PLANNER_RULES,
      `## Business\n${businessSummary(user)}`,
      `## Current state\n${stateSummary(state)}`,
    ].join("\n\n");

    const final = await this.client().beta.messages.toolRunner({
      model: HEAVY_MODEL,
      max_tokens: 16000,
      max_iterations: MAX_TOOL_CALLS + 2,
      system,
      tools,
      output_config: { effort: "medium" },
      ...(HEAVY_MODEL === "claude-sonnet-5-5"
        ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
        : {}),
      messages: [
        {
          role: "user",
          content: `Do today's marketing work. Agent date: ${agentNow(state).toISOString().slice(0, 10)}.`,
        },
      ],
    });

    let note = "";
    if (final.stop_reason === "refusal") note = "The AI planner stopped early on this run.";
    else
      for (const block of final.content) {
        if (block.type === "text") note += block.text;
      }

    const summary = summarizeSteps(steps);
    if (note.trim()) {
      await updateAutopilot(userId, (s) => {
        logActivity(s, { kind: "system", status: "done", title: "Agent's note for today", detail: note.trim().slice(0, 600) });
      });
    }
    return { runtime: this.name, steps, summary };
  }

  /** Expose one of our AgentTools to Claude, counting calls and recording each step. */
  private wrap(userId: string, tool: AgentTool, steps: RunStep[]): BetaRunnableTool<unknown> {
    return betaZodTool({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.input,
      run: async (input: unknown) => {
        if (steps.length >= MAX_TOOL_CALLS) {
          return `Tool limit for today (${MAX_TOOL_CALLS}) reached. Stop calling tools and write your short note for the owner.`;
        }
        const res = await this.runner(userId, tool.name as ToolName, input);
        steps.push(toStep(tool.name, res));
        console.info(`[agent ${userId}] ${tool.name}: ${res.ok ? "ok" : "not ok"} - ${res.summary}`);
        return `${res.ok ? "OK" : "NOT OK"}: ${res.summary}`;
      },
    });
  }
}
