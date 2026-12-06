import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { withTx, type Db } from "../db/client";
import * as t from "../db/schema";
import { defaultAutopilotState, hydrateAutopilotState, type AutopilotState } from "../types/autopilot";
import type { AutopilotMode, AutopilotSettings } from "../types/core";
import type { GoogleProfile } from "../types/intel";
import { assignOrds, COLLECTIONS, type CollectionDef, type CollectionTable } from "./collections";

// COMPATIBILITY LAYER. Modules keep using the in-memory AutopilotState object:
//   getAutopilot(id)            -> loads it from ~15 tables in one consistent snapshot
//   updateAutopilot(id, fn)     -> locks the business, loads, runs fn, then writes back ONLY the
//                                  rows that changed (diff per array item), in one transaction.
// Hot read paths (live feed, pending badge, lists) should use ./queries.ts instead, which reads
// single tables with indexed queries and never loads the whole state.

type Snapshot = {
  rows: Map<string, Map<string, { json: string; ord: number }>>;
  settings: string;
  extra: string;
  google: string;
  hasGoogle: boolean;
};

const SETTINGS_KEYS = ["mode", "paused", "adDailyMaxInr", "adMonthlyMaxInr", "notifyOnWhatsApp"] as const;

/** The state minus everything that has its own table/column: small leftovers stored as JSON. */
function residual(s: AutopilotState) {
  /* eslint-disable @typescript-eslint/no-unused-vars */
  const { settings, clockOffsetDays, lastRunAt, activity, tasks, campaigns, posts, ...core } = s.core;
  const { media, ...content } = s.content;
  const { connections, ads, ...publishing } = s.publishing;
  const { contacts, broadcasts, ...crm } = s.crm;
  const { insights, reports, google, ...intel } = s.intel;
  /* eslint-enable @typescript-eslint/no-unused-vars */
  const settingsExtra: Record<string, unknown> = { ...settings };
  for (const k of SETTINGS_KEYS) delete settingsExtra[k];
  return {
    core: Object.keys(settingsExtra).length ? { ...core, settingsExtra } : core,
    content,
    publishing,
    crm,
    intel,
  };
}

type SettingsRow = typeof t.autopilotSettings.$inferSelect;

function settingsCols(s: AutopilotState) {
  const x = s.core.settings;
  return {
    mode: x.mode,
    paused: !!x.paused,
    adDailyMaxInr: Math.round(Number(x.adDailyMaxInr) || 0),
    adMonthlyMaxInr: Math.round(Number(x.adMonthlyMaxInr) || 0),
    notifyOnWhatsapp: !!x.notifyOnWhatsApp,
    clockOffsetDays: Math.round(Number(s.core.clockOffsetDays) || 0),
    lastRunAt: s.core.lastRunAt ?? null,
  };
}

const iso = (v: string | null) => (v ? new Date(v).toISOString() : undefined);

async function loadState(d: Db, businessId: string): Promise<{ state: AutopilotState; snap: Snapshot; exists: boolean }> {
  const [settingsRow] = await d.select().from(t.autopilotSettings).where(eq(t.autopilotSettings.businessId, businessId)).limit(1);
  const [googleRow] = await d.select().from(t.googleProfiles).where(eq(t.googleProfiles.businessId, businessId)).limit(1);

  const extra = (settingsRow?.extra ?? {}) as Partial<ReturnType<typeof residual>> & { core?: { settingsExtra?: object } };
  const { settingsExtra, ...coreExtra } = (extra.core ?? {}) as { settingsExtra?: object };
  const saved = {
    core: {
      ...coreExtra,
      ...(settingsRow ? settingsFrom(settingsRow, settingsExtra) : {}),
    },
    content: extra.content,
    publishing: extra.publishing,
    crm: extra.crm,
    intel: { ...extra.intel, google: (googleRow?.data as GoogleProfile | undefined) ?? null },
  } as Partial<AutopilotState>;
  const state = hydrateAutopilotState(saved);

  const snap: Snapshot = { rows: new Map(), settings: "", extra: "", google: "", hasGoogle: !!googleRow };
  for (const def of COLLECTIONS) {
    const table = def.table as CollectionTable;
    let q = d
      .select()
      .from(def.table)
      .where(eq(table.businessId, businessId))
      .orderBy(asc(table.ord), ...(def.name === "activity" ? [desc(t.activity.at)] : []))
      .$dynamic();
    if (def.loadLimit) q = q.limit(def.loadLimit);
    const got = (await q) as { id: string; ord: number; data: unknown; [k: string]: unknown }[];
    def.inject(state, got.map((r) => ({ data: r.data, cols: r })));
    const m = new Map<string, { json: string; ord: number }>();
    snap.rows.set(def.name, m);
    for (const r of got) m.set(r.id, { json: "", ord: r.ord });
  }
  // JSON fingerprints taken from the extracted items so that the diff compares like with like.
  for (const def of COLLECTIONS) {
    const m = snap.rows.get(def.name)!;
    for (const it of def.extract(state)) {
      const k = m.get(it.id);
      if (k) k.json = JSON.stringify(it.data);
    }
  }
  snap.settings = JSON.stringify(settingsCols(state));
  snap.extra = JSON.stringify(residual(state));
  snap.google = JSON.stringify(state.intel.google);
  return { state, snap, exists: !!settingsRow };
}

