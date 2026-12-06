import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import * as t from "../db/schema";
import type { AutopilotState } from "../types/autopilot";
import type { ActivityEvent, ApprovalTask, Campaign, Post } from "../types/core";
import type { MediaAsset } from "../types/content";
import type { Ad, Connection } from "../types/publishing";
import type { Broadcast, Contact, Message } from "../types/crm";
import type { Insight, WeeklyReport } from "../types/intel";

// How each array of the in-memory AutopilotState maps to its own table, one row per item.
// The compatibility layer (./autopilot.ts) uses these to load the arrays and to write back only
// the items that changed. Add new per-business lists here (plus a migration) instead of growing
// the `extra` JSON column.

export type Item = {
  id: string;
  data: unknown;
  /** Typed, indexed columns derived from the item (Drizzle property names). */
  cols: Record<string, unknown>;
  /** Items in the same group are ordered among themselves (messages: per contact). */
  group?: string;
};

export type CollectionDef = {
  name: string;
  table: PgTable;
  /** Rows are never deleted when they drop out of the in-memory array (the activity feed). */
  appendOnly?: boolean;
  /** Load at most this many rows (lowest ord first). Only for appendOnly tables. */
  loadLimit?: number;
  hasUpdatedAt: boolean;
  extract(s: AutopilotState): Item[];
  /** Put loaded items (in order) back into a fresh state object. */
  inject(s: AutopilotState, items: { data: unknown; cols: Record<string, unknown> }[]): void;
};

export type CollectionTable = PgTable & { businessId: PgColumn; id: PgColumn; ord: PgColumn };

