import Link from "next/link";
import { OnboardingForm } from "./form";

export default function StartPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <Link href="/" className="font-display text-xl font-bold text-brand">
        MarketSaathi
      </Link>
      <h1 className="font-display mt-8 text-3xl font-bold">Namaste! Tell us about your business 👋</h1>
      <p className="mt-2 text-muted">
        No marketing knowledge needed. Answer in simple words, in any language. We&apos;ll build your
        brand profile from this.
      </p>
      <OnboardingForm />
    </main>
  );
}