function settingsFrom(r: SettingsRow, settingsExtra?: object): Partial<AutopilotState["core"]> {
  const settings: AutopilotSettings = {
    ...(settingsExtra as object),
    mode: r.mode as AutopilotMode,
    paused: r.paused,
    adDailyMaxInr: r.adDailyMaxInr,
    adMonthlyMaxInr: r.adMonthlyMaxInr,
    notifyOnWhatsApp: r.notifyOnWhatsapp,
  };
  return { settings, clockOffsetDays: r.clockOffsetDays, lastRunAt: iso(r.lastRunAt) };
}

/* eslint-disable @typescript-eslint/no-explicit-any -- generic writes over the collection tables */
async function saveCollection(d: Db, businessId: string, def: CollectionDef, state: AutopilotState, before: Map<string, { json: string; ord: number }>) {
  const table = def.table as CollectionTable;
  const seen = new Set<string>();
  const items = def.extract(state).filter((it) => (seen.has(it.id) ? false : (seen.add(it.id), true)));
  const known = new Map<string, number>();
  for (const [id, v] of before) known.set(id, v.ord);
  const ords = assignOrds(items, known);

  const inserts: Record<string, unknown>[] = [];
  for (const it of items) {
    const ord = ords.get(it.id)!;
    const json = JSON.stringify(it.data);
    const prev = before.get(it.id);
    if (!prev) {
      inserts.push({ businessId, id: it.id, ord, data: it.data, ...it.cols });
    } else if (prev.json !== json || prev.ord !== ord) {
      const set: Record<string, unknown> = { ord, data: it.data, ...it.cols };
      if (def.hasUpdatedAt) set.updatedAt = sql`now()`;
      await d.update(def.table).set(set as any).where(and(eq(table.businessId, businessId), eq(table.id, it.id)));
    }
  }
  for (let i = 0; i < inserts.length; i += 500) {
    await d.insert(def.table).values(inserts.slice(i, i + 500) as any);
  }
  if (!def.appendOnly) {
    const gone = [...before.keys()].filter((id) => !seen.has(id));
    for (let i = 0; i < gone.length; i += 500) {
      await d.delete(def.table).where(and(eq(table.businessId, businessId), inArray(table.id, gone.slice(i, i + 500))));
    }
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */

async function saveState(d: Db, businessId: string, state: AutopilotState, snap: Snapshot) {
  for (const def of COLLECTIONS) await saveCollection(d, businessId, def, state, snap.rows.get(def.name)!);

  const settings = JSON.stringify(settingsCols(state));
  const extra = JSON.stringify(residual(state));
  if (settings !== snap.settings || extra !== snap.extra) {
    await d
      .update(t.autopilotSettings)
      .set({ ...settingsCols(state), extra: residual(state), updatedAt: sql`now()` })
      .where(eq(t.autopilotSettings.businessId, businessId));
  }
  const google = JSON.stringify(state.intel.google);
  if (google !== snap.google) {
    if (state.intel.google) {
      await d
        .insert(t.googleProfiles)
        .values({ businessId, data: state.intel.google })
        .onConflictDoUpdate({ target: t.googleProfiles.businessId, set: { data: state.intel.google, updatedAt: sql`now()` } });
    } else if (snap.hasGoogle) {
      await d.delete(t.googleProfiles).where(eq(t.googleProfiles.businessId, businessId));
    }
  }
}

/** Read-only snapshot of a business's autopilot state (consistent across all its tables). */
export async function getAutopilot(userId: string): Promise<AutopilotState> {
  return withTx(async (d) => (await loadState(d, userId)).state, { readOnly: true });
}

/**
 * Atomic read-modify-write of a business's autopilot state. The business is row-locked for the
 * duration, so concurrent updates (web request + worker) queue up instead of overwriting.
 * RULE: mutate only your module's slice, plus core via the helpers in ./core.ts. Do slow work
 * (AI, ffmpeg, sharp, network) BEFORE calling this: the lock is held while fn runs.
 */
export function updateAutopilot<T>(userId: string, fn: (state: AutopilotState) => T | Promise<T>): Promise<T> {
  return withTx(async (d) => {
    await d.insert(t.autopilotSettings).values({ businessId: userId }).onConflictDoNothing();
    await d.execute(sql`SELECT 1 FROM autopilot_settings WHERE business_id = ${userId} FOR UPDATE`);
    const { state, snap } = await loadState(d, userId);
    const result = await fn(state);
    await saveState(d, userId, state, snap);
    return result;
  });
}

/** Write a whole state object for a business (importer, tests): diffed against what is stored. */
export async function replaceAutopilot(userId: string, next: Partial<AutopilotState> | undefined) {
  await updateAutopilot(userId, (s) => {
    const h = hydrateAutopilotState(next);
    Object.assign(s, h);
  });
}

export { defaultAutopilotState };