/** ISO string -> value for a timestamptz column, or null when missing/invalid. */
export function ts(v: unknown): string | null {
  if (typeof v !== "string" || !v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export const MAX_ACTIVITY_LOADED = 500;

const simple = <T extends { id: string }>(
  name: string,
  table: PgTable,
  get: (s: AutopilotState) => T[],
  set: (s: AutopilotState, v: T[]) => void,
  cols: (x: T) => Record<string, unknown>,
): CollectionDef => ({
  name,
  table,
  hasUpdatedAt: true,
  extract: (s) => get(s).map((x) => ({ id: x.id, data: x, cols: cols(x) })),
  inject: (s, items) => set(s, items.map((i) => i.data as T)),
});

export const COLLECTIONS: CollectionDef[] = [
  {
    name: "activity",
    table: t.activity,
    appendOnly: true,
    loadLimit: MAX_ACTIVITY_LOADED,
    hasUpdatedAt: false,
    extract: (s) =>
      s.core.activity.map((e: ActivityEvent) => ({
        id: e.id,
        data: e,
        cols: { at: ts(e.at) ?? new Date().toISOString(), kind: e.kind, status: e.status, taskId: e.taskId ?? null },
      })),
    inject: (s, items) => {
      s.core.activity = items.map((i) => i.data as ActivityEvent);
    },
  },
  simple<ApprovalTask>("tasks", t.tasks, (s) => s.core.tasks, (s, v) => (s.core.tasks = v), (x) => ({
    type: x.type,
    status: x.status,
    createdAt: ts(x.createdAt),
  })),
  simple<Campaign>("campaigns", t.campaigns, (s) => s.core.campaigns, (s, v) => (s.core.campaigns = v), (x) => ({
    status: x.status,
    startDate: x.startDate ?? null,
    endDate: x.endDate ?? null,
  })),
  simple<Post>("posts", t.posts, (s) => s.core.posts, (s, v) => (s.core.posts = v), (x) => ({
    status: x.status,
    kind: x.kind ?? null,
    campaignId: x.campaignId ?? null,
    scheduledFor: ts(x.scheduledFor),
    publishedAt: ts(x.publishedAt),
  })),
  simple<MediaAsset>("media", t.media, (s) => s.content.media, (s, v) => (s.content.media = v), (x) => ({
    kind: x.kind,
    storageKey: x.fileName ?? null,
    sizeBytes: typeof x.sizeBytes === "number" ? Math.round(x.sizeBytes) : null,
    uploadedAt: ts(x.uploadedAt),
  })),
  {
    name: "connections",
    table: t.connections,
    hasUpdatedAt: true,
    extract: (s) => s.publishing.connections.map((c) => ({ id: c.key, data: c, cols: { status: c.status } })),
    inject: (s, items) => {
      s.publishing.connections = items.map((i) => i.data as Connection);
    },
  },
  simple<Ad>("ads", t.ads, (s) => s.publishing.ads, (s, v) => (s.publishing.ads = v), (x) => ({
    status: x.status,
    postId: x.postId ?? null,
    spendInr: Number(x.spendInr) || 0,
  })),
  {
    name: "contacts",
    table: t.contacts,
    hasUpdatedAt: true,
    extract: (s) =>
      s.crm.contacts.map((c) => {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { messages, ...rest } = c;
        return {
          id: c.id,
          data: rest,
          cols: { name: c.name ?? null, phone: c.phone ?? null, handle: c.handle ?? null, stage: c.stage, createdAt: ts(c.createdAt) },
        };
      }),
    // Messages are injected afterwards by the "messages" collection.
    inject: (s, items) => {
      s.crm.contacts = items.map((i) => ({ ...(i.data as Omit<Contact, "messages">), messages: [] }));
    },
  },
  {
    name: "messages",
    table: t.messages,
    hasUpdatedAt: true,
    extract: (s) =>
      s.crm.contacts.flatMap((c) =>
        (c.messages ?? []).map((m) => ({
          id: m.id,
          data: m,
          group: c.id,
          cols: { contactId: c.id, at: ts(m.at), direction: m.from, status: m.status ?? null },
        })),
      ),
    inject: (s, items) => {
      const byContact = new Map(s.crm.contacts.map((c) => [c.id, c]));
      for (const i of items) byContact.get(i.cols.contactId as string)?.messages.push(i.data as Message);
    },
  },
  simple<Broadcast>("broadcasts", t.broadcasts, (s) => s.crm.broadcasts, (s, v) => (s.crm.broadcasts = v), (x) => ({
    status: x.status,
  })),
  simple<Insight>("insights", t.insights, (s) => s.intel.insights, (s, v) => (s.intel.insights = v), (x) => ({
    key: x.key ?? null,
    source: x.source,
    relevance: x.relevance ?? null,
    expiresAt: ts(x.expiresAt),
  })),
  simple<WeeklyReport>("reports", t.reports, (s) => s.intel.reports, (s, v) => (s.intel.reports = v), (x) => ({
    weekStart: x.weekStart ?? null,
  })),
];

/**
 * Give every item an `ord` so that sorting by ord reproduces the array order, reusing the
 * stored ord of items that already exist (so an unshift writes ONE row, not the whole list).
 * Falls back to renumbering the group when the app re-sorted the array.
 */
export function assignOrds(items: Item[], known: Map<string, number>): Map<string, number> {
  const out = new Map<string, number>();
  const groups = new Map<string, Item[]>();
  for (const it of items) {
    const k = it.group ?? "";
    let arr = groups.get(k);
    if (!arr) groups.set(k, (arr = []));
    arr.push(it);
  }
  for (const list of groups.values()) {
    const ords: (number | undefined)[] = list.map((it) => known.get(it.id));
    if (!fill(ords)) for (let i = 0; i < ords.length; i++) ords[i] = i;
    list.forEach((it, i) => out.set(it.id, ords[i]!));
  }
  return out;
}

/** Fill undefined slots between known ords. Returns false if known ords aren't strictly increasing or there's no room. */
function fill(ords: (number | undefined)[]): boolean {
  let prev = -Infinity;
  for (const o of ords) {
    if (o === undefined) continue;
    if (!(o > prev)) return false;
    prev = o;
  }
  let i = 0;
  while (i < ords.length) {
    if (ords[i] !== undefined) {
      i++;
      continue;
    }
    let j = i;
    while (j < ords.length && ords[j] === undefined) j++;
    const k = j - i;
    const lo = i > 0 ? ords[i - 1]! : undefined;
    const hi = j < ords.length ? ords[j]! : undefined;
    for (let n = 0; n < k; n++) {
      let v: number;
      if (lo === undefined && hi === undefined) v = n;
      else if (lo === undefined) v = hi! - (k - n);
      else if (hi === undefined) v = lo + 1 + n;
      else v = lo + ((hi - lo) * (n + 1)) / (k + 1);
      ords[i + n] = v;
    }
    const before = lo ?? -Infinity;
    for (let n = 0; n < k; n++) {
      const prevV = n === 0 ? before : ords[i + n - 1]!;
      if (!(ords[i + n]! > prevV)) return false;
    }
    if (hi !== undefined && !(ords[j - 1]! < hi)) return false;
    i = j;
  }
  return true;
}
