import type { ReactNode } from "react";

export function Stars({ rating, size = "text-base" }: { rating: number; size?: string }) {
  const full = Math.round(rating);
  return (
    <span className={`${size} tracking-tight text-accent`} aria-label={`${rating} out of 5 stars`}>
      {"★".repeat(full)}
      <span className="text-line">{"★".repeat(5 - full)}</span>
    </span>
  );
}

export function SimBadge() {
  return (
    <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs font-medium text-brand" title="Real Google connection comes after Google approves the app">
      Simulated
    </span>
  );
}

export function Stat({ label, value, sub, icon }: { label: string; value: string; sub?: string; icon?: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs text-muted">
        {icon} {label}
      </p>
      <p className="mt-1 font-display text-2xl font-bold">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
    </div>
  );
}

/** Horizontal CSS bar, value relative to max. */
export function Bar({ value, max, tone = "brand", label, right }: { value: number; max: number; tone?: "brand" | "ok" | "accent" | "red"; label?: ReactNode; right?: ReactNode }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  const color = { brand: "bg-brand", ok: "bg-ok", accent: "bg-accent", red: "bg-red-600" }[tone];
  return (
    <div>
      {(label || right) && (
        <div className="mb-1 flex justify-between gap-2 text-sm">
          <span>{label}</span>
          <span className="text-muted">{right}</span>
        </div>
      )}
      <div className="h-3 overflow-hidden rounded-full bg-brand-soft">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="font-display text-xl font-bold">{children}</h2>;
}
