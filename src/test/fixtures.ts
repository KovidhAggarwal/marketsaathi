import { mkdtempSync } from "fs";
import { tmpdir } from "os";
import path from "path";
import { randomUUID } from "crypto";
import { transact, type User } from "@/lib/db";
import { MockProvider } from "@/lib/ai/mock";
import type { OnboardingInput } from "@/lib/schemas";

/** Point the database at a fresh temp file. Call in beforeEach. */
export function useTempDb() {
  const dir = mkdtempSync(path.join(tmpdir(), "ms-test-"));
  process.env.MS_DB_PATH = path.join(dir, "db.json");
  process.env.AI_MODE = "mock";
  return dir;
}

export const DEMO_ONBOARDING: OnboardingInput = {
  ownerName: "Simran Kaur",
  businessName: "Simran's Masale",
  product: "Homemade Punjabi garam masala and pickles",
  category: "Spices",
  city: "Ludhiana",
  targetCustomer: "Working families who miss home-style food",
  priceRange: "₹150–₹400",
  monthlyBudget: "₹5,000",
  language: "Hindi + English",
  story: "My mother's recipe; relatives always ask for it at weddings.",
};

/** Creates a fully onboarded demo user (mock profile + brand kit) and returns it. */
export async function createDemoUser(overrides: Partial<OnboardingInput> = {}): Promise<User> {
  const onboarding = { ...DEMO_ONBOARDING, ...overrides };
  const ai = new MockProvider();
  const profile = await ai.brandProfile(onboarding);
  const brandKit = await ai.brandKit(onboarding, profile);
  const id = randomUUID();
  const user: User = {
    id,
    createdAt: new Date().toISOString(),
    plan: "growth",
    credits: 500,
    renewsOn: "2099-01-01",
    onboarding,
    profile,
    brandKit,
    chosenName: onboarding.businessName,
    calendar: null,
    checklist: {},
    ledger: [],
  };
  await transact((db) => {
    db.users[id] = user;
  });
  return user;
}
