import type { Insight } from "@/lib/types/intel";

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
  high: "bg-brand text-white",
  medium: "bg-accent/20 text-foreground",
  low: "bg-line text-muted",
};

export const SOURCE_META = SOURCE;

export function InsightCard({ insight }: { insight: Insight }) {
  const s = SOURCE[insight.source];
  return (
    <article className="card flex flex-col p-4">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold text-muted">
          {s.icon} {s.label}
        </span>
        <span className={`rounded-full px-2 py-0.5 font-semibold ${RELEVANCE[insight.relevance]}`}>
          {insight.relevance === "high" ? "Act now" : insight.relevance === "medium" ? "Worth a look" : "For later"}
        </span>
        {insight.simulated && (
          <span
            className="rounded-full border border-dashed border-muted px-2 py-0.5 text-muted"
            title="Example signal: real search and competitor data will appear once those connections are live."
          >
            Example data
          </span>
        )}
      </div>
      <h3 className="mt-2 font-semibold">{insight.title}</h3>
      <p className="mt-1 text-sm text-muted">{insight.detail}</p>
      {insight.suggestion && (
        <p className="mt-3 rounded-lg bg-brand-soft px-3 py-2 text-sm">
          <span className="font-semibold text-brand">Idea: </span>
          {insight.suggestion}
        </p>
      )}
      {insight.url && (
        <a href={insight.url} target="_blank" rel="noreferrer" className="mt-2 text-xs text-brand underline">
          Source
        </a>
      )}
    </article>
  );
}
