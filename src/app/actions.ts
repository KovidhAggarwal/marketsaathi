"use server";

import { randomUUID } from "crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getProvider } from "@/lib/ai/provider";
import { addCredits, NotEnoughCreditsError, withCredits } from "@/lib/credits";
import { getUser, normaliseCategory, transact, type PlanId } from "@/lib/db";
import { localISODate, upcomingFestivals } from "@/lib/festivals";
import { PLANS, TOP_UP } from "@/lib/plans";
import { OnboardingInputSchema } from "@/lib/schemas";
import { isCurrentPlaybook, PLAYBOOK_LIBRARY } from "@/lib/playbooks";
import { clearUserCookie, currentUserId, setUserCookie } from "@/lib/session";

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

function fail(err: unknown): ActionResult {
  if (err instanceof NotEnoughCreditsError) {
    return { ok: false, error: `${err.message} Top up or upgrade on the Credits page.` };
  }
  console.error(err);
  return { ok: false, error: err instanceof Error ? err.message : "Something went wrong." };
}

async function userIdOrThrow() {
  const id = await currentUserId();
  if (!id || !(await getUser(id))) throw new Error("Please start onboarding first.");
  return id;
}

function nextMonth() {
  const d = new Date();
  d.setMonth(d.getMonth() + 1);
  return localISODate(d);
}

export async function onboard(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const parsed = OnboardingInputSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { ok: false, error: "Please fill your name, product, category and city." };
  }
  try {
    const ai = await getProvider();
    const profile = await ai.brandProfile(parsed.data);
    const id = randomUUID();
    await transact((db) => {
      db.users[id] = {
        id,
        createdAt: new Date().toISOString(),
        plan: "free",
        credits: PLANS.free.monthlyCredits,
        renewsOn: nextMonth(),
        onboarding: parsed.data,
        profile,
        brandKit: null,
        chosenName: parsed.data.businessName || null,
        calendar: null,
        checklist: {},
        ledger: [
          {
            at: new Date().toISOString(),
            action: "signup",
            credits: PLANS.free.monthlyCredits,
            note: "Free plan monthly credits",
          },
        ],
      };
    });
    await setUserCookie(id);
  } catch (err) {
    return fail(err);
  }
  redirect("/autopilot");
}

export async function generateBrandKit(): Promise<ActionResult> {
  try {
    const id = await userIdOrThrow();
    const user = (await getUser(id))!;
    const ai = await getProvider();
    const kit = await withCredits(id, "brandKit", "Brand kit", () =>
      ai.brandKit(user.onboarding, user.profile!),
    );
    await transact((db) => {
      db.users[id].brandKit = kit;
      db.users[id].chosenName ??= kit.nameIdeas[0]?.name ?? null;
    });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function chooseName(name: string): Promise<ActionResult> {
  try {
    const id = await userIdOrThrow();
    await transact((db) => {
      db.users[id].chosenName = name;
    });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function generateCalendar(): Promise<ActionResult> {
  try {
    const id = await userIdOrThrow();
    const user = (await getUser(id))!;
    const ai = await getProvider();
    const start = new Date(new Date().toDateString());
    const festivals = upcomingFestivals(start, 30);
    const brandName = user.chosenName || user.onboarding.businessName || user.onboarding.ownerName;
    const calendar = await withCredits(id, "calendar", "30-day content calendar", () =>
      ai.calendar(user.onboarding, user.profile!, brandName, start, festivals),
    );
    await transact((db) => {
      db.users[id].calendar = calendar;
    });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function researchPlaybook(category: string): Promise<ActionResult> {
  const key = normaliseCategory(category);
  if (key.length < 2) return { ok: false, error: "Type a product category, e.g. spices." };
  try {
    const id = await userIdOrThrow();
    const cached = await transact((db) => db.playbooks[key] ?? null);
    if (isCurrentPlaybook(cached)) return { ok: true, message: "Loaded from the shared library: free." };

    const ai = await getProvider();
    if (ai.mode === "mock") {
      // Mock mode uses the free curated library only; never charge, never save filler.
      const book = await ai.playbook(category);
      if (book.brands.length === 0) {
        return {
          ok: false,
          error: `No curated stories for "${category}" yet. Pick one of: ${PLAYBOOK_LIBRARY.map((e) => e.label).join(", ")}. Switch on live AI to research any category with web search.`,
        };
      }
      await transact((db) => {
        db.playbooks[key] = book;
      });
      return { ok: true };
    }

    const book = await withCredits(id, "playbookNewCategory", `Playbook research: ${category}`, () =>
      ai.playbook(category),
    );
    await transact((db) => {
      db.playbooks[key] = book;
    });
    revalidatePath("/", "layout");
    return { ok: true, message: "Researched with live web search. Sources are linked under each brand." };
  } catch (err) {
    return fail(err);
  }
}

export async function toggleChecklist(key: string): Promise<ActionResult> {
  try {
    const id = await userIdOrThrow();
    await transact((db) => {
      const c = db.users[id].checklist;
      c[key] = !c[key];
    });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

// --- Test-mode billing. Replace with Razorpay checkout + webhook before launch. ---

export async function testChangePlan(plan: PlanId): Promise<ActionResult> {
  try {
    const id = await userIdOrThrow();
    const p = PLANS[plan];
    await transact((db) => {
      const u = db.users[id];
      u.plan = plan;
      u.credits = p.monthlyCredits; // monthly reset: credits don't roll over
      u.renewsOn = nextMonth();
      u.ledger.unshift({
        at: new Date().toISOString(),
        action: "plan",
        credits: p.monthlyCredits,
        note: `TEST payment: ${p.name} plan (₹${p.priceInr}), credits reset`,
      });
    });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function testTopUp(): Promise<ActionResult> {
  try {
    const id = await userIdOrThrow();
    await addCredits(id, TOP_UP.credits, `TEST payment: top-up pack (₹${TOP_UP.priceInr})`);
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function signOut() {
  await clearUserCookie();
  redirect("/");
}
