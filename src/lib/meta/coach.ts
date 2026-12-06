import type { CoachAnswer, CoachStepId, SetupProgress } from "@/lib/types/publishing";
import type { Check, CheckId } from "./checks";

// The setup coach: what a non-technical owner must do themselves on Meta (we cannot create accounts for
// them; see docs/META-CONNECT.md §1), screen by screen, in simple English and Hinglish. Each step names
// the API checks that prove it worked, so "I did it" turns into a green tick after they connect.

export type Lang = "en" | "hi";
export type L = { en: string; hi: string };

export type Screen = {
  title: L;
  body: L;
  /** Illustration: which app, and the button to tap (drawn as a highlighted pill). */
  app: "Facebook" | "Instagram" | "WhatsApp Business" | "Ads Manager" | "Phone" | "MarketSaathi";
  tap?: L;
  link?: { href: string; label: L };
};

export type CoachStep = {
  id: CoachStepId;
  icon: string;
  title: L;
  question: L;
  why: L;
  minutes: number;
  kind: "setup" | "connect";
  optional?: boolean;
  /** API checks that verify this step after connecting. */
  verifiedBy: CheckId[];
  screens: Screen[];
};

export const DEFAULT_SETUP: SetupProgress = { lang: "en", answers: {} };

export const COACH_STEPS: CoachStep[] = [
  {
    id: "fb_account",
    icon: "👤",
    kind: "setup",
    minutes: 5,
    title: { en: "Your own Facebook login", hi: "Aapka apna Facebook login" },
    question: { en: "Do you have your own Facebook account?", hi: "Kya aapka apna Facebook account hai?" },
    why: {
      en: "Meta only lets each person make their own account, so nobody (not even MarketSaathi) can make it for you. We never ask for your password.",
      hi: "Meta har insaan ko sirf apna account banane deta hai, isliye koi aur (MarketSaathi bhi nahi) aapke liye nahi bana sakta. Hum kabhi aapka password nahi maangte.",
    },
    verifiedBy: ["fb_connected"],
    screens: [
      {
        app: "Phone",
        title: { en: "Install Facebook", hi: "Facebook install karein" },
        body: { en: "Open Play Store, search “Facebook” and install it. Already have it? Skip to the next screen.", hi: "Play Store kholiye, “Facebook” search karke install kariye. Pehle se hai? Agli screen par jaiye." },
        tap: { en: "Install", hi: "Install" },
        link: { href: "https://play.google.com/store/apps/details?id=com.facebook.katana", label: { en: "Open Play Store", hi: "Play Store kholein" } },
      },
      {
        app: "Facebook",
        title: { en: "Create new account", hi: "Naya account banayein" },
        body: { en: "Tap “Create new account”. Use your real name and your own mobile number.", hi: "“Create new account” dabaiye. Apna asli naam aur apna mobile number daaliye." },
        tap: { en: "Create new account", hi: "Create new account" },
        link: { href: "https://www.facebook.com/r.php", label: { en: "Or sign up on the website", hi: "Ya website par sign up karein" } },
      },
      {
        app: "Facebook",
        title: { en: "Type the code from SMS", hi: "SMS wala code daaliye" },
        body: { en: "Facebook sends a code to your phone. Type it in. Keep your password to yourself.", hi: "Facebook aapke phone par code bhejega. Woh code daaliye. Password kisi ko mat batayiye." },
        tap: { en: "Confirm", hi: "Confirm" },
      },
    ],
  },
  {
    id: "page",
    icon: "📘",
    kind: "setup",
    minutes: 5,
    title: { en: "A Facebook Page for your shop", hi: "Dukaan ka Facebook Page" },
    question: { en: "Does your shop have a Facebook Page?", hi: "Kya aapki dukaan ka Facebook Page hai?" },
    why: {
      en: "Posts, replies and ads go out from the Page, not your personal profile.",
      hi: "Posts, replies aur ads Page se jaate hain, aapki personal profile se nahi.",
    },
    verifiedBy: ["page", "page_tasks"],
    screens: [
      {
        app: "Facebook",
        title: { en: "Open “Create a Page”", hi: "“Create a Page” kholiye" },
        body: { en: "Tap the button below. It opens Facebook's own Page maker.", hi: "Neeche ka button dabaiye. Facebook ka apna Page banane wala page khulega." },
        tap: { en: "Create Page", hi: "Create Page" },
        link: { href: "https://www.facebook.com/pages/create", label: { en: "Open Create a Page", hi: "Create a Page kholein" } },
      },
      {
        app: "Facebook",
        title: { en: "Name and category", hi: "Naam aur category" },
        body: { en: "Page name = your shop name. Category: what you sell (for example “Grocery store”).", hi: "Page ka naam = dukaan ka naam. Category: aap kya bechte hain (jaise “Grocery store”)." },
        tap: { en: "Create Page", hi: "Create Page" },
      },
      {
        app: "Facebook",
        title: { en: "Add your logo", hi: "Logo lagaiye" },
        body: { en: "Profile picture: your logo from the Brand Kit. Cover: a nice product photo. Add phone and city.", hi: "Profile photo: Brand Kit wala logo. Cover: product ki achhi photo. Phone aur shehar bhi daaliye." },
        tap: { en: "Save", hi: "Save" },
      },
    ],
  },
  {
    id: "instagram",
    icon: "📸",
    kind: "setup",
    minutes: 5,
    title: { en: "Instagram professional account, linked to the Page", hi: "Instagram professional account, Page se juda hua" },
    question: { en: "Is your Instagram a professional (Business) account linked to your Page?", hi: "Kya aapka Instagram professional (Business) account hai aur Page se juda hai?" },
    why: {
      en: "Meta only lets apps post to professional Instagram accounts that are linked to a Facebook Page.",
      hi: "Meta sirf un professional Instagram accounts par post karne deta hai jo Facebook Page se jude hon.",
    },
    verifiedBy: ["instagram"],
    screens: [
      {
        app: "Instagram",
        title: { en: "Open Settings", hi: "Settings kholiye" },
        body: { en: "In Instagram: your profile → ☰ menu (top right) → “Account type and tools”.", hi: "Instagram mein: apni profile → ☰ menu (upar daayein) → “Account type and tools”." },
        tap: { en: "Account type and tools", hi: "Account type and tools" },
      },
      {
        app: "Instagram",
        title: { en: "Switch to professional", hi: "Professional par switch karein" },
        body: { en: "Tap “Switch to professional account”, choose “Business”, pick your category. It is free.", hi: "“Switch to professional account” dabaiye, “Business” chuniye, category chuniye. Yeh free hai." },
        tap: { en: "Switch to professional account", hi: "Switch to professional account" },
      },
      {
        app: "Facebook",
        title: { en: "Link it to your Page", hi: "Page se jodiye" },
        body: { en: "Open Meta Business Suite → Settings → Instagram account → Connect. Log in to Instagram there.", hi: "Meta Business Suite kholiye → Settings → Instagram account → Connect. Wahan Instagram login kariye." },
        tap: { en: "Connect account", hi: "Connect account" },
        link: { href: "https://business.facebook.com/", label: { en: "Open Meta Business Suite", hi: "Meta Business Suite kholein" } },
      },
    ],
  },
  {
    id: "whatsapp_app",
    icon: "💬",
    kind: "setup",
    minutes: 5,
    title: { en: "WhatsApp Business on your shop number", hi: "Dukaan ke number par WhatsApp Business" },
    question: { en: "Do you use the WhatsApp Business app on your shop number?", hi: "Kya aap dukaan ke number par WhatsApp Business app chalate hain?" },
    why: {
      en: "You can keep using the app on your phone. Your agent will answer from the same number.",
      hi: "Aap phone par app chalate rahiye. Aapka agent usi number se jawab dega.",
    },
    verifiedBy: ["wa_connected"],
    screens: [
      {
        app: "Phone",
        title: { en: "Install WhatsApp Business", hi: "WhatsApp Business install karein" },
        body: { en: "It is a free, separate green app with a “B”. Use your shop number (a second SIM is fine).", hi: "Yeh free, alag hara app hai jisme “B” likha hai. Dukaan ka number lagaiye (doosra SIM bhi chalega)." },
        tap: { en: "Install", hi: "Install" },
        link: { href: "https://play.google.com/store/apps/details?id=com.whatsapp.w4b", label: { en: "Open Play Store", hi: "Play Store kholein" } },
      },
      {
        app: "WhatsApp Business",
        title: { en: "Fill your business profile", hi: "Business profile bhariye" },
        body: { en: "Shop name, logo, category, city and hours. Customers see this.", hi: "Dukaan ka naam, logo, category, shehar aur timing. Customers yeh dekhte hain." },
        tap: { en: "Business profile", hi: "Business profile" },
      },
    ],
  },
  {
    id: "ads_payment",
    icon: "🎯",
    kind: "setup",
    minutes: 4,
    optional: true,
    title: { en: "Payment method for ads (only if you want ads)", hi: "Ads ke liye payment (sirf agar ads chahiye)" },
    question: { en: "Do you want your agent to run small ads within your budget?", hi: "Kya aap chahte hain agent aapke budget mein chhote ads chalaye?" },
    why: {
      en: "Meta charges your own UPI or card for ads. You add it yourself; we never see card details. Your agent never goes above your daily and monthly caps.",
      hi: "Ads ka paisa Meta aapke apne UPI ya card se leta hai. Aap khud daaliye; hum card details kabhi nahi dekhte. Agent aapki daily aur monthly limit se upar kabhi nahi jayega.",
    },
    verifiedBy: ["ad_account", "ad_payment"],
    screens: [
      {
        app: "Ads Manager",
        title: { en: "Open payment settings", hi: "Payment settings kholiye" },
        body: { en: "Tap the button below. Log in with your own Facebook.", hi: "Neeche ka button dabaiye. Apne Facebook se login kariye." },
        tap: { en: "Payment settings", hi: "Payment settings" },
        link: { href: "https://business.facebook.com/billing_hub/payment_settings", label: { en: "Open payment settings", hi: "Payment settings kholein" } },
      },
      {
        app: "Ads Manager",
        title: { en: "Add UPI or card", hi: "UPI ya card jodiye" },
        body: { en: "Tap “Add payment method” and choose UPI or card. Meta may ask for a small check payment.", hi: "“Add payment method” dabaiye, UPI ya card chuniye. Meta ek chhota check payment maang sakta hai." },
        tap: { en: "Add payment method", hi: "Add payment method" },
      },
    ],
  },
  {
    id: "connect_meta",
    icon: "🔗",
    kind: "connect",
    minutes: 1,
    title: { en: "Connect Facebook, Instagram and ads", hi: "Facebook, Instagram aur ads jodiye" },
    question: { en: "Ready to connect? One tap, then press Continue in Facebook's window.", hi: "Jodne ke liye taiyaar? Ek tap, phir Facebook ki window mein Continue dabaiye." },
    why: {
      en: "Facebook asks you which Page, Instagram and ad account to share. Leave every tick on. You can disconnect any time.",
      hi: "Facebook poochega kaunsa Page, Instagram aur ad account dena hai. Saare tick on rehne dijiye. Kabhi bhi disconnect kar sakte hain.",
    },
    verifiedBy: ["fb_connected", "permissions", "meta_webhooks"],
    screens: [],
  },
  {
    id: "connect_whatsapp",
    icon: "🟢",
    kind: "connect",
    minutes: 2,
    title: { en: "Connect WhatsApp", hi: "WhatsApp jodiye" },
    question: { en: "Connect your WhatsApp number? Meta will send an OTP to it.", hi: "WhatsApp number jodein? Meta us par OTP bhejega." },
    why: {
      en: "In Meta's window you pick your business, type your number and the OTP. We never see the OTP.",
      hi: "Meta ki window mein business chuniye, number aur OTP daaliye. OTP hum kabhi nahi dekhte.",
    },
    verifiedBy: ["wa_connected", "wa_verified", "wa_webhooks"],
    screens: [],
  },
];

