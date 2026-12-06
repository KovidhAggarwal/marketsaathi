import Link from "next/link";
import { requireUser } from "@/lib/session";
import { GuideDone } from "./guide-done";

// Static, free guides: no AI needed. App menus change from time to time,
// so keep these updated (later: add screenshots for each step).
const GUIDES = [
  {
    id: "instagram",
    key: "insta",
    icon: "📸",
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
    icon: "📘",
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
    icon: "💬",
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
    icon: "📍",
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
      <header>
        <h1 className="font-display text-3xl font-bold">📱 Setup Guides</h1>
        <p className="mt-1 text-muted">Step-by-step, in simple words. Tick each one off when you&apos;re done.</p>
        <p className="mt-2 text-xs text-muted">Menu names inside these apps change sometimes. If a button looks different, search for the words in the app&apos;s settings.</p>
      </header>
      <Link href="/connections/coach" className="card flex items-center gap-4 border-brand/40 bg-brand-soft p-5">
        <span className="text-3xl" aria-hidden>
          💬
        </span>
        <span className="flex-1">
          <span className="block font-semibold">Want your agent to post and reply for you? Use the setup coach.</span>
          <span className="block text-sm text-muted">
            It asks one question at a time (English or Hinglish), shows each screen, then connects Facebook, Instagram,
            WhatsApp and ads and checks every step with Meta.
          </span>
        </span>
        <span className="btn btn-primary">Start →</span>
      </Link>
      {GUIDES.map((g) => (
        <section key={g.id} id={g.id} className="card scroll-mt-6 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">
                {g.icon} {g.title}
              </h2>
              <p className="mt-1 text-sm text-muted">
                ⏱️ {g.time} · {g.why}
              </p>
            </div>
            <GuideDone checkKey={g.key} done={!!user.checklist[g.key]} />
          </div>
          <ol className="mt-4 space-y-2">
            {g.steps.map((s, i) => (
              <li key={i} className="flex gap-3 text-sm">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-bold text-brand">
                  {i + 1}
                </span>
                <span className="pt-0.5">{s}</span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
