import Link from "next/link";
import { currentUserId } from "@/lib/session";
import { getUser } from "@/lib/db";
import { PLANS } from "@/lib/plans";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Wordmark } from "@/components/ui/Wordmark";

const STEPS: { n: string; title: string; text: string }[] = [
  { n: "1", title: "Tell us about your business", text: "Your product, your city, your story. 5 minutes, simple words, any language." },
  { n: "2", title: "Saathi makes the plan and the posts", text: "Brand kit, 30-day calendar, captions, Reels and festival offers, made for you." },
  { n: "3", title: "You say yes on your phone", text: "Approve with one tap. Saathi posts, replies to customers and sends a weekly report." },
];

const FEATURES: { icon: IconName; title: string; text: string; wide?: boolean; visual?: "feed" | "report" }[] = [
  {
    icon: "pulse",
    title: "An agent that works every day",
    text: "Watches festivals, weather, local events and salary week in your city, then plans what to post.",
    wide: true,
    visual: "feed",
  },
  { icon: "checkCircle", title: "Nothing goes out without your OK", text: "Every post, ad and reply waits for one tap from you, until you trust it." },
  { icon: "camera", title: "Your phone photos, made premium", text: "Shoot real photos and clips. Saathi turns them into branded posts and Reels." },
  { icon: "chat", title: "Replies to customers", text: "Answers price and stock questions on WhatsApp and Instagram in your tone." },
  { icon: "pin", title: "Found on Google", text: "Keeps your Google profile fresh and replies to reviews so locals find you." },
  {
    icon: "chart",
    title: "A weekly report in simple words",
    text: "Who saw you, who messaged, what sold and what ads cost, sent to your WhatsApp every Sunday.",
    wide: true,
    visual: "report",
  },
  {
    icon: "calendar",
    title: "Never miss a festival",
    text: "Lohri, Holi, Eid, Karva Chauth, Diwali, wedding season: offers planned weeks ahead.",
  },
];

