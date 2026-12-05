import Link from "next/link";
import { requireUser } from "@/lib/session";
import { aiMode } from "@/lib/ai/provider";
import { PLANS } from "@/lib/plans";
import { signOut } from "../actions";
import { NavLinks } from "@/components/NavLinks";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const mode = aiMode();
  return (
    <div className="min-h-screen md:flex">
      <aside className="border-b border-line bg-surface md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:border-b-0 md:border-r">
        <div className="flex items-center justify-between p-4 md:block">
          <Link href="/dashboard" className="font-display text-xl font-bold text-brand">
            MarketSaathi
          </Link>
          <Link
            href="/credits"
            className="rounded-full bg-brand-soft px-3 py-1 text-sm font-semibold text-brand md:mt-4 md:flex md:justify-between"
          >
            <span>🪙 {user.credits} credits</span>
            <span className="hidden font-normal text-muted md:inline">{PLANS[user.plan].name}</span>
          </Link>
        </div>
        <NavLinks />
        <div className="hidden p-4 text-xs text-muted md:block">
          <p className="truncate">Signed in as {user.onboarding.ownerName}</p>
          <form action={signOut}>
            <button className="mt-1 underline">Sign out</button>
          </form>
        </div>
      </aside>
      <main className="mx-auto w-full max-w-5xl px-4 py-6 md:py-10">
        {mode === "mock" && (
          <p className="mb-6 rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-xs text-foreground">
            🧪 <b>Mock AI mode:</b> answers are free samples, not real AI. Set <code>AI_MODE=live</code> and an API key in{" "}
            <code>.env.local</code> to use Claude.
          </p>
        )}
        {children}
      </main>
    </div>
  );
}
