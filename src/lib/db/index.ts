import { createHash } from "crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import type { BrandKit, BrandProfile, ContentCalendar, OnboardingInput, Playbook } from "../schemas";
import { categoryKind } from "../intel/profile";
import { db, withTx } from "./client";
import * as t from "./schema";

// Businesses (the legacy "User"), the credits ledger and shared playbooks, on Postgres.
// Every write touches only the rows it changes. Autopilot state lives in src/lib/store/autopilot.ts.

export { db, withTx, rows, closeDb } from "./client";

export type LedgerEntry = {
  at: string;
  action: string;
  credits: number; // negative = spent, positive = added
  note: string;
};

/** One onboarded business and its owner. `id` is the business id used everywhere as "userId". */
export type User = {
  id: string;
  createdAt: string;
  plan: PlanId;
  credits: number;
  renewsOn: string;
  onboarding: OnboardingInput;
  profile: BrandProfile | null;
  brandKit: BrandKit | null;
  chosenName: string | null;
  calendar: ContentCalendar | null;
  checklist: Record<string, boolean>;
  ledger: LedgerEntry[]; // newest first, last LEDGER_LIMIT entries
};

export type PlanId = "free" | "starter" | "growth";

const LEDGER_LIMIT = 50;

/** "  New   Delhi " -> "new delhi". The key every city-level table uses. */
export function normaliseCity(city: string) {
  return city.trim().toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim() || "unknown";
}

export function normaliseCategory(category: string) {
  return category.trim().toLowerCase();
}

const hash32 = (s: string) => createHash("sha1").update(s).digest().readUInt32BE(0);

/** Daily routines are spread over 07:00–10:59 IST so a million businesses don't all wake at 7:00. */
export function dailySlotFor(businessId: string) {
  return 7 * 60 + (hash32(businessId) % (4 * 60));
}

/** Cities are scouted in a staggered window (04:00–05:59 IST), before the daily routines start. */
export function scoutSlotFor(cityKey: string) {
  return 4 * 60 + (hash32(cityKey) % 120);
}

type BizRow = typeof t.businesses.$inferSelect;

function toUser(b: BizRow, ledger: LedgerEntry[]): User {
  return {
    id: b.id,
    createdAt: new Date(b.createdAt).toISOString(),
    plan: b.plan as PlanId,
    credits: b.credits,
    renewsOn: b.renewsOn,
    onboarding: b.onboarding as OnboardingInput,
    profile: (b.profile as BrandProfile | null) ?? null,
    brandKit: (b.brandKit as BrandKit | null) ?? null,
    chosenName: b.chosenName,
    calendar: (b.calendar as ContentCalendar | null) ?? null,
    checklist: (b.checklist as Record<string, boolean>) ?? {},
    ledger,
  };
}

export async function getUser(id: string | undefined): Promise<User | null> {
  if (!id) return null;
  const d = await db();
  const [b] = await d.select().from(t.businesses).where(eq(t.businesses.id, id)).limit(1);
  if (!b) return null;
  const ledger = await d
    .select()
    .from(t.creditLedger)
    .where(eq(t.creditLedger.businessId, id))
    .orderBy(desc(t.creditLedger.id))
    .limit(LEDGER_LIMIT);
  return toUser(
    b,
    ledger.map((l) => ({ at: new Date(l.at).toISOString(), action: l.action, credits: l.credits, note: l.note })),
  );
}

export async function userExists(id: string | undefined): Promise<boolean> {
  if (!id) return false;
  const [r] = await (await db()).select({ id: t.businesses.id }).from(t.businesses).where(eq(t.businesses.id, id)).limit(1);
  return !!r;
}

async function upsertCity(name: string) {
  const key = normaliseCity(name);
  await (await db())
    .insert(t.cities)
    .values({ cityKey: key, name: name.trim() || key, scoutSlot: scoutSlotFor(key), businesses: 1 })
    .onConflictDoUpdate({ target: t.cities.cityKey, set: { businesses: sql`${t.cities.businesses} + 1` } });
  return key;
}

/**
 * Create a business with its own org (a single owner today; an agency org can own many
 * businesses later) and its owner login. The ledger entries are stored oldest first.
 */
