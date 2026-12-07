import Link from "next/link";
import { requireUser } from "@/lib/session";
import { getPlaybook, type User } from "@/lib/db";
import { aiMode } from "@/lib/ai/provider";
import { COSTS } from "@/lib/plans";
import { getAutopilot } from "@/lib/store/autopilot";
import {
  CHANNEL_LABEL,
  PLAYBOOK_LIBRARY,
  channelUsage,
  isChannelGap,
  LATER_CHANNELS,
  compareWithOwner,
  guessPriceBand,
  libraryEntry,
  matchLibrary,
  resolvePlaybook,
  type ComparisonRow,
  type OwnerSnapshot,
} from "@/lib/playbooks";
import type { CopyMove, FactStatus, PlaybookBrand, PlaybookChannel } from "@/lib/schemas";
import { ResearchForm } from "./research-form";
import { CopyMoveButton } from "./copy-move-button";
import { EmptyState, Icon, PageHeader, StatTile, type IconName } from "@/components/ui";

const KIND: Record<PlaybookBrand["turningPoints"][number]["kind"], { icon: IconName; label: string }> = {
  start: { icon: "sparkle", label: "Start" },
  product: { icon: "star", label: "Product" },
  milestone: { icon: "flag", label: "Milestone" },
  channel: { icon: "megaphone", label: "Breakout channel" },
  pricing: { icon: "tag", label: "Pricing" },
  packaging: { icon: "gift", label: "Packaging" },
  community: { icon: "users", label: "Community" },
  influencer: { icon: "camera", label: "Face / creators" },
  funding: { icon: "rupee", label: "Money" },
  retail: { icon: "home", label: "Shops" },
  mistake: { icon: "alert", label: "Mistake / setback" },
};

const MOVE_ICON: Record<CopyMove["type"], IconName> = {
  post: "camera",
  offer: "tag",
  whatsapp: "whatsapp",
  packaging: "gift",
  community: "users",
  listing: "cart",
};

// Brand monograms: neutral ink tiles with one kesar accent (design system colour budget).
const MONO = ["bg-foreground", "bg-brand", "bg-ink-2", "bg-accent"];