export function t(l: L, lang: Lang) {
  return l[lang] ?? l.en;
}

export type StepStatus = "verified" | "needs_fix" | "said_done" | "skipped" | "todo";

export type StepView = {
  step: CoachStep;
  status: StepStatus;
  answer?: CoachAnswer;
  /** First failing check's fix, when needs_fix. */
  fix?: string;
};

/**
 * Status of each step from the owner's answers and the API checks. A failing check beats "I did it"
 * (we trust Meta over memory); a passing check beats "not yet" (they already had it).
 */
export function coachView(progress: SetupProgress | undefined, checks: Check[]): StepView[] {
  const p = progress ?? DEFAULT_SETUP;
  const byId = new Map(checks.map((c) => [c.id, c]));
  return COACH_STEPS.map((step) => {
    const answer = p.answers[step.id];
    const optional = step.optional && !p.wantsAds;
    if (step.id === "ads_payment" && p.wantsAds === false) return { step, status: "skipped", answer };
    const relevant = step.verifiedBy.map((id) => byId.get(id)).filter((c): c is Check => !!c);
    // Only judge by checks once the platform is connected (otherwise every check is just "not yet").
    const connected = relevant.length > 0 && relevant.length === step.verifiedBy.length;
    if (connected) {
      const failing = relevant.find((c) => !c.ok && !(c.optional && optional));
      if (!failing) return { step, status: "verified", answer };
      return { step, status: "needs_fix", answer, fix: failing.fix };
    }
    if (answer === "skip") return { step, status: "skipped", answer };
    if (answer === "have" || answer === "done") return { step, status: "said_done", answer };
    return { step, status: "todo", answer };
  });
}

/** The step the chat coach should ask about next (first one that is not done/skipped). */
export function nextStep(view: StepView[]): StepView | null {
  return view.find((v) => v.status === "todo" || v.status === "needs_fix") ?? null;
}

export function progressCount(view: StepView[]) {
  const done = view.filter((v) => v.status === "verified" || v.status === "said_done" || v.status === "skipped").length;
  return { done, total: view.length };
}
