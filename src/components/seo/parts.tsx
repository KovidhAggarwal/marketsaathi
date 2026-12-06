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
    <div className="card p-4 sm:p-5">
      <p className="flex items-center gap-1.5 text-[13px] font-medium text-muted">
        {icon && <span aria-hidden="true" className="text-sm grayscale-[0.2]">{icon}</span>}
        {label}
      </p>
      <p className="tabular mt-2.5 font-display text-[1.75rem] font-semibold leading-none tracking-[-0.025em] text-foreground">{value}</p>
      {sub && <p className="mt-2 text-xs leading-relaxed text-muted">{sub}</p>}
    </div>
  );
}

/** Horizontal CSS bar, value relative to max. */
export function Bar({ value, max, tone = "brand", label, right }: { value: number; max: number; tone?: "brand" | "ok" | "accent" | "red"; label?: ReactNode; right?: ReactNode }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  const color = { brand: "bg-brand", ok: "bg-ok", accent: "bg-accent", red: "bg-danger" }[tone];
  return (
    <div>
      {(label || right) && (
        <div className="mb-1.5 flex justify-between gap-3 text-sm">
          <span className="min-w-0 text-ink-2">{label}</span>
          <span className="tabular shrink-0 text-muted">{right}</span>
        </div>
      )}
      <div className="h-2 overflow-hidden rounded-full bg-surface-2">
        <div className={`h-full rounded-full ${color} transition-[width] duration-500`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="text-base font-semibold tracking-[-0.01em] text-foreground">{children}</h2>;
}
