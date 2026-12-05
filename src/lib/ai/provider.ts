import type {
  BrandKit,
  BrandProfile,
  ContentCalendar,
  OnboardingInput,
  Playbook,
} from "../schemas";
import type { Festival } from "../festivals";

export interface AIProvider {
  readonly mode: "mock" | "live";
  brandProfile(input: OnboardingInput): Promise<BrandProfile>;
  brandKit(input: OnboardingInput, profile: BrandProfile): Promise<BrandKit>;
  calendar(
    input: OnboardingInput,
    profile: BrandProfile,
    brandName: string,
    startDate: Date,
    festivals: Festival[],
  ): Promise<ContentCalendar>;
  playbook(category: string): Promise<Playbook>;
}

/**
 * AI_MODE=live plus an ANTHROPIC_API_KEY uses real Claude calls.
 * Anything else uses free mock answers, so the whole app can be built and tested at ₹0.
 */
export async function getProvider(): Promise<AIProvider> {
  if (process.env.AI_MODE === "live" && process.env.ANTHROPIC_API_KEY) {
    const { ClaudeProvider } = await import("./claude");
    return new ClaudeProvider();
  }
  const { MockProvider } = await import("./mock");
  return new MockProvider();
}

export function aiMode(): "mock" | "live" {
  return process.env.AI_MODE === "live" && process.env.ANTHROPIC_API_KEY ? "live" : "mock";
}
