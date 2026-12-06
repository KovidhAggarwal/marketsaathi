"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FeedData } from "@/agent/runtime/feed";
import type { ActivityEvent } from "@/lib/types/core";
import { setPaused } from "@/app/(app)/autopilot/actions";
import { formatDay, formatTime, KIND_STYLE, MODE_BADGE, STATUS_STYLE } from "./format";

const POLL_MS = 3000;
const POLL_BUSY_MS = 2000;

type Busy = null | "run" | "ff1" | "ff7" | "pause";

export function LiveFeed({ initial }: { initial: FeedData }) {
  const [feed, setFeed] = useState<FeedData>(initial);
  const [busy, setBusy] = useState<Busy>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/agent/feed", { cache: "no-store" });
      if (res.ok) setFeed(await res.json());
    } catch {
      /* offline for a moment: try again next tick */
    }
  }, []);

  const working = busy === "run" || busy === "ff1" || busy === "ff7" || feed.running;

  useEffect(() => {
    let alive = true;
    const loop = async () => {
      await refresh();
      if (alive) timer.current = setTimeout(loop, working ? POLL_BUSY_MS : POLL_MS);
    };
    timer.current = setTimeout(loop, working ? POLL_BUSY_MS : POLL_MS);
    return () => {
      alive = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [refresh, working]);

  async function post(kind: Exclude<Busy, null | "pause">) {
    setBusy(kind);
    setMsg(null);
    try {
      const res =
        kind === "run"
          ? await fetch("/api/agent/tick", { method: "POST" })
          : await fetch("/api/agent/fast-forward", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ days: kind === "ff1" ? 1 : 7 }),
            });
      const data = (await res.json()) as { ok?: boolean; summary?: string; error?: string };
      setMsg({ ok: !!data.ok, text: data.summary ?? data.error ?? (data.ok ? "Done." : "Something went wrong.") });
    } catch {
      setMsg({ ok: false, text: "Couldn't reach the server. Check your connection." });
    } finally {
      setBusy(null);
      await refresh();
    }
  }

  async function togglePause() {
    setBusy("pause");
    const res = await setPaused(!feed.settings.paused);
    setMsg(res.ok ? { ok: true, text: res.message ?? "Saved." } : { ok: false, text: res.error });
    setBusy(null);
    await refresh();
  }

  const mode = MODE_BADGE[feed.settings.mode];
  const paused = feed.settings.paused;

  return (
    <div className="space-y-5">
      <section className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${mode.cls}`}>{mode.label}</span>
          {paused ? (
            <span className="rounded-full bg-stone-200 px-2.5 py-0.5 text-xs font-semibold text-stone-700">⏸️ Paused</span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
              <span className={`h-2 w-2 rounded-full bg-emerald-600 ${working ? "animate-pulse" : ""}`} />
              {working ? "Working now" : "On"}
            </span>
          )}
          <span className="text-muted">
            📅 Agent date: <b className="text-foreground">{formatDay(feed.now)}</b>
            {feed.clockOffsetDays > 0 && <span> (demo: +{feed.clockOffsetDays} days)</span>}
          </span>
          {feed.pendingCount > 0 && (
            <Link href="/approvals" className="ml-auto rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-white">
              ✋ {feed.pendingCount} waiting for you
            </Link>
          )}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button className="btn btn-primary" disabled={!!busy || working || paused} onClick={() => post("run")}>
            {busy === "run" ? <Spinner /> : "▶"} {busy === "run" ? "Working…" : "Run now"}
          </button>
          <button className="btn btn-ghost" disabled={!!busy || working || paused} onClick={() => post("ff1")}>
            {busy === "ff1" ? <Spinner dark /> : "⏩"} Skip 1 day
          </button>
          <button className="btn btn-ghost" disabled={!!busy || working || paused} onClick={() => post("ff7")}>
            {busy === "ff7" ? <Spinner dark /> : "⏭️"} Skip 7 days
          </button>
          <button className="btn btn-ghost ml-auto" disabled={!!busy} onClick={togglePause}>
            {paused ? "▶️ Turn on" : "⏸️ Pause"}
          </button>
        </div>
        <p className="mt-2 text-xs text-muted">
          “Skip” moves the demo clock forward and runs a full day of work for each day, so you can see a whole campaign in a minute.
          {feed.lastRunAt && <> Last run: {formatDay(feed.lastRunAt)}, {formatTime(feed.lastRunAt)}.</>}
        </p>
        {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-ok" : "text-red-700"}`}>{msg.text}</p>}
      </section>

      <section className="card p-4 sm:p-5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Current campaign</h2>
        {feed.campaign ? (
          <div className="mt-2">
            <p className="font-display text-xl font-bold">{feed.campaign.name}</p>
            <p className="mt-1 text-sm text-muted">
              {feed.campaign.startDate} → {feed.campaign.endDate}
              {feed.campaign.offer && <> · Offer: <b className="text-foreground">{feed.campaign.offer}</b></>}
            </p>
            <p className="mt-2 text-sm">{feed.campaign.angle}</p>
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted">
            No campaign running yet. The agent will suggest a few ideas; you pick one on the{" "}
            <Link href="/approvals" className="text-brand underline">Approvals</Link> page.
          </p>
        )}
      </section>

      <section>
        <h2 className="mb-2 font-semibold">What the agent is doing</h2>
        {feed.activity.length === 0 ? (
          <div className="card p-6 text-center text-sm text-muted">
            Nothing yet. Tap <b>Run now</b> to let the agent start today&apos;s work.
          </div>
        ) : (
          <ActivityTimeline events={feed.activity} />
        )}
      </section>
    </div>
  );
}

function ActivityTimeline({ events }: { events: ActivityEvent[] }) {
  const groups: { day: string; items: ActivityEvent[] }[] = [];
  for (const e of events) {
    const day = formatDay(e.at);
    const last = groups[groups.length - 1];
    if (last?.day === day) last.items.push(e);
    else groups.push({ day, items: [e] });
  }
  return (
    <div className="space-y-4">
      {groups.map((g) => (
        <div key={g.day}>
          <p className="mb-1 px-1 text-xs font-semibold uppercase tracking-wider text-muted">{g.day}</p>
          <ul className="card divide-y divide-line">
            {g.items.map((e) => (
              <ActivityRow key={e.id} e={e} />
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function ActivityRow({ e }: { e: ActivityEvent }) {
  const kind = KIND_STYLE[e.kind] ?? KIND_STYLE.system;
  const status = STATUS_STYLE[e.status] ?? STATUS_STYLE.done;
  return (
    <li className="flex items-start gap-3 p-3">
      <span
        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${status.cls}`}
        title={status.label}
      >
        {e.status === "running" ? <Spinner /> : status.icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{e.title}</p>
        {e.detail && <p className="mt-0.5 text-xs text-muted">{e.detail}</p>}
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
          <span className={`rounded-md px-1.5 py-0.5 ${kind.cls}`}>
            {kind.icon} {kind.label}
          </span>
          <span className="text-muted">{formatTime(e.at)}</span>
          {e.status === "waiting" && <span className="font-semibold text-accent">Needs your OK</span>}
        </div>
      </div>
      {e.href && (
        <Link href={e.href} className="shrink-0 text-xs font-semibold text-brand hover:underline">
          {e.status === "waiting" ? "Answer →" : "View →"}
        </Link>
      )}
    </li>
  );
}

function Spinner({ dark = false }: { dark?: boolean }) {
  return (
    <span
      className={`inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 ${dark ? "border-brand/30 border-t-brand" : "border-white/40 border-t-white"}`}
      aria-label="Working"
    />
  );
}