export default async function PlaybookPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const user = await requireUser();
  const requested = (await searchParams).c;
  // ?c= is a shelf key (bakery) or free text (pickles). Default: the owner's own category, then product.
  const shelf = requested ? libraryEntry(requested) : null;
  const text = requested ?? user.onboarding.category;
  const book =
    shelf?.book ??
    resolvePlaybook(text, await getPlaybook(text)) ??
    (requested ? null : (matchLibrary(user.onboarding.product)?.book ?? null));
  const category = book?.category ?? text;
  const activeKey = book?.mode === "curated" ? PLAYBOOK_LIBRARY.find((e) => e.book === book)?.key : undefined;
  // What the "hand to agent" action uses to find this playbook again.
  const lookup = activeKey ?? text;
  const mode = aiMode();

  const autopilot = await getAutopilot(user.id);
  const owner = ownerSnapshot(user, autopilot.publishing.connections);
  const rows = book && book.brands.length ? compareWithOwner(book, owner) : [];
  const behind = rows.filter((r) => !r.ok).length;
  const moves = book?.brands.reduce((n, b) => n + b.copyThis.length, 0) ?? 0;
  const points = book?.brands.reduce((n, b) => n + b.turningPoints.length, 0) ?? 0;

  return (
    <div className="space-y-8 pb-10">
      <PageHeader
        eyebrow={
          <>
            <Icon name="book" size={13} /> Brand Playbooks
          </>
        }
        title={book && book.brands.length ? book.headline : "How small Indian brands became big ones"}
        description={
          <>
            Real growth stories in <strong className="font-semibold text-ink-2">{book?.category ?? category}</strong>: the turning
            points with numbers, why each one worked, and moves you can copy this week with ₹0–₹5,000.
          </>
        }
      />

      <nav className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" aria-label="Categories">
        {[...PLAYBOOK_LIBRARY].sort((a, b) => Number(b.key === activeKey) - Number(a.key === activeKey)).map((e) => (
          <Link
            key={e.key}
            href={`/playbook?c=${e.key}`}
            aria-current={activeKey === e.key ? "page" : undefined}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
              activeKey === e.key
                ? "bg-foreground text-background"
                : "border border-line-strong bg-surface text-ink-2 hover:border-foreground/30 hover:text-foreground"
            }`}
          >
            {e.label}
          </Link>
        ))}
      </nav>

      {book && book.brands.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatTile icon="book" label="Brands studied" value={book.brands.length} />
          <StatTile icon="flag" label="Turning points" value={points} />
          <StatTile icon="bulb" label="Moves to copy" value={moves} tone="brand" />
          <a href="#compare" className="block rounded-[var(--radius-card)] transition-shadow hover:shadow-pop">
            <StatTile
              icon="trend"
              label="Gaps vs winners"
              value={`${behind}/5`}
              tone={behind > 0 ? "warn" : "ok"}
              sub={
                <span className="inline-flex items-center gap-1">
                  See where you stand <Icon name="arrowRight" size={12} />
                </span>
              }
              className="h-full"
            />
          </a>
        </div>
      )}

      {!book || book.brands.length === 0 ? (
        <EmptyState
          icon="search"
          title={<>No growth stories for &ldquo;{category}&rdquo; yet.</>}
          action={
            <div className="w-full max-w-xl text-left">
              <ResearchForm defaultCategory={text} cost={COSTS.playbookNewCategory} mode={mode} live={false} />
            </div>
          }
        >
          {mode === "mock"
            ? "Pick one of the shelves above, or switch on live AI to research any category with web search."
            : "Research it once with live web search and it's saved for everyone."}
        </EmptyState>
      ) : (
        <>
          <TrustBar mode={book.mode} researchedAt={book.researchedAt} />

          {/* Brand quick nav */}
          <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:px-0 2xl:grid-cols-4">
            {book.brands.map((b, i) => (
              <a
                key={b.name}
                href={`#${slug(b.name)}`}
                className="card card-hover group w-64 shrink-0 snap-start p-4 sm:w-auto"
              >
                <div className="flex items-center gap-3">
                  <Mono name={b.name} i={i} />
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{b.name}</p>
                    <p className="text-xs text-muted">
                      {b.founded} · {b.origin.split(",")[0].split("(")[0].trim()}
                    </p>
                  </div>
                </div>
                <p className="mt-3 text-sm leading-snug text-ink-2">{b.tagline}</p>
              </a>
            ))}
          </div>

          {book.brands.map((b, i) => (
            <BrandCard key={b.name} brand={b} i={i} category={lookup} />
          ))}

          <Comparison rows={rows} owner={owner} brands={book.brands} />

          <section>
            <SectionTitle kicker="The pattern" title="What every winner here did" />
            <ol className="mt-4 grid gap-3 sm:grid-cols-2">
              {book.patterns.map((p, i) => (
                <li key={p.title} className="card flex gap-4 p-5">
                  <span className="tabular font-display text-3xl font-semibold leading-none text-subtle">{String(i + 1).padStart(2, "0")}</span>
                  <div>
                    <p className="font-semibold text-foreground">{p.title}</p>
                    <p className="mt-1 text-sm text-muted">{p.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className="card-quiet p-5 sm:p-6">
            <h2 className="flex items-center gap-2 font-semibold">
              <Icon name="search" size={16} className="text-subtle" /> Research another category
            </h2>
            <div className="mt-3">
              <ResearchForm
                defaultCategory={text}
                cost={COSTS.playbookNewCategory}
                mode={mode}
                live={book.mode === "live"}
              />
            </div>
          </section>
        </>
      )}
    </div>
  );
}

// ---------- owner snapshot ----------

function ownerSnapshot(user: User, connections: { key: string; status: string }[]): OwnerSnapshot {
  const connected = new Set(connections.filter((c) => c.status === "connected").map((c) => c.key));
  const channels: PlaybookChannel[] = [];
  if (connected.has("instagram") || user.checklist.insta) channels.push("instagram");
  if (connected.has("whatsapp") || user.checklist.whatsapp) channels.push("whatsapp");
  const kit = user.brandKit;
  return {
    name: user.chosenName || user.onboarding.businessName || "You",
    positioning: user.profile?.usp ?? null,
    priceBand: user.profile?.pricePosition ?? guessPriceBand(user.onboarding.priceRange),
    pricePoint: user.onboarding.priceRange || null,
    channels,
    story: user.onboarding.story?.trim() || null,
    visualStyle: kit
      ? `${kit.palette
          .slice(0, 3)
          .map((p) => p.name)
          .join(", ")} · ${kit.fonts.heading} + ${kit.fonts.body}`
      : null,
  };
}

// ---------- pieces ----------

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