export async function createUser(user: User, opts: { orgId?: string } = {}): Promise<User> {
  await withTx(async (d) => {
    const orgId = opts.orgId ?? user.id;
    if (!opts.orgId) {
      await d.insert(t.orgs).values({ id: orgId, name: user.onboarding.businessName || user.onboarding.ownerName });
      await d.insert(t.users).values({ id: user.id, name: user.onboarding.ownerName });
      await d.insert(t.memberships).values({ orgId, userId: user.id, role: "owner" });
    }
    const cityKey = await upsertCity(user.onboarding.city);
    await d.insert(t.businesses).values({
      id: user.id,
      orgId,
      ownerUserId: opts.orgId ? null : user.id,
      createdAt: user.createdAt,
      plan: user.plan,
      credits: user.credits,
      renewsOn: user.renewsOn,
      onboarding: user.onboarding,
      profile: user.profile,
      brandKit: user.brandKit,
      chosenName: user.chosenName,
      calendar: user.calendar,
      checklist: user.checklist,
      cityKey,
      categoryKey: normaliseCategory(user.onboarding.category),
      categoryKind: categoryKind(user.onboarding.category, user.onboarding.product),
      dailySlot: dailySlotFor(user.id),
    });
    await d.insert(t.autopilotSettings).values({ businessId: user.id }).onConflictDoNothing();
    if (user.ledger.length) {
      await d.insert(t.creditLedger).values(
        [...user.ledger].reverse().map((l) => ({ businessId: user.id, at: l.at, action: l.action, credits: l.credits, note: l.note })),
      );
    }
  });
  return user;
}

export type UserPatch = Partial<
  Pick<User, "plan" | "credits" | "renewsOn" | "profile" | "brandKit" | "chosenName" | "calendar" | "checklist">
>;

/** Update only the given business columns. */
export async function updateUser(id: string, patch: UserPatch) {
  const set: Partial<typeof t.businesses.$inferInsert> = {};
  for (const [k, v] of Object.entries(patch)) if (v !== undefined) (set as Record<string, unknown>)[k] = v;
  if (Object.keys(set).length === 0) return;
  const res = await (await db()).update(t.businesses).set(set).where(eq(t.businesses.id, id)).returning({ id: t.businesses.id });
  if (res.length === 0) throw new Error("User not found");
}

/** Read-modify-write of one business inside a transaction (row locked), for logic like `??=`. */
export async function mutateUser<T>(id: string, fn: (u: User) => T): Promise<T> {
  return withTx(async (d) => {
    await d.execute(sql`SELECT 1 FROM businesses WHERE id = ${id} FOR UPDATE`);
    const u = await getUser(id);
    if (!u) throw new Error("User not found");
    const before = JSON.stringify(u);
    const result = fn(u);
    if (JSON.stringify(u) !== before) {
      const { plan, credits, renewsOn, profile, brandKit, chosenName, calendar, checklist } = u;
      await updateUser(id, { plan, credits, renewsOn, profile, brandKit, chosenName, calendar, checklist });
    }
    return result;
  });
}

export async function addLedgerEntry(businessId: string, e: Omit<LedgerEntry, "at"> & { at?: string }) {
  await (await db()).insert(t.creditLedger).values({ businessId, at: e.at ?? new Date().toISOString(), action: e.action, credits: e.credits, note: e.note });
}

/**
 * Atomically change credits by `delta` (negative = spend) and write the ledger line.
 * A spend that would go below zero changes nothing and returns ok:false with the balance.
 */
export async function changeCredits(
  businessId: string,
  delta: number,
  entry: { action: string; note: string },
): Promise<{ ok: boolean; credits: number }> {
  return withTx(async (d) => {
    const cond = delta < 0 ? and(eq(t.businesses.id, businessId), sql`${t.businesses.credits} >= ${-delta}`) : eq(t.businesses.id, businessId);
    const [r] = await d
      .update(t.businesses)
      .set({ credits: sql`${t.businesses.credits} + ${delta}` })
      .where(cond)
      .returning({ credits: t.businesses.credits });
    if (!r) {
      const [cur] = await d.select({ credits: t.businesses.credits }).from(t.businesses).where(eq(t.businesses.id, businessId));
      if (!cur) throw new Error("User not found");
      return { ok: false, credits: cur.credits };
    }
    if (delta !== 0) await addLedgerEntry(businessId, { ...entry, credits: delta });
    return { ok: true, credits: r.credits };
  });
}

export async function getPlaybook(category: string): Promise<Playbook | null> {
  const [r] = await (await db()).select().from(t.playbooks).where(eq(t.playbooks.categoryKey, normaliseCategory(category))).limit(1);
  return (r?.data as Playbook | undefined) ?? null;
}

export async function savePlaybook(category: string, book: Playbook) {
  const key = normaliseCategory(category);
  await (await db())
    .insert(t.playbooks)
    .values({ categoryKey: key, data: book })
    .onConflictDoUpdate({ target: t.playbooks.categoryKey, set: { data: book, updatedAt: sql`now()` } });
}

/** Ids of all active businesses (small installs and admin tools only: never page through 10 lakh here). */
export async function listBusinessIds(limit = 10_000): Promise<string[]> {
  const r = await (await db()).select({ id: t.businesses.id }).from(t.businesses).where(eq(t.businesses.status, "active")).limit(limit);
  return r.map((x) => x.id);
}
