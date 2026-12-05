import Link from "next/link";
import { currentUserId } from "@/lib/session";
import { getUser } from "@/lib/db";

const STEPS = [
  { icon: "💬", title: "Tell us about you", text: "Your product, your city, your story. 5 minutes, no jargon." },
  { icon: "🎨", title: "Get a brand kit", text: "Name ideas, taglines, logo, colours and fonts made for you." },
  { icon: "📱", title: "Set up Insta & FB", text: "Screen-by-screen guides for Business accounts and Meta Business Suite." },
  { icon: "🗓️", title: "Post every day", text: "30-day calendar with captions, hashtags and festival tie-ins." },
  { icon: "📚", title: "Learn from the big brands", text: "How the top brands in your category grew, and the mistakes to avoid." },
  { icon: "🪙", title: "Pay only for what you use", text: "Start free. Credits for AI work, and no surprise bills." },
];

export default async function Home() {
  const user = await getUser(await currentUserId());
  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:py-16">
      <nav className="mb-14 flex items-center justify-between">
        <span className="font-display text-2xl font-bold text-brand">MarketSaathi</span>
        <Link href={user ? "/dashboard" : "/start"} className="btn btn-ghost">
          {user ? "Open dashboard" : "Sign up free"}
        </Link>
      </nav>

      <section className="mb-16 text-center">
        <p className="mb-3 inline-block rounded-full bg-brand-soft px-3 py-1 text-sm font-medium text-brand">
          For first-time sellers in India 🇮🇳
        </p>
        <h1 className="font-display mx-auto max-w-3xl text-4xl font-bold leading-tight sm:text-6xl">
          You have the product. <br />
          <span className="text-brand">We&apos;ll handle the marketing.</span>
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-lg text-muted">
          One place to build your brand, set up Instagram &amp; Facebook, plan your posts and learn from
          the brands that made it, without juggling 10 different tools.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Link href={user ? "/dashboard" : "/start"} className="btn btn-primary px-6 py-3 text-base">
            {user ? "Continue →" : "Start free →"}
          </Link>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {STEPS.map((s) => (
          <div key={s.title} className="card p-5">
            <div className="mb-2 text-2xl">{s.icon}</div>
            <h3 className="font-semibold">{s.title}</h3>
            <p className="mt-1 text-sm text-muted">{s.text}</p>
          </div>
        ))}
      </section>
    </main>
  );
}
