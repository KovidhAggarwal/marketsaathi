import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";

// Shared live-AI helper for every module. Only call it when aiMode() === "live";
// mock paths must never touch the network.

export const LIGHT_MODEL = process.env.CLAUDE_LIGHT_MODEL ?? "claude-haiku-5-5";
export const HEAVY_MODEL = process.env.CLAUDE_HEAVY_MODEL ?? "claude-sonnet-5-5";

// Kept identical on every call so prompt caching can reuse it.
export const SYSTEM_PROMPT = `You are MarketSaathi, an AI marketing agent working for small business owners in India.
Write in simple, warm, practical language. Prefer cheap, do-it-yourself actions on Instagram, Facebook, WhatsApp and Google.
Use ₹ for money. Never invent statistics, reviews or facts. If you are unsure, say so plainly.
Content must use the owner's real photos and footage; never describe fake people or fake testimonials.`;

let client: Anthropic | null = null;
export function claude() {
  client ??= new Anthropic();
  return client;
}

/** One structured Claude call that returns data matching `schema`. Throws on refusal/truncation. */
export async function askStructured<S extends z.ZodType>(opts: {
  schema: S;
  prompt: string;
  model?: string;
  maxTokens?: number;
  effort?: "low" | "medium" | "high";
}): Promise<z.infer<S>> {
  const model = opts.model ?? LIGHT_MODEL;
  const isSonnet55 = model === "claude-sonnet-5-5";
  const response = await claude().beta.messages.parse({
    model,
    max_tokens: opts.maxTokens ?? 8000,
    system: SYSTEM_PROMPT,
    cache_control: { type: "ephemeral" },
    output_config: { effort: opts.effort ?? "low", format: betaZodOutputFormat(opts.schema) },
    // On a safety decline, Sonnet 5.5 requests retry on a fallback model automatically.
    ...(isSonnet55
      ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
      : {}),
    messages: [{ role: "user", content: opts.prompt }],
  });

  if (response.stop_reason === "refusal") {
    throw new Error("The AI declined this request.");
  }
  if (response.stop_reason === "max_tokens" || !response.parsed_output) {
    throw new Error("The AI answer was cut off or malformed. Please try again.");
  }
  return response.parsed_output as z.infer<S>;
}
