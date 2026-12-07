// A simple drawn phone screen for the setup coach: which app to open and which button to tap.
// Deliberately generic (not a copy of Meta's screens, which change often): app name, a few grey rows,
// and the button to tap highlighted with a pointing hand. App header colours stand for the outside apps
// (content, not chrome), so they stay literal; everything else uses design tokens.
import { Icon } from "@/components/ui/Icon";

const APP_COLOR: Record<string, string> = {
  Facebook: "#1877f2",
  Instagram: "#c13584",
  "WhatsApp Business": "#128c7e",
  "Ads Manager": "#1c2b33",
  Phone: "#555555",
  MarketSaathi: "var(--brand)",
};

export function PhoneMock({ app, title, tap }: { app: string; title: string; tap?: string }) {
  const color = APP_COLOR[app] ?? "var(--ink-2)";
  return (
    <div className="mx-auto w-44 shrink-0 rounded-[1.6rem] border-4 border-foreground bg-surface p-1.5 shadow-pop" aria-hidden>
      <div className="mx-auto mb-1 h-1.5 w-12 rounded-full bg-foreground" />
      <div className="overflow-hidden rounded-xl border border-line">
        <div className="px-2 py-1.5 text-[11px] font-semibold text-white" style={{ background: color }}>
          {app}
        </div>
        <div className="space-y-1.5 p-2">
          <p className="text-[10px] font-semibold leading-tight text-ink-2">{title}</p>
          <div className="h-2 w-3/4 rounded bg-line" />
          <div className="h-2 w-1/2 rounded bg-line" />
          <div className="h-2 w-2/3 rounded bg-line" />
          {tap && (
            <div className="relative pt-1">
              <div
                className="rounded-md px-2 py-1 text-center text-[10px] font-semibold text-white ring-2 ring-accent ring-offset-1"
                style={{ background: color }}
              >
                {tap}
              </div>
              <span className="absolute -bottom-3 right-1 text-accent">
                <Icon name="hand" size={18} />
              </span>
            </div>
          )}
          <div className="h-2 w-1/3 rounded bg-surface-2" />
          <div className="h-2 w-1/2 rounded bg-surface-2" />
        </div>
      </div>
    </div>
  );
}
