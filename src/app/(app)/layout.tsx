import Link from "next/link";
import { requireUser } from "@/lib/session";
import { aiMode } from "@/lib/ai/provider";
import { PLANS } from "@/lib/plans";
import { countTasks } from "@/lib/store/queries";
import { signOut } from "../actions";
import { MobileNav, NavLinks } from "@/components/NavLinks";
import { Icon } from "@/components/ui/Icon";
import { SidebarFrame } from "@/components/ui/Sidebar";
import { Wordmark } from "@/components/ui/Wordmark";

function initials(name: string) {
  const w = name.trim().split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] ?? "") + (w[1]?.[0] ?? "")).toUpperCase() || "MS";
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const mode = aiMode();
  const pending = await countTasks(user.id, "pending").catch(() => 0);
  const owner = user.onboarding.ownerName;
  const business = user.chosenName || user.onboarding.businessName || "Your business";

  const account = (
    <div className="flex items-center gap-3 rounded-xl px-2 py-1.5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-foreground text-xs font-semibold text-white">
        {initials(owner)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-foreground">{owner}</p>
        <p className="truncate text-xs text-muted">{business}</p>
      </div>
      <form action={signOut}>
        <button className="rounded-lg p-2 text-subtle hover:bg-surface-2 hover:text-foreground" title="Sign out" aria-label="Sign out">
          <Icon name="logout" size={17} />
        </button>
      </form>
    </div>
  );

  const credits = (
    <Link
      href="/credits"
      className="mb-2 flex items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2.5 shadow-xs transition-colors hover:border-line-strong"
    >
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-soft text-accent">
        <Icon name="coin" size={17} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="tabular block text-sm font-semibold text-foreground">{user.credits} credits</span>
        <span className="block text-xs text-muted">{PLANS[user.plan].name} plan</span>
      </span>
      <Icon name="chevronRight" size={16} className="text-subtle" />
    </Link>
  );

  return (
    <div className="min-h-screen md:flex">
      <SidebarFrame
        top={
          <Link href="/autopilot" aria-label="MarketSaathi home">
            <Wordmark />
          </Link>
        }
        footer={
          <>
            {credits}
            {account}
          </>
        }
      >
        <NavLinks pending={pending} />
      </SidebarFrame>

      {/* Phone top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-background/85 px-4 py-3 backdrop-blur-xl md:hidden">
        <Link href="/autopilot" aria-label="MarketSaathi home">
          <Wordmark size={26} />
        </Link>
        <Link
          href="/credits"
          className="tabular inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-foreground shadow-xs"
        >
          <Icon name="coin" size={14} className="text-accent" />
          {user.credits}
        </Link>
      </header>

      <main className="pb-safe min-w-0 flex-1">
        <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 md:px-10 md:py-10">
          {mode === "mock" && (
            <p className="mb-6 flex items-start gap-2 rounded-xl border border-dashed border-line-strong bg-surface-2/60 px-3 py-2 text-xs leading-relaxed text-muted">
              <Icon name="sparkle" size={14} className="mt-0.5 shrink-0 text-accent" />
              <span>
                <b className="font-semibold text-ink-2">Demo AI is on.</b> Answers are free samples, not real AI. Set{" "}
                <code className="rounded bg-surface px-1 text-[11px]">AI_MODE=live</code> and an API key in{" "}
                <code className="rounded bg-surface px-1 text-[11px]">.env.local</code> to use Claude.
              </span>
            </p>
          )}
          {children}
        </div>
      </main>

      <MobileNav pending={pending} footer={account} />
    </div>
  );
}
