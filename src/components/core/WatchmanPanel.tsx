"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import type { WatchStatus } from "@/agent/watch-status";
import { planForMoment } from "@/app/(app)/autopilot/actions";

const ICON: Record<string, string> = {
  festival: "🪔",
  local_event: "📍",
  weather: "🌦️",
  sports: "🏏",
  shopping: "🛍️",
  trend: "📈",
  competitor: "🏪",
  news: "📰",
  performance: "📊",
};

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
      <div className="flex flex-wrap items-center gap-3 bg-[#1f1b3a] px-4 py-3 text-white">
        <span className="relative flex h-3 w-3">
          {st.on && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />}
          <span className={`relative inline-flex h-3 w-3 rounded-full ${st.on ? "bg-green-400" : "bg-gray-400"}`} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">🌙 Night Watchman {st.on ? "is on" : st.paused ? "is resting (autopilot paused)" : "is starting"}</p>
          <p className="text-xs text-white/70">
            Watching {st.city || "your area"} day and night: festivals, local events, weather, matches, salary week, sales
            {" · "}last check {ago(st.lastCheckAt, nowMs)}
            {st.on && ` · next ${inMin(st.nextCheckAt, nowMs)}`}
            {st.checks > 0 && ` · ${st.checks} checks so far`}
          </p>
        </div>
        <button className="shrink-0 rounded-lg border border-white/40 px-3 py-2 text-sm font-semibold text-white hover:bg-white/10 disabled:opacity-50" onClick={checkNow} disabled={checking || st.paused}>
          {checking ? "Checking…" : "🔦 Check now"}
        </button>
      </div>

      {msg?.id === "check" && <p className={`px-4 pt-3 text-sm ${msg.ok ? "text-ok" : "text-red-600"}`}>{msg.text}</p>}

      <div className="p-4">
        <h3 className="text-sm font-semibold text-muted">Coming up around you</h3>
        {st.upcoming.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Nothing yet. The first check runs a few seconds after the server starts, or tap Check now.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {st.upcoming.map((u) => (
              <li key={u.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start">
                <span className="w-20 shrink-0 text-xs font-semibold text-brand">{whenLabel(u.daysAway)}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {ICON[u.source] ?? "•"} {u.title}
                    {u.simulated && (
                      <span className="ml-2 rounded-full border border-dashed border-muted px-2 py-0.5 text-[11px] text-muted" title="Example signal until live data is switched on">
                        example
                      </span>
                    )}
                  </p>
                  {u.suggestion && <p className="mt-0.5 text-sm text-muted">💡 {u.suggestion}</p>}
                  {u.url && (
                    <a href={u.url} target="_blank" rel="noreferrer" className="text-xs text-brand underline">
                      Source
                    </a>
                  )}
                  {msg?.id === u.id && <p className={`mt-1 text-sm ${msg.ok ? "text-ok" : "text-red-600"}`}>{msg.text}</p>}
                </div>
                <button className="btn btn-ghost shrink-0 text-sm" onClick={() => plan(u.id)} disabled={planning}>
                  Plan for this
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
