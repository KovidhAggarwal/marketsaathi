"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FeedData } from "@/agent/runtime/feed";
import type { ActivityEvent } from "@/lib/types/core";
import { setPaused } from "@/app/(app)/autopilot/actions";
import { Icon } from "@/components/ui/Icon";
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
  const blocked = !!busy || working || paused;

  return (
    <div className="space-y-6">
      <section className="card overflow-hidden">
        <div className="flex flex-col gap-4 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {paused ? (
                <span className="badge">
                  <Icon name="pause" size={12} /> Paused
                </span>
              ) : (
                <span className="badge badge-ok">
                  <span className="relative flex h-1.5 w-1.5">
                    {working && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-60" />}
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-ok" />
                  </span>
                  {working ? "Working now" : "Agent is on"}
                </span>
              )}
              <span className={mode.cls}>{mode.label}</span>
              {feed.pendingCount > 0 && (
                <Link href="/approvals" className="badge badge-warn hover:underline">
                  <Icon name="hand" size={12} /> {feed.pendingCount} waiting for you
                </Link>
              )}
            </div>
            <p className="mt-3 text-sm text-muted">
              Agent date <b className="font-semibold text-foreground">{formatDay(feed.now)}</b>
              {feed.clockOffsetDays > 0 && <span className="text-subtle"> · demo +{feed.clockOffsetDays} days</span>}
              {feed.lastRunAt && (
                <span className="text-subtle">
                  {" "}
                  · last run {formatDay(feed.lastRunAt)}, {formatTime(feed.lastRunAt)}
                </span>
              )}
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <button className="btn btn-primary max-sm:flex-1" disabled={blocked} onClick={() => post("run")}>
              {busy === "run" ? <Spinner /> : <Icon name="play" size={15} />} {busy === "run" ? "Working…" : "Run now"}
            </button>
            <button className="btn btn-ghost max-sm:flex-1" disabled={!!busy} onClick={togglePause}>
              <Icon name={paused ? "play" : "pause"} size={15} /> {paused ? "Turn on" : "Pause"}
            </button>
          </div>
        </div>
        <div className="flex flex-col gap-2 border-t border-line bg-surface-2/60 px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="text-xs leading-relaxed text-muted">
            <b className="font-semibold text-ink-2">Demo clock.</b> &ldquo;Skip&rdquo; runs a full day of work for each day, so you can
            see a whole campaign in a minute.
          </p>
          <div className="flex shrink-0 gap-2">
            <button className="btn btn-plain btn-sm" disabled={blocked} onClick={() => post("ff1")}>
              {busy === "ff1" ? <Spinner /> : <Icon name="forward" size={14} />} Skip 1 day
            </button>
            <button className="btn btn-plain btn-sm" disabled={blocked} onClick={() => post("ff7")}>
              {busy === "ff7" ? <Spinner /> : <Icon name="forward" size={14} />} Skip 7 days
            </button>
          </div>
        </div>
        {msg && (
          <p className={`border-t border-line px-5 py-3 text-sm sm:px-6 ${msg.ok ? "text-ok" : "text-danger"}`}>{msg.text}</p>
        )}
      </section>

      <section className="card p-5 sm:p-6">
        <p className="eyebrow">Current campaign</p>
        {feed.campaign ? (
          <div className="mt-2">
            <p className="font-display text-xl font-semibold text-foreground sm:text-[1.4rem]">{feed.campaign.name}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
              <span className="badge">
                <Icon name="calendar" size={12} /> {feed.campaign.startDate} → {feed.campaign.endDate}
              </span>
              {feed.campaign.offer && <span className="badge badge-brand">Offer: {feed.campaign.offer}</span>}
            </div>
            <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-ink-2">{feed.campaign.angle}</p>
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted">
            No campaign running yet. The agent will suggest a few ideas; you pick one on the{" "}
            <Link href="/approvals" className="link">Approvals</Link> page.
          </p>
        )}
      </section>

      <section>
        <div className="mb-3 flex items-end justify-between">
          <h2 className="text-base font-semibold tracking-[-0.01em]">What the agent is doing</h2>
        </div>
        {feed.activity.length === 0 ? (
          <div className="card flex flex-col items-center px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-brand">
              <Icon name="sparkle" size={22} />
            </span>
            <p className="mt-4 font-semibold">Nothing yet</p>
            <p className="mt-1 text-sm text-muted">
              Tap <b className="text-foreground">Run now</b> to let the agent start today&apos;s work.
            </p>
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
    <div className="space-y-5">
      {/* Demo fast-forward interleaves agent dates with real-time events, so a day can appear twice. */}
      {groups.map((g, i) => (
        <div key={`${g.day}-${i}`}>
          <p className="eyebrow mb-2 px-1">{g.day}</p>
          <ul className="card divide-y divide-line overflow-hidden">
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
    <li className={`flex items-start gap-3 px-4 py-3.5 sm:px-5 ${e.status === "waiting" ? "bg-accent-soft/40" : ""}`}>
      <span
        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${status.cls}`}
        title={status.label}
      >
        {e.status === "running" ? (
          <Spinner />
        ) : e.status === "failed" ? (
          <Icon name="alert" size={15} />
        ) : e.status === "waiting" ? (
          <Icon name="hand" size={15} />
        ) : (
          <Icon name={kind.ic} size={15} />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium leading-snug text-foreground">{e.title}</p>
        {e.detail && <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{e.detail}</p>}
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
          <span className={kind.cls}>{kind.label}</span>
          <span className="tabular text-subtle">{formatTime(e.at)}</span>
          {e.status === "waiting" && <span className="font-semibold text-accent">Needs your OK</span>}
          {e.status === "failed" && <span className="font-semibold text-danger">Problem</span>}
        </div>
      </div>
      {e.href && (
        <Link
          href={e.href}
          className={`shrink-0 ${e.status === "waiting" ? "btn btn-primary btn-sm" : "btn btn-plain btn-sm"}`}
        >
          {e.status === "waiting" ? "Answer" : "View"}
          <Icon name="arrowRight" size={13} />
        </Link>
      )}
    </li>
  );
}

function Spinner() {
  return (
    <span
      className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent opacity-80"
      aria-label="Working"
    />
  );
}