function Mono({ name, i, size = "md" }: { name: string; i: number; size?: "md" | "lg" }) {
  const dim = size === "lg" ? "h-14 w-14 text-2xl" : "h-10 w-10 text-lg";
  return (
    <span className={`${dim} ${MONO[i % MONO.length]} grid shrink-0 place-items-center rounded-2xl font-display font-semibold text-white`}>
      {name.replace(/^The /, "")[0]}
    </span>
  );
}

function SectionTitle({ kicker, title, sub }: { kicker: string; title: string; sub?: string }) {
  return (
    <div>
      <p className="eyebrow">{kicker}</p>
      <h2 className="mt-1 font-display text-2xl font-semibold tracking-[-0.025em] sm:text-[1.75rem]">{title}</h2>
      {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
    </div>
  );
}

function TrustBar({ mode, researchedAt }: { mode: "curated" | "live"; researchedAt: string }) {
  return (
    <div className="card-quiet flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-xs text-muted">
      <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
        <Icon name={mode === "live" ? "search" : "shield"} size={14} className="text-subtle" />
        {mode === "live" ? "Live web research" : "Curated & source-checked"} · {researchedAt}
      </span>
      <span className="inline-flex items-center gap-1">
        <StatusMark status="verified" /> in a linked source
      </span>
      <span className="inline-flex items-center gap-1">
        <StatusMark status="approx" /> approximate
      </span>
      <span className="inline-flex items-center gap-1">
        <StatusMark status="unverified" /> sources disagree
      </span>
      <span>Copy-this moves are our advice, not the brand&apos;s.</span>
    </div>
  );
}

function StatusMark({ status }: { status: FactStatus }) {
  if (status === "verified")
    return (
      <span title="Stated in a linked source" className="inline-grid h-4 w-4 place-items-center rounded-full bg-ok-soft text-ok">
        <Icon name="check" size={10} strokeWidth={2.75} />
      </span>
    );
  if (status === "approx")
    return (
      <span title="Approximate: rounded or sources differ slightly" className="inline-grid h-4 w-4 place-items-center rounded-full bg-accent-soft text-[10px] font-semibold text-accent">
        ≈
      </span>
    );
  return (
    <span title="Not confirmed: sources disagree" className="inline-grid h-4 w-4 place-items-center rounded-full bg-danger-soft text-[10px] font-semibold text-danger">
      ?
    </span>
  );
}

function Refs({ ids, brand }: { ids: string[]; brand: PlaybookBrand }) {
  const refs = ids
    .map((id) => ({ id, n: brand.sources.findIndex((s) => s.id === id) + 1 }))
    .filter((r) => r.n > 0);
  if (!refs.length) return null;
  return (
    <span className="ml-1 inline-flex gap-0.5 align-super font-sans text-[10px] font-normal">
      {refs.map((r) => (
        <a key={r.id} href={brand.sources[r.n - 1].url} target="_blank" rel="noreferrer" className="text-brand hover:underline">
          [{r.n}]
        </a>
      ))}
    </span>
  );
}

function BrandCard({ brand: b, i, category }: { brand: PlaybookBrand; i: number; category: string }) {
  return (
    <article id={slug(b.name)} className="card scroll-mt-6 overflow-hidden">
      {/* Header */}
      <header className="border-b border-line p-5 sm:p-6">
        <div className="flex items-start gap-4">
          <Mono name={b.name} i={i} size="lg" />
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-2xl font-semibold tracking-[-0.025em] sm:text-[1.75rem]">{b.name}</h2>
            <p className="mt-0.5 text-xs text-muted">
              Founded {b.founded} · {b.origin} · {b.founders}
            </p>
            <p className="mt-2 hidden text-[15px] leading-snug text-ink-2 sm:block">{b.tagline}</p>
          </div>
        </div>
        <p className="mt-3 text-[15px] leading-snug text-ink-2 sm:hidden">{b.tagline}</p>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {b.stats.map((s) => (
            <div key={s.label} className="rounded-xl bg-surface-2 px-3 py-2">
              <p className="text-[11px] leading-tight text-muted">{s.label}</p>
              <p className="tabular mt-0.5 flex flex-wrap items-center gap-1.5 font-display text-lg font-semibold">
                {s.value} <StatusMark status={s.status} />
                <Refs ids={s.sourceIds} brand={b} />
              </p>
            </div>
          ))}
        </div>
      </header>

      <div className="p-5 sm:p-6">
        <blockquote className="rounded-xl border-l-[3px] border-accent bg-accent-soft px-4 py-3">
          <p className="eyebrow !text-accent">Why it worked</p>
          <p className="mt-1 font-medium text-foreground">{b.whyItWorked}</p>
        </blockquote>

        <div className="mt-6 grid gap-6 xl:grid-cols-[1.15fr_1fr]">
          {/* Timeline */}
          <div>
            <h3 className="eyebrow">Turning points</h3>
            <ol className="mt-4 space-y-0">
              {b.turningPoints.map((t, k) => {
                const isMistake = t.kind === "mistake";
                return (
                  <li key={k} className="relative flex gap-3 pb-5 last:pb-0">
                    {k < b.turningPoints.length - 1 && <span className="absolute left-[17px] top-9 h-[calc(100%-2rem)] w-px bg-line" />}
                    <span
                      className={`relative z-10 grid h-9 w-9 shrink-0 place-items-center rounded-full ${
                        isMistake ? "bg-danger-soft text-danger" : "bg-surface-2 text-ink-2 ring-1 ring-line"
                      }`}
                    >
                      <Icon name={KIND[t.kind].icon} size={16} />
                    </span>
                    <div className="min-w-0 flex-1 pt-0.5">
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                        <span className="tabular font-semibold text-foreground">{t.when}</span>
                        <span className={`badge ${isMistake ? "badge-danger" : ""}`}>
                          {KIND[t.kind].label}
                        </span>
                      </p>
                      <p className="mt-1 font-semibold leading-snug">
                        {t.title}
                        <Refs ids={t.sourceIds} brand={b} />
                      </p>
                      <p className="mt-0.5 text-sm text-muted">{t.detail}</p>
                      {t.figure && (
                        <span className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-foreground px-2.5 py-1 text-xs font-semibold text-background">
                          {t.figure}
                          {t.status !== "verified" && (
                            <span className="font-normal opacity-70">{t.status === "approx" ? "≈ approx" : "? unconfirmed"}</span>
                          )}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>

          {/* Copy this */}
          <div className="space-y-4">
            <div className="rounded-2xl bg-brand-soft p-5 ring-1 ring-brand/10">
              <p className="eyebrow !text-brand-strong">Copy this for your shop</p>
              <p className="mt-1 font-display text-xl font-semibold text-foreground">This week, with ₹0–₹5,000</p>
              <ul className="mt-4 space-y-3">
                {b.copyThis.map((m, k) => (
                  <li key={k} className="rounded-xl bg-surface p-3.5 shadow-card">
                    <p className="flex items-start gap-2 font-semibold leading-snug text-foreground">
                      <Icon name={MOVE_ICON[m.type]} size={16} className="mt-0.5 shrink-0 text-brand" />
                      {m.title}
                    </p>
                    <p className="mt-1.5 text-sm text-ink-2">{m.how}</p>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex gap-1.5">
                        <span className="badge">
                          <Icon name="rupee" size={11} /> {m.cost}
                        </span>
                        <span className="badge">
                          <Icon name="clock" size={11} /> {m.time}
                        </span>
                      </div>
                      <CopyMoveButton category={category} brand={b.name} index={k} />
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            {b.dontCopy.length > 0 && (
              <div className="rounded-2xl border border-dashed border-danger/30 bg-danger-soft/50 p-4">
                <p className="eyebrow !text-danger">Don&apos;t copy</p>
                <ul className="mt-2 space-y-2">
                  {b.dontCopy.map((d) => (
                    <li key={d.what} className="flex gap-2 text-sm">
                      <Icon name="x" size={14} className="mt-0.5 shrink-0 text-danger" />
                      <span>
                        <span className="font-semibold text-foreground">{d.what}.</span> <span className="text-muted">{d.why}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>

        {b.sources.length > 0 ? (
          <footer className="mt-6 border-t border-line pt-4">
            <p className="eyebrow">Sources</p>
            <ol className="mt-1.5 flex flex-col gap-1 text-xs sm:flex-row sm:flex-wrap sm:gap-x-4">
              {b.sources.map((s, k) => (
                <li key={s.id}>
                  <a href={s.url} target="_blank" rel="noreferrer" className="text-muted hover:text-brand hover:underline">
                    [{k + 1}] {s.title} <Icon name="arrowUpRight" size={11} className="inline align-[-1px]" />
                  </a>
                </li>
              ))}
            </ol>
          </footer>
        ) : (
          <p className="mt-6 flex items-center gap-1.5 border-t border-line pt-4 text-xs text-muted"><Icon name="alert" size={13} className="shrink-0 text-accent" /> No sources could be confirmed for this brand. Treat every number as unverified.</p>
        )}
      </div>
    </article>
  );
}

function Comparison({ rows, owner, brands }: { rows: ComparisonRow[]; owner: OwnerSnapshot; brands: PlaybookBrand[] }) {
  const usage = channelUsage({ brands } as Parameters<typeof channelUsage>[0]);
  // Show what a tiny shop can act on first; big-money channels sink to the bottom.
  usage.sort((a, b) => Number(LATER_CHANNELS.includes(a.channel)) - Number(LATER_CHANNELS.includes(b.channel)));
  return (
    <section id="compare" className="scroll-mt-6 space-y-4">
      <SectionTitle
        kicker="You vs the winners"
        title={`Where ${owner.name} stands`}
        sub="Your profile next to each brand on five things that drove their growth, with the one step that closes each gap."
      />

      <div className="space-y-3">
        {rows.map((r) => (
          <div key={r.key} className="card overflow-hidden">
            <div className="grid gap-0 xl:grid-cols-[1fr_1.4fr_1.2fr]">
              <div className={`p-4 ${r.ok ? "bg-ok-soft/60" : "bg-accent-soft/60"}`}>
                <p className="eyebrow flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${r.ok ? "bg-ok" : "bg-accent"}`} />
                  {r.label} · You
                </p>
                <p className="mt-1 text-sm font-medium text-foreground">{r.you}</p>
              </div>
              <div className="border-t border-line p-4 md:border-l md:border-t-0">
                <ul className="space-y-1.5">
                  {r.brands.map((b) => (
                    <li key={b.name} className="text-sm leading-snug">
                      <span className="font-semibold">{b.name}:</span> <span className="text-muted">{b.value}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="border-t border-line bg-surface-2/60 p-4 md:border-l md:border-t-0">
                <p className="text-sm text-ink-2">{r.gap}</p>
                <p className="mt-2 flex items-start gap-1.5 text-sm font-semibold text-foreground">
                  <Icon name="arrowRight" size={15} className="mt-0.5 shrink-0 text-brand" />
                  <span>
                  {r.firstStep}
                  {r.href && (
                    <Link href={r.href} className="link ml-1">
                      Do it
                    </Link>
                  )}
                  </span>
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="card p-4 sm:p-5">
        <h3 className="text-base font-semibold tracking-[-0.01em]">Channel map</h3>
        <p className="text-xs text-muted">Where each brand sells. Filled = they use it. “gap” = most winners use it and you can start it this week; “later” needs scale or big budgets.</p>
        <div className="-mx-4 mt-3 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="py-2 pr-3 font-medium">Channel</th>
                {brands.map((b) => (
                  <th key={b.name} className="px-2 py-2 text-center font-medium">
                    {b.name.replace(/^The /, "").split(" ")[0]}
                  </th>
                ))}
                <th className="px-2 py-2 text-center font-semibold text-foreground">You</th>
              </tr>
            </thead>
            <tbody>
              {usage.map((u) => {
                const you = owner.channels.includes(u.channel);
                return (
                  <tr key={u.channel} className="border-t border-line">
                    <td className="py-2 pr-3">{CHANNEL_LABEL[u.channel]}</td>
                    {brands.map((b, i) => (
                      <td key={b.name} className="px-2 py-2 text-center">
                        {b.snapshot.channels.includes(u.channel) ? (
                          <span className={`inline-block h-3.5 w-3.5 rounded-full ${MONO[i % MONO.length]}`} aria-label="uses" />
                        ) : (
                          <span className="inline-block h-3.5 w-3.5 rounded-full border border-line" aria-label="doesn't use" />
                        )}
                      </td>
                    ))}
                    <td className="px-2 py-2 text-center">
                      {you ? (
                        <span className="inline-flex text-ok" aria-label="you use it"><Icon name="check" size={15} strokeWidth={2.25} /></span>
                      ) : u.channel === "instagram" || u.channel === "whatsapp" ? (
                        <span className="badge badge-brand">start</span>
                      ) : isChannelGap(u.channel, u.usedBy.length, owner.channels) ? (
                        <span className="badge badge-warn">gap</span>
                      ) : LATER_CHANNELS.includes(u.channel) ? (
                        <span className="text-[11px] text-muted">later</span>
                      ) : (
                        <span className="text-muted">–</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
