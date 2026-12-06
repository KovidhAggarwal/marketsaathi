"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import type { WatchStatus } from "@/agent/watch-status";
import { planForMoment } from "@/app/(app)/autopilot/actions";
import { Icon, type IconName } from "@/components/ui/Icon";

const ICON: Record<string, IconName> = {
  festival: "flame",
  local_event: "pin",
  weather: "globe",
  sports: "star",
  shopping: "cart",
  trend: "trend",
  competitor: "users",
  news: "book",
  performance: "chart",
};

const VISIBLE = 3;

function ago(iso: string | undefined, nowMs: number) {
  if (!iso) return "not yet";
  const min = Math.round((nowMs - new Date(iso).getTime()) / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
}

function inMin(iso: string | undefined, nowMs: number) {
  if (!iso) return "soon";
  const min = Math.round((new Date(iso).getTime() - nowMs) / 60_000);
  return min <= 0 ? "any moment" : `in ${min} min`;
}

function whenLabel(d: number | undefined) {
  if (d === undefined || d <= 0) return "Now";
  if (d === 1) return "Tomorrow";
  return `In ${d} days`;
}

export function WatchmanPanel({ initial }: { initial: WatchStatus }) {
  const [st, setSt] = useState(initial);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [msg, setMsg] = useState<{ id: string; text: string; ok: boolean } | null>(null);
  const [checking, startCheck] = useTransition();
  const [planning, startPlan] = useTransition();
  const [showAll, setShowAll] = useState(false);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/agent/watch", { cache: "no-store" });
    if (res.ok) setSt(await res.json());
    setNowMs(Date.now());
  }, []);

  useEffect(() => {
    const t = setInterval(refresh, 30_000);
    return () => clearInterval(t);
  }, [refresh]);

  const checkNow = () =>
    startCheck(async () => {
      const res = await fetch("/api/agent/watch", { method: "POST" });
      if (res.ok) {
        const body = await res.json();
        setSt(body.status);
        setMsg({ id: "check", ok: true, text: body.alerts?.length ? `New: ${body.alerts.join(" · ")}` : "All quiet. Nothing new and urgent." });
      }
      setNowMs(Date.now());
    });

  const plan = (id: string) =>
    startPlan(async () => {
      const r = await planForMoment(id);
      setMsg({ id, ok: r.ok, text: r.ok ? (r.message ?? "Done") : r.error });
    });

  return (
    <section className="card overflow-hidden">
      <div className="relative flex flex-col gap-4 overflow-hidden bg-foreground px-5 py-5 text-white sm:flex-row sm:items-center sm:px-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-[radial-gradient(circle,rgba(246,178,60,0.28),transparent_65%)]"
        />
        <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/15">
          <Icon name="moon" size={20} className="text-[#f6c86a]" />
          <span className="absolute -right-0.5 -top-0.5 flex h-3 w-3">
            {st.on && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />}
            <span className={`relative inline-flex h-3 w-3 rounded-full ring-2 ring-foreground ${st.on ? "bg-emerald-400" : "bg-white/40"}`} />
          </span>
        </span>
        <div className="relative min-w-0 flex-1">
          <p className="font-display text-lg font-semibold tracking-[-0.02em]">
            Night Watchman {st.on ? "is on" : st.paused ? "is resting" : "is starting"}
            {!st.on && st.paused && <span className="ml-2 text-sm font-normal text-white/60">(autopilot paused)</span>}
          </p>
          <p className="mt-0.5 text-[13px] leading-relaxed text-white/65">
            Watching {st.city || "your area"} day and night: festivals, local events, weather, matches, salary week, sales.
          </p>
          <p className="tabular mt-1.5 text-xs text-white/45">
            Last check {ago(st.lastCheckAt, nowMs)}
            {st.on && ` · next ${inMin(st.nextCheckAt, nowMs)}`}
            {st.checks > 0 && ` · ${st.checks} checks so far`}
          </p>
        </div>
        <button
          className="relative inline-flex shrink-0 items-center justify-center gap-2 rounded-[0.7rem] bg-white px-4 py-2.5 text-sm font-semibold text-foreground shadow-sm transition-colors hover:bg-white/90 disabled:opacity-50"
          onClick={checkNow}
          disabled={checking || st.paused}
        >
          <Icon name="search" size={15} />
          {checking ? "Checking…" : "Check now"}
        </button>
      </div>

      {msg?.id === "check" && (
        <p className={`border-b border-line px-5 py-3 text-sm sm:px-6 ${msg.ok ? "text-ok" : "text-danger"}`}>{msg.text}</p>
      )}

      <div className="px-5 py-4 sm:px-6">
        <p className="eyebrow">Coming up around you</p>
        {st.upcoming.length === 0 ? (
          <p className="mt-3 text-sm text-muted">Nothing yet. The first check runs a few seconds after the server starts, or tap Check now.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {(showAll ? st.upcoming : st.upcoming.slice(0, VISIBLE)).map((u) => (
              <li key={u.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:gap-4">
                <div className="flex min-w-0 flex-1 gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-ink-2" aria-hidden="true">
                    <Icon name={ICON[u.source] ?? "sparkle"} size={17} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-1.5">
                      <span className={`badge ${u.daysAway === undefined || u.daysAway <= 0 ? "badge-brand" : ""}`}>{whenLabel(u.daysAway)}</span>
                      {u.simulated && (
                        <span className="badge badge-outline" title="Example signal until live data is switched on">
                          example
                        </span>
                      )}
                    </div>
                    <p className="font-medium leading-snug text-foreground">{u.title}</p>
                    {u.suggestion && (
                      <p className="mt-1 flex gap-1.5 text-sm leading-relaxed text-muted">
                        <Icon name="bulb" size={15} className="mt-0.5 shrink-0 text-accent" />
                        <span>{u.suggestion}</span>
                      </p>
                    )}
                    {u.url && (
                      <a href={u.url} target="_blank" rel="noreferrer" className="link mt-1 inline-block text-xs">
                        Source
                      </a>
                    )}
                    {msg?.id === u.id && <p className={`mt-2 text-sm ${msg.ok ? "text-ok" : "text-danger"}`}>{msg.text}</p>}
                  </div>
                </div>
                <button className="btn btn-ghost btn-sm shrink-0 self-start max-sm:ml-12" onClick={() => plan(u.id)} disabled={planning}>
                  <Icon name="sparkle" size={14} /> Plan for this
                </button>
              </li>
            ))}
          </ul>
        )}
        {st.upcoming.length > VISIBLE && (
          <button
            type="button"
            className="btn btn-plain btn-sm mt-1 w-full"
            onClick={() => setShowAll((v) => !v)}
            aria-expanded={showAll}
          >
            {showAll ? "Show less" : `Show ${st.upcoming.length - VISIBLE} more`}
            <Icon name="chevronDown" size={14} className={showAll ? "rotate-180" : ""} />
          </button>
        )}
      </div>
    </section>
  );
}
