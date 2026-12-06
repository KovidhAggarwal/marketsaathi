// A simple drawn phone screen for the setup coach: which app to open and which button to tap.
// Deliberately generic (not a copy of Meta's screens, which change often): app name, a few grey rows,
// and the button to tap highlighted with a pointing finger.

const APP_COLOR: Record<string, string> = {
  Facebook: "#1877f2",
  Instagram: "#c13584",
  "WhatsApp Business": "#128c7e",
  "Ads Manager": "#1c2b33",
  Phone: "#555555",
  MarketSaathi: "#c2410c",
};

export function PhoneMock({ app, title, tap }: { app: string; title: string; tap?: string }) {
  const color = APP_COLOR[app] ?? "#555";
  return (
    <div className="mx-auto w-44 shrink-0 rounded-[1.6rem] border-4 border-neutral-800 bg-white p-1.5 shadow-md" aria-hidden>
      <div className="mx-auto mb-1 h-1.5 w-12 rounded-full bg-neutral-800" />
      <div className="overflow-hidden rounded-xl border border-neutral-200">
        <div className="px-2 py-1.5 text-[11px] font-bold text-white" style={{ background: color }}>
          {app}
        </div>
        <div className="space-y-1.5 p-2">
          <p className="text-[10px] font-semibold leading-tight text-neutral-700">{title}</p>
          <div className="h-2 w-3/4 rounded bg-neutral-200" />
          <div className="h-2 w-1/2 rounded bg-neutral-200" />
          <div className="h-2 w-2/3 rounded bg-neutral-200" />
          {tap && (
            <div className="relative pt-1">
              <div
                className="rounded-md px-2 py-1 text-center text-[10px] font-bold text-white ring-2 ring-offset-1"
                style={{ background: color, ["--tw-ring-color" as string]: "#d4a017" }}
              >
                {tap}
              </div>
              <span className="absolute -bottom-3 right-1 text-base">👆</span>
            </div>
          )}
          <div className="h-2 w-1/3 rounded bg-neutral-100" />
          <div className="h-2 w-1/2 rounded bg-neutral-100" />
        </div>
      </div>
    </div>
  );
}
