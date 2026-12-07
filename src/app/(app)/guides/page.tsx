import Link from "next/link";
import { requireUser } from "@/lib/session";
import { GuideDone } from "./guide-done";
import { Icon, PageHeader, type IconName } from "@/components/ui";

// Static, free guides: no AI needed. App menus change from time to time,
// so keep these updated (later: add screenshots for each step).
const GUIDES: { id: string; key: string; icon: IconName; title: string; time: string; why: string; steps: string[] }[] = [
  {
    id: "instagram",
    key: "insta",
    icon: "instagram",
    title: "Instagram Business account",
    time: "10 min",
    why: "A Business account gives you insights, a contact button and lets you run ads.",
    steps: [
      "Install Instagram and sign up with your business email or phone number.",
      "Username: use your brand name, e.g. @simransmasale (keep it short, no random numbers).",
      "Profile photo: upload your logo from the Brand Kit.",
      "Open your profile → ☰ menu → Settings → look for 'Account type and tools' → 'Switch to professional account'.",
      "Choose 'Business', pick a category (e.g. 'Food & Beverage') and add your contact details.",
      "Bio: what you sell + city + how to order. Example: 'Homemade Punjabi masale 🌶️ | Ludhiana | DM or WhatsApp to order 👇'.",
      "Add your WhatsApp link in the bio once WhatsApp Business is set up.",
    ],
  },
  {
    id: "facebook",
    key: "fb",
    icon: "facebook",
    title: "Facebook Page + Meta Business Suite",
    time: "15 min",
    why: "Meta Business Suite lets you post to Facebook & Instagram together, reply to all messages in one inbox, and run ads.",
    steps: [
      "Log in to your personal Facebook, then go to facebook.com/pages/create.",
      "Page name = brand name. Category: e.g. 'Food & beverage'. Add a short bio.",
      "Upload your logo as the profile picture and a product photo as the cover.",
      "Open business.facebook.com (Meta Business Suite) with the same login.",
      "In Settings, find the accounts section and connect your Instagram Business account.",
      "Test it: create one post in Business Suite and publish to both Facebook and Instagram.",
    ],
  },
  {
    id: "whatsapp",
    key: "whatsapp",
    icon: "whatsapp",
    title: "WhatsApp Business",
    time: "10 min",
    why: "In India most small-business orders happen on WhatsApp. Make it look professional.",
    steps: [
      "Install the 'WhatsApp Business' app (free, separate from normal WhatsApp).",
      "Verify a number you'll use for orders (can be a second SIM).",
      "Fill the business profile: name, logo, category, address/city, hours.",
      "Add a Catalog: each product with photo, price and description.",
      "Set a Greeting message: 'Namaste! 🙏 Thanks for messaging. Here's our catalog…'",
      "Create Quick replies for prices, delivery charges and payment (UPI) details.",
      "Copy your wa.me link and add it to your Instagram bio and Facebook Page.",
    ],
  },
  {
    id: "google",
    key: "google",
    icon: "pin",
    title: "Google Business Profile (optional)",
    time: "15 min",
    why: "Shows your business on Google Search and Maps when people nearby search for your product.",
    steps: [
      "Go to business.google.com and sign in with a Google account.",
      "Add your business name, category and service area (you can hide your home address).",
      "Complete the verification Google asks for (methods vary).",
      "Add photos, hours, WhatsApp number and a short description.",
      "Ask your first 10 happy customers for a Google review.",
    ],
  },
];

export default async function GuidesPage() {
  const user = await requireUser();
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Your brand"
        title="Setup Guides"
        description={
          <>
            Step-by-step, in simple words. Tick each one off when you&apos;re done.
            <span className="mt-1 block text-xs text-subtle">
              Menu names inside these apps change sometimes. If a button looks different, search for the words in the app&apos;s settings.
            </span>
          </>
        }
      />
      <Link href="/connections/coach" className="card card-hover flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand" aria-hidden>
          <Icon name="chat" size={21} />
        </span>
        <span className="flex-1">
          <span className="block font-semibold text-foreground">Want your agent to post and reply for you? Use the setup coach.</span>
          <span className="block text-sm text-muted">
            It asks one question at a time (English or Hinglish), shows each screen, then connects Facebook, Instagram,
            WhatsApp and ads and checks every step with Meta.
          </span>
        </span>
        <span className="btn btn-primary self-start sm:self-auto">
          Start <Icon name="arrowRight" size={16} />
        </span>
      </Link>
      {GUIDES.map((g) => (
        <section key={g.id} id={g.id} className="card scroll-mt-6 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-1 gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-ink-2" aria-hidden>
                <Icon name={g.icon} size={19} />
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-semibold tracking-[-0.01em]">{g.title}</h2>
                <p className="mt-0.5 text-sm text-muted">
                  <span className="badge mr-1.5 align-[1px]">
                    <Icon name="clock" size={11} /> {g.time}
                  </span>
                  {g.why}
                </p>
              </div>
            </div>
            <GuideDone checkKey={g.key} done={!!user.checklist[g.key]} />
          </div>
          <ol className="mt-4 space-y-2">
            {g.steps.map((s, i) => (
              <li key={i} className="flex gap-3 text-sm">
                <span className="tabular flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xs font-semibold text-ink-2">
                  {i + 1}
                </span>
                <span className="pt-0.5 text-ink-2">{s}</span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
