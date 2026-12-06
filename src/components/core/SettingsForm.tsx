"use client";

import { useActionState, useState } from "react";
import type { AutopilotMode, AutopilotSettings } from "@/lib/types/core";
import { saveSettings } from "@/app/(app)/settings/actions";
import { Icon, type IconName } from "@/components/ui/Icon";

const MODES: { id: AutopilotMode; icon: IconName; title: string; text: string }[] = [
  {
    id: "approve_all",
    icon: "hand",
    title: "Ask me first",
    text: "The agent prepares everything, but nothing goes out until you tap Approve. Best for your first weeks.",
  },
  {
    id: "auto_posts",
    icon: "megaphone",
    title: "Auto posts",
    text: "Posts, replies and Google updates go out on their own. Anything that costs money (ads) or messages many customers at once still waits for you.",
  },
  {
    id: "full_auto",
    icon: "bolt",
    title: "Full autopilot",
    text: "The agent does everything by itself, always inside your ad limits below. You can still watch every step in the Live Feed.",
  },
];

export function SettingsForm({ settings }: { settings: AutopilotSettings }) {
  const [state, action, pending] = useActionState(saveSettings, null);
  const [mode, setMode] = useState<AutopilotMode>(settings.mode);

  return (
    <form action={action} className="space-y-6">
      <section className="card p-5 sm:p-6">
        <h2 className="text-base font-semibold tracking-[-0.01em] text-foreground">How much should the agent ask you?</h2>
        <div className="mt-3 grid gap-3">
          {MODES.map((m) => (
            <label
              key={m.id}
              className={`flex cursor-pointer gap-3 rounded-xl border p-4 transition-colors ${
                mode === m.id ? "border-brand bg-brand-soft/60 ring-1 ring-brand/30" : "border-line hover:border-line-strong hover:bg-surface-2/40"
              }`}
            >
              <input
                type="radio"
                name="mode"
                value={m.id}
                checked={mode === m.id}
                onChange={() => setMode(m.id)}
                className="mt-1 accent-[var(--brand)]"
              />
              <div>
                <p className="flex items-center gap-2 font-semibold text-foreground">
                  <Icon name={m.icon} size={16} className={mode === m.id ? "text-brand" : "text-muted"} /> {m.title}
                </p>
                <p className="mt-0.5 text-sm text-muted">{m.text}</p>
              </div>
            </label>
          ))}
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-base font-semibold tracking-[-0.01em] text-foreground">
          <Icon name="rupee" size={16} className="text-muted" /> Ad spending limits
        </h2>
        <p className="mt-1 text-sm text-muted">Hard limits. The agent can never spend more than this on ads, in any mode.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            <span className="font-medium text-ink-2">Per day (₹)</span>
            <input className="input mt-1" type="number" name="adDailyMaxInr" min={0} step={50} defaultValue={settings.adDailyMaxInr} required />
          </label>
          <label className="text-sm">
            <span className="font-medium text-ink-2">Per month (₹)</span>
            <input className="input mt-1" type="number" name="adMonthlyMaxInr" min={0} step={500} defaultValue={settings.adMonthlyMaxInr} required />
          </label>
        </div>
      </section>

      <section className="card divide-y divide-line px-5 sm:px-6">
        <label className="flex cursor-pointer items-start gap-3 py-4">
          <input type="checkbox" name="notifyOnWhatsApp" defaultChecked={settings.notifyOnWhatsApp} className="mt-1 accent-[var(--brand)]" />
          <span>
            <span className="font-semibold text-foreground">Tell me on WhatsApp</span>
            <span className="block text-sm text-muted">Get a WhatsApp message when the agent needs your OK, plus the Sunday report.</span>
          </span>
        </label>
        <label className="flex cursor-pointer items-start gap-3 py-4">
          <input type="checkbox" name="paused" defaultChecked={settings.paused} className="mt-1 accent-[var(--brand)]" />
          <span>
            <span className="font-semibold text-foreground">Pause autopilot</span>
            <span className="block text-sm text-muted">The agent stops all work (no posts, ads or replies) until you turn it back on.</span>
          </span>
        </label>
      </section>

      <div className="flex items-center gap-3">
        <button className="btn btn-primary btn-lg" disabled={pending}>
          {pending ? "Saving…" : "Save settings"}
        </button>
        {state && <p className={`text-sm ${state.ok ? "text-ok" : "text-danger"}`}>{state.ok ? state.message : state.error}</p>}
      </div>
    </form>
  );
}