export default async function Home() {
  const user = await getUser(await currentUserId());
  const href = user ? "/dashboard" : "/start";
  const cta = user ? "Open your dashboard" : "Start free";

  return (
    <div className="min-h-screen overflow-x-clip bg-background">
      {/* Nav */}
      <header className="sticky top-0 z-40 border-b border-transparent bg-background/80 backdrop-blur-xl">
        <nav className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/" aria-label="MarketSaathi home">
            <Wordmark />
          </Link>
          <div className="hidden items-center gap-7 text-sm font-medium text-muted md:flex">
            <a href="#how" className="hover:text-foreground">How it works</a>
            <a href="#features" className="hover:text-foreground">What it does</a>
            <a href="#pricing" className="hover:text-foreground">Pricing</a>
          </div>
          <Link href={user ? "/dashboard" : "/start"} className="btn btn-dark btn-sm sm:min-h-9 sm:px-4">
            {user ? "Open dashboard" : "Sign up free"}
          </Link>
        </nav>
      </header>

      <main>
        {/* Hero */}
        <section className="relative">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[640px] bg-[radial-gradient(60%_50%_at_75%_20%,rgba(246,178,60,0.18),transparent_70%),radial-gradient(50%_45%_at_15%_10%,rgba(197,63,11,0.08),transparent_70%)]"
          />
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-10 sm:px-6 sm:pt-16 lg:grid-cols-[1.05fr_1fr] lg:gap-10 lg:pb-24 lg:pt-20">
            <div className="rise text-center lg:text-left">
              <p className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/80 px-3 py-1 text-xs font-medium text-ink-2 shadow-xs">
                <span className="h-1.5 w-1.5 rounded-full bg-brand" />
                For first-time sellers in India
              </p>
              <h1 className="font-display mx-auto mt-6 max-w-xl text-[2.6rem] font-semibold leading-[1.02] tracking-[-0.04em] text-foreground sm:text-6xl lg:mx-0 lg:text-[4.1rem]">
                You have the product.{" "}
                <span className="text-brand">We&apos;ll handle the marketing.</span>
              </h1>
              <p className="mx-auto mt-6 max-w-lg text-[17px] leading-relaxed text-muted lg:mx-0">
                MarketSaathi is a marketing partner on your phone. It builds your brand, plans and makes your posts,
                replies to customers and shows you what worked, without juggling 10 different tools.
              </p>
              <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row lg:justify-start">
                <Link href={href} className="btn btn-primary btn-lg">
                  {cta}
                  <Icon name="arrowRight" size={17} />
                </Link>
                <a href="#how" className="btn btn-ghost btn-lg">
                  See how it works
                </a>
              </div>
              <ul className="mt-7 flex flex-wrap justify-center gap-x-5 gap-y-2 text-[13px] text-muted lg:justify-start">
                {["Free to start, 50 credits", "Hindi, English, Punjabi", "No marketing knowledge needed"].map((t) => (
                  <li key={t} className="inline-flex items-center gap-1.5">
                    <Icon name="check" size={14} strokeWidth={2.25} className="text-ok" />
                    {t}
                  </li>
                ))}
              </ul>
            </div>

            <HeroVisual />
          </div>
        </section>

        {/* Works with */}
        <section className="border-y border-line bg-surface/60">
          <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-4 py-6 sm:flex-row sm:justify-between sm:px-6">
            <p className="text-[13px] font-medium text-muted">Works where your customers already are</p>
            <ul className="flex flex-wrap justify-center gap-x-7 gap-y-2 text-sm font-semibold text-ink-2">
              {[
                { i: "camera" as IconName, t: "Instagram" },
                { i: "users" as IconName, t: "Facebook" },
                { i: "whatsapp" as IconName, t: "WhatsApp" },
                { i: "pin" as IconName, t: "Google Business" },
              ].map((p) => (
                <li key={p.t} className="inline-flex items-center gap-2">
                  <Icon name={p.i} size={16} className="text-subtle" />
                  {p.t}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 sm:px-6 sm:py-28">
          <SectionIntro
            eyebrow="How it works"
            title="From zero to your first online sale"
            text="No agency, no jargon. Three steps, and most of the work is done for you."
          />
          <ol className="mt-12 grid gap-4 md:grid-cols-3">
            {STEPS.map((s) => (
              <li key={s.n} className="card relative p-6">
                <span className="font-display flex h-9 w-9 items-center justify-center rounded-full bg-foreground text-sm font-semibold text-white">
                  {s.n}
                </span>
                <h3 className="mt-5 text-lg font-semibold tracking-[-0.015em] text-foreground">{s.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-muted">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Features */}
        <section id="features" className="scroll-mt-20 border-t border-line bg-surface-2/50">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
            <SectionIntro
              eyebrow="What it does"
              title="A full marketing team, in one app"
              text="Saathi does the daily work. You stay the owner and decide what goes out."
            />
            <div className="mt-12 grid gap-4 md:grid-cols-3">
              {FEATURES.map((f) => (
                <div key={f.title} className={`card flex flex-col overflow-hidden ${f.wide ? "md:col-span-2" : ""}`}>
                  <div className="p-6">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
                      <Icon name={f.icon} size={19} />
                    </span>
                    <h3 className="mt-5 text-lg font-semibold tracking-[-0.015em] text-foreground">{f.title}</h3>
                    <p className="mt-2 max-w-md text-[15px] leading-relaxed text-muted">{f.text}</p>
                  </div>
                  {f.visual === "feed" && <MiniFeed />}
                  {f.visual === "report" && <MiniReport />}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Control */}
        <section className="bg-foreground text-white">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-20 sm:px-6 sm:py-24 lg:grid-cols-2">
            <div>
              <p className="eyebrow !text-[#f6c86a]">You stay in charge</p>
              <h2 className="font-display mt-3 text-3xl font-semibold leading-[1.08] tracking-[-0.03em] sm:text-[2.6rem]">
                It asks before it acts. Always your call.
              </h2>
              <p className="mt-4 max-w-md text-[16px] leading-relaxed text-white/65">
                Start with &ldquo;ask me first&rdquo; for everything. When you trust it, let it post on its own. Spending
                limits for ads stay exactly where you set them.
              </p>
              <ul className="mt-8 space-y-3 text-[15px] text-white/85">
                {[
                  "Approve, say no, or ask for a change in plain words",
                  "Set a daily and monthly ad limit it can never cross",
                  "Pause the agent any time with one tap",
                ].map((t) => (
                  <li key={t} className="flex gap-3">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10">
                      <Icon name="check" size={12} strokeWidth={2.5} className="text-[#f6c86a]" />
                    </span>
                    {t}
                  </li>
                ))}
              </ul>
            </div>
            <ApprovalMock />
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 sm:px-6 sm:py-28">
          <SectionIntro
            eyebrow="Pricing"
            title="Start free. Pay for what you use."
            text="Credits pay for AI work. No surprise bills, no long contracts."
          />
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {(Object.keys(PLANS) as (keyof typeof PLANS)[]).map((id) => {
              const p = PLANS[id];
              const featured = id === "starter";
              return (
                <div
                  key={id}
                  className={`card flex flex-col p-6 ${featured ? "ring-2 ring-brand md:-my-2 md:py-8" : ""}`}
                >
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-foreground">{p.name}</p>
                    {featured && <span className="badge badge-brand">Most picked</span>}
                  </div>
                  <p className="mt-4 flex items-baseline gap-1">
                    <span className="font-display tabular text-4xl font-semibold tracking-[-0.03em] text-foreground">
                      ₹{p.priceInr.toLocaleString("en-IN")}
                    </span>
                    <span className="text-sm text-muted">/ month</span>
                  </p>
                  <p className="mt-1 text-sm text-muted">{p.monthlyCredits} credits every month</p>
                  <ul className="mt-6 flex-1 space-y-2.5 text-sm text-ink-2">
                    {p.perks.map((perk) => (
                      <li key={perk} className="flex gap-2">
                        <Icon name="check" size={15} strokeWidth={2.25} className="mt-0.5 shrink-0 text-ok" />
                        {perk}
                      </li>
                    ))}
                  </ul>
                  <Link href={href} className={`btn mt-7 w-full ${featured ? "btn-primary" : "btn-ghost"}`}>
                    {user ? "Open dashboard" : id === "free" ? "Start free" : "Start free, upgrade later"}
                  </Link>
                </div>
              );
            })}
          </div>
        </section>

        {/* Final CTA */}
        <section className="px-4 pb-20 sm:px-6 sm:pb-28">
          <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[1.75rem] bg-brand px-6 py-14 text-center text-white sm:px-12 sm:py-20">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_80%_0%,rgba(246,178,60,0.45),transparent_60%),radial-gradient(50%_70%_at_0%_100%,rgba(120,30,0,0.45),transparent_60%)]"
            />
            <h2 className="font-display relative mx-auto max-w-2xl text-3xl font-semibold leading-[1.08] tracking-[-0.03em] sm:text-5xl">
              Your first online customer is closer than you think.
            </h2>
            <p className="relative mx-auto mt-4 max-w-md text-white/80">
              Tell us about your business in 5 minutes. Your brand profile is free.
            </p>
            <Link
              href={href}
              className="btn btn-lg relative mt-8 bg-white text-foreground shadow-pop hover:bg-white/90"
            >
              {cta}
              <Icon name="arrowRight" size={17} />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-muted sm:flex-row sm:px-6">
          <Wordmark size={22} />
          <p>Made in India, for the businesses that make India.</p>
        </div>
      </footer>
    </div>
  );
}

function SectionIntro({ eyebrow, title, text }: { eyebrow: string; title: string; text: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="eyebrow !text-brand">{eyebrow}</p>
      <h2 className="font-display mt-3 text-3xl font-semibold leading-[1.08] tracking-[-0.03em] text-foreground sm:text-[2.75rem]">
        {title}
      </h2>
      <p className="mt-4 text-[17px] leading-relaxed text-muted">{text}</p>
    </div>
  );
}

/** Hero: a phone with Saathi asking for an OK on a festival post, plus two floating status cards. */
function HeroVisual() {
  return (
    <div className="relative mx-auto w-full max-w-[420px] lg:max-w-none" aria-hidden="true">
      <div className="relative mx-auto w-[280px] sm:w-[300px]">
        {/* Phone */}
        <div className="rise relative rounded-[2.6rem] bg-foreground p-2.5 shadow-[0_40px_80px_-30px_rgba(26,22,18,0.45)] [animation-delay:120ms]">
          <div className="overflow-hidden rounded-[2.1rem] bg-[#f6f3ee]">
            <div className="flex items-center gap-2.5 border-b border-line bg-surface px-4 pb-3 pt-6">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-white">
                <Icon name="flame" size={15} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-foreground">Saathi</p>
                <p className="text-[10.5px] text-ok">working for Simran&apos;s Masale</p>
              </div>
            </div>
            <div className="space-y-2.5 px-3 py-4">
              <div className="max-w-[85%] rounded-2xl rounded-tl-md bg-surface px-3 py-2 text-[12px] leading-snug text-ink-2 shadow-xs">
                Lohri is in 9 days. I made a post for your gift box. Shall I put it up on Friday at 7 pm?
              </div>
              <div className="overflow-hidden rounded-2xl bg-surface shadow-xs">
                <div className="relative aspect-[4/3] bg-[linear-gradient(135deg,#7a2a07,#c53f0b_45%,#f6b23c)]">
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_30%,rgba(255,255,255,0.25),transparent_45%)]" />
                  <div className="absolute bottom-3 left-3 right-3">
                    <p className="font-display text-[19px] font-semibold leading-tight tracking-[-0.02em] text-white">
                      Lohri Gift Box
                    </p>
                    <p className="text-[11px] text-white/85">3 masalas + 1 achaar · ₹499</p>
                  </div>
                  <span className="absolute right-3 top-3 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-brand-strong">
                    Free delivery in Ludhiana
                  </span>
                </div>
                <p className="px-3 py-2 text-[11px] leading-snug text-muted">
                  Ghar ka swaad, is Lohri apno ke saath. Order on WhatsApp.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <span className="flex items-center justify-center gap-1 rounded-xl bg-brand py-2 text-[12px] font-semibold text-white">
                  <Icon name="check" size={13} strokeWidth={2.5} /> Approve
                </span>
                <span className="flex items-center justify-center gap-1 rounded-xl bg-surface py-2 text-[12px] font-semibold text-ink-2 shadow-xs">
                  <Icon name="edit" size={12} /> Change
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Floating cards */}
        <div className="rise float-slow absolute -left-6 top-[46%] w-[190px] rounded-2xl border border-line bg-surface p-3 shadow-pop [animation-delay:300ms] sm:-left-20">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-ok-soft text-ok">
              <Icon name="check" size={14} strokeWidth={2.5} />
            </span>
            <div>
              <p className="text-[12px] font-semibold text-foreground">Posted to Instagram</p>
              <p className="text-[10.5px] text-muted">Today, 9:00 am</p>
            </div>
          </div>
        </div>
        <div className="rise float-slow absolute -right-4 -bottom-8 w-[200px] rounded-2xl border border-line bg-surface p-3 shadow-pop [animation-delay:450ms] [animation-duration:7s] sm:-right-20">
          <p className="text-[10.5px] font-medium text-muted">This week</p>
          <p className="font-display tabular mt-0.5 text-[22px] font-semibold leading-none tracking-[-0.02em] text-foreground">
            19 <span className="text-[12px] font-medium tracking-normal text-muted">people messaged</span>
          </p>
          <div className="mt-2 flex h-8 items-end gap-1">
            {[30, 45, 35, 60, 50, 80, 95].map((h, i) => (
              <span key={i} className="flex-1 rounded-sm bg-brand/80" style={{ height: `${h}%`, opacity: 0.35 + i * 0.1 }} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function MiniFeed() {
  const rows: { icon: IconName; t: string; s: string; tone: string }[] = [
    { icon: "flame", t: "Lohri in 9 days: planned a gift-box offer", s: "Idea · 7:02 am", tone: "bg-accent-soft text-accent" },
    { icon: "camera", t: "Made 3 posts from your new photos", s: "Content · 7:05 am", tone: "bg-brand-soft text-brand" },
    { icon: "chat", t: "Replied to 4 customers on WhatsApp", s: "Reply · 11:40 am", tone: "bg-ok-soft text-ok" },
  ];
  return (
    <div className="mt-auto border-t border-line bg-surface-2/60 px-4 py-4 sm:px-6" aria-hidden="true">
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.t} className="flex items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2.5 shadow-xs">
            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${r.tone}`}>
              <Icon name={r.icon} size={14} />
            </span>
            <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">{r.t}</span>
            <span className="hidden shrink-0 text-[11px] text-subtle sm:inline">{r.s}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MiniReport() {
  const stats = [
    { l: "People reached", v: "2,340" },
    { l: "Messages", v: "19" },
    { l: "Orders", v: "7" },
    { l: "Ad spend", v: "₹840" },
  ];
  return (
    <div className="mt-auto grid grid-cols-2 gap-px border-t border-line bg-line sm:grid-cols-4" aria-hidden="true">
      {stats.map((s) => (
        <div key={s.l} className="bg-surface-2/60 px-5 py-4">
          <p className="text-[11px] font-medium text-muted">{s.l}</p>
          <p className="font-display tabular mt-1 text-xl font-semibold tracking-[-0.02em] text-foreground">{s.v}</p>
        </div>
      ))}
    </div>
  );
}

function ApprovalMock() {
  return (
    <div className="relative mx-auto w-full max-w-md" aria-hidden="true">
      <div className="rounded-2xl bg-surface p-5 text-foreground shadow-[0_30px_60px_-20px_rgba(0,0,0,0.5)]">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-soft text-brand">
            <Icon name="rupee" size={16} />
          </span>
          <p className="text-[13px] font-semibold text-ink-2">
            Approve an ad <span className="ml-1 font-normal text-subtle">Fri, 7:10 pm</span>
          </p>
        </div>
        <p className="mt-3 text-[17px] font-semibold tracking-[-0.01em]">Boost the Lohri post for 3 days</p>
        <p className="mt-1.5 text-sm leading-relaxed text-muted">
          ₹150 a day to women 25–45 within 10 km of Ludhiana. Stops by itself on Monday.
        </p>
        <div className="mt-4 rounded-xl bg-surface-2 p-3">
          <div className="flex justify-between text-xs text-muted">
            <span>Ad spend this month</span>
            <span className="tabular">₹840 of ₹3,000</span>
          </div>
          <div className="progress mt-2 bg-white">
            <span style={{ width: "28%" }} />
          </div>
        </div>
        <div className="mt-4 flex gap-2">
          <span className="btn btn-primary flex-1">
            <Icon name="check" size={15} strokeWidth={2.25} /> Approve
          </span>
          <span className="btn btn-ghost flex-1">
            <Icon name="x" size={14} /> Say no
          </span>
        </div>
      </div>
    </div>
  );
}
