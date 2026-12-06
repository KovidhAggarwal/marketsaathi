import type { Insight } from "@/lib/types/intel";
import { Icon, type IconName } from "@/components/ui/Icon";

const LINE_ICON: Record<Insight["source"], IconName> = {
  festival: "flame",
  trend: "trend",
  competitor: "users",
  news: "book",
  performance: "chart",
  local_event: "pin",
  weather: "globe",
  sports: "star",
  shopping: "cart",
};

const SOURCE: Record<Insight["source"], { icon: string; label: string }> = {
  festival: { icon: "🪔", label: "Festival" },
  trend: { icon: "📈", label: "Trend" },
  competitor: { icon: "🏪", label: "Competitor" },
  news: { icon: "📰", label: "News" },
  performance: { icon: "📊", label: "Your results" },
  local_event: { icon: "📍", label: "Around you" },
  weather: { icon: "🌦️", label: "Weather" },
  sports: { icon: "🏏", label: "Match day" },
  shopping: { icon: "🛍️", label: "Shopping moment" },
};

const RELEVANCE: Record<Insight["relevance"], string> = {
  high: "badge badge-brand",
  medium: "badge badge-warn",
  low: "badge",
};

export const SOURCE_META = SOURCE;

export function InsightCard({ insight }: { insight: Insight }) {
  const s = SOURCE[insight.source];
  return (
    <article className="card flex flex-col p-5">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold text-ink-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-surface-2 text-ink-2">
            <Icon name={LINE_ICON[insight.source] ?? "sparkle"} size={13} />
          </span>
          {s.label}
        </span>
        <span className={RELEVANCE[insight.relevance]}>
          {insight.relevance === "high" ? "Act now" : insight.relevance === "medium" ? "Worth a look" : "For later"}
        </span>
        {insight.simulated && (
          <span
            className="badge badge-outline"
            title="Example signal: real search and competitor data will appear once those connections are live."
          >
            Example data
          </span>
        )}
      </div>
      <h3 className="mt-3 font-semibold leading-snug text-foreground">{insight.title}</h3>
      <p className="mt-1 text-sm leading-relaxed text-muted">{insight.detail}</p>
      {insight.suggestion && (
        <p className="mt-4 flex gap-2 rounded-xl bg-surface-2/70 px-3 py-2.5 text-sm leading-relaxed text-ink-2">
          <Icon name="bulb" size={15} className="mt-0.5 shrink-0 text-accent" />
          <span>
          {insight.suggestion}
          </span>
        </p>
      )}
      {insight.url && (
        <a href={insight.url} target="_blank" rel="noreferrer" className="link mt-2 self-start text-xs">
          Source
        </a>
      )}
    </article>
  );
}
