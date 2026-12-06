import Link from "next/link";
import { OnboardingForm } from "./form";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Wordmark } from "@/components/ui/Wordmark";

const YOU_GET: { icon: IconName; title: string; text: string }[] = [
  { icon: "sparkle", title: "Your brand profile", text: "What makes you different, your tone of voice and your ideal customer." },
  { icon: "palette", title: "Name, logo and colours", text: "A brand kit you can use on Instagram, packaging and WhatsApp." },
  { icon: "calendar", title: "A 30-day posting plan", text: "Captions, hashtags and festival offers, ready to approve." },
  { icon: "pulse", title: "An agent that starts working", text: "It watches your city and asks your OK before anything goes out." },
];

export default function StartPage() {
  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <Link href="/" aria-label="MarketSaathi home">
          <Wordmark />
        </Link>
        <span className="hidden items-center gap-1.5 text-xs text-muted sm:inline-flex">
          <Icon name="shield" size={14} /> Your answers stay private
        </span>
      </header>

      <main className="mx-auto grid max-w-6xl gap-10 px-4 pb-16 pt-4 sm:px-6 sm:pt-8 lg:grid-cols-[1fr_1.35fr] lg:gap-14">
        <section className="lg:sticky lg:top-8 lg:self-start">
          <p className="eyebrow !text-brand">Takes about 5 minutes</p>
          <h1 className="font-display mt-3 text-[2.1rem] font-semibold leading-[1.05] tracking-[-0.035em] text-foreground sm:text-5xl">
            Namaste! Tell us about your business.
          </h1>
          <p className="mt-4 max-w-md text-[16px] leading-relaxed text-muted">
            No marketing knowledge needed. Answer in simple words, in any language. We&apos;ll build your brand profile
            from this.
          </p>

          <div className="mt-8 hidden lg:block">
            <p className="text-sm font-semibold text-foreground">What you get in the next minute</p>
            <ul className="mt-4 space-y-4">
              {YOU_GET.map((g) => (
                <li key={g.title} className="flex gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
                    <Icon name={g.icon} size={17} />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-foreground">{g.title}</span>
                    <span className="block text-sm leading-relaxed text-muted">{g.text}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <OnboardingForm />
      </main>
    </div>
  );
}
