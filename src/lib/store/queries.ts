import { randomUUID } from "crypto";
import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import { db, rows } from "../db/client";
import * as t from "../db/schema";
import type { ActivityEvent, ApprovalTask, AutopilotMode, AutopilotSettings, Campaign, Post, PostStatus, TaskStatus } from "../types/core";
import type { Contact, Message } from "../types/crm";
import type { MediaAsset } from "../types/content";
import { ts } from "./collections";

// ROW-LEVEL HOT PATHS: indexed single-table reads/writes for the screens and loops that run most
// often (live feed polling every few seconds, the pending badge on every page, lists). They never
// load the whole autopilot state. Ordering matches the arrays the compat layer builds (ord asc).

export type CoreHeader = {
  settings: AutopilotSettings;
  clockOffsetDays: number;
  lastRunAt?: string;
};

/** Settings + clock for one business (one row). */
export async function getCoreHeader(businessId: string): Promise<CoreHeader> {
  const [r] = await (await db()).select().from(t.autopilotSettings).where(eq(t.autopilotSettings.businessId, businessId)).limit(1);
  const extra = (r?.extra as { core?: { settingsExtra?: object } } | undefined)?.core?.settingsExtra ?? {};
  return {
    settings: {
      ...(extra as object),
      mode: (r?.mode ?? "approve_all") as AutopilotMode,
      paused: r?.paused ?? false,
      adDailyMaxInr: r?.adDailyMaxInr ?? 300,
      adMonthlyMaxInr: r?.adMonthlyMaxInr ?? 6000,
      notifyOnWhatsApp: r?.notifyOnWhatsapp ?? true,
    },
    clockOffsetDays: r?.clockOffsetDays ?? 0,
    lastRunAt: r?.lastRunAt ? new Date(r.lastRunAt).toISOString() : undefined,
  };
}

/** Newest-first activity feed page. */
export async function listActivity(businessId: string, limit = 60): Promise<ActivityEvent[]> {
  const r = await (await db())
    .select({ data: t.activity.data })
    .from(t.activity)
    .where(eq(t.activity.businessId, businessId))
    .orderBy(asc(t.activity.ord), desc(t.activity.at))
    .limit(limit);
  return r.map((x) => x.data as ActivityEvent);
}

/**
 * Append one feed line without loading the business's state (e.g. from a webhook or a fan-out).
 * It goes on top: ord = current lowest - 1.
 */
export async function appendActivity(businessId: string, e: Omit<ActivityEvent, "id"> & { id?: string }): Promise<ActivityEvent> {
  const event: ActivityEvent = { ...e, id: e.id ?? randomUUID() };
  const [m] = await rows<{ min: number | null }>(sql`SELECT min(ord) AS min FROM activity WHERE business_id = ${businessId}`);
  const ord = (m?.min == null ? 0 : Number(m.min)) - 1;
  await (await db()).insert(t.activity).values({
    businessId,
    id: event.id,
    at: ts(event.at) ?? new Date().toISOString(),
    ord,
    kind: event.kind,
    status: event.status,
    taskId: event.taskId ?? null,
    data: event,
  });
  return event;
}

export async function countTasks(businessId: string, status: TaskStatus = "pending"): Promise<number> {
  const [r] = await (await db())
    .select({ n: count() })
    .from(t.tasks)
    .where(and(eq(t.tasks.businessId, businessId), eq(t.tasks.status, status)));
  return Number(r?.n ?? 0);
}

export async function listTasks(businessId: string, opts: { status?: TaskStatus; limit?: number } = {}): Promise<ApprovalTask[]> {
  const where = opts.status ? and(eq(t.tasks.businessId, businessId), eq(t.tasks.status, opts.status)) : eq(t.tasks.businessId, businessId);
  const r = await (await db()).select({ data: t.tasks.data }).from(t.tasks).where(where).orderBy(asc(t.tasks.ord)).limit(opts.limit ?? 500);
  return r.map((x) => x.data as ApprovalTask);
}

export async function taskType(businessId: string, taskId: string): Promise<string | null> {
  const [r] = await (await db())
    .select({ type: t.tasks.type })
    .from(t.tasks)
    .where(and(eq(t.tasks.businessId, businessId), eq(t.tasks.id, taskId)))
    .limit(1);
  return r?.type ?? null;
}

export async function activeCampaignRow(businessId: string): Promise<Campaign | null> {
  const [r] = await (await db())
    .select({ data: t.campaigns.data })
    .from(t.campaigns)
    .where(and(eq(t.campaigns.businessId, businessId), eq(t.campaigns.status, "active")))
    .orderBy(asc(t.campaigns.ord))
    .limit(1);
  return (r?.data as Campaign | undefined) ?? null;
}

export async function listPosts(businessId: string, opts: { statuses?: PostStatus[]; limit?: number } = {}): Promise<Post[]> {
  const where = opts.statuses?.length
    ? and(eq(t.posts.businessId, businessId), inArray(t.posts.status, opts.statuses))
    : eq(t.posts.businessId, businessId);
  const r = await (await db()).select({ data: t.posts.data }).from(t.posts).where(where).orderBy(asc(t.posts.ord)).limit(opts.limit ?? 500);
  return r.map((x) => x.data as Post);
}

/** Contacts without their messages (list screens). */
export async function listContacts(businessId: string, limit = 1000): Promise<Omit<Contact, "messages">[]> {
  const r = await (await db()).select({ data: t.contacts.data }).from(t.contacts).where(eq(t.contacts.businessId, businessId)).orderBy(asc(t.contacts.ord)).limit(limit);
  return r.map((x) => x.data as Omit<Contact, "messages">);
}

/** One contact with its conversation. */
export async function getContact(businessId: string, contactId: string): Promise<Contact | null> {
  const d = await db();
  const [c] = await d
    .select({ data: t.contacts.data })
    .from(t.contacts)
    .where(and(eq(t.contacts.businessId, businessId), eq(t.contacts.id, contactId)))
    .limit(1);
  if (!c) return null;
  const msgs = await d
    .select({ data: t.messages.data })
    .from(t.messages)
    .where(and(eq(t.messages.businessId, businessId), eq(t.messages.contactId, contactId)))
    .orderBy(asc(t.messages.ord));
  return { ...(c.data as Omit<Contact, "messages">), messages: msgs.map((m) => m.data as Message) };
}

export async function getMediaAsset(businessId: string, mediaId: string): Promise<MediaAsset | null> {
  const [r] = await (await db())
    .select({ data: t.media.data })
    .from(t.media)
    .where(and(eq(t.media.businessId, businessId), eq(t.media.id, mediaId)))
    .limit(1);
  return (r?.data as MediaAsset | undefined) ?? null;
}
