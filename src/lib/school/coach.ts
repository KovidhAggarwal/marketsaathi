import { z } from "zod";
import type { User } from "../db";
import { LESSONS, getLesson, type Lesson } from "./curriculum";
import type { CoachMessage } from "./store";

// The Marketing Coach: a sparring partner that knows the owner's profile, the lessons
// and the brand examples. It challenges ideas, applies a framework and ends with next steps.
// Mock mode (default) is pure, deterministic and offline. Live mode calls Claude.

export type CoachReply = { reply: string; lessonIds: string[]; nextSteps: string[] };

export const CoachReplySchema = z.object({
  reply: z.string().describe("The coach's answer in simple English (Hinglish words OK), 60–220 words, short paragraphs."),
  lessonIds: z.array(z.string()).describe("Ids of the lessons this answer applies (from the lesson list). 0–2 ids."),
  nextSteps: z.array(z.string()).describe("2–4 concrete things the owner can do this week, each under 25 words."),
});

/** How many past messages we send to the model as history. */
export const HISTORY_FOR_MODEL = 20;

// ---------- owner context ----------

export type OwnerFacts = {
  firstName: string;
  brand: string;
  product: string;
  category: string;
  city: string;
  target: string;
  price: string;
  budget: string;
  usp: string;
  pricePosition: string;
  pillars: string[];
  colours: string[];
};

export function ownerFacts(user: User): OwnerFacts {
  const o = user.onboarding;
  return {
    firstName: o.ownerName.trim().split(/\s+/)[0] || "ji",
    brand: user.chosenName || o.businessName || "your brand",
    product: o.product,
    category: o.category,
    city: o.city,
    target: o.targetCustomer || user.profile?.persona.description || "",
    price: o.priceRange,
    budget: o.monthlyBudget,
    usp: user.profile?.usp ?? "",
    pricePosition: user.profile?.pricePosition ?? "",
    pillars: user.profile?.contentPillars ?? [],
    colours: user.brandKit?.palette.map((p) => p.name) ?? [],
  };
}

/** Owner context block for the live model. Plain text, one fact per line. */
export function ownerContextText(user: User): string {
  const o = user.onboarding;
  const f = ownerFacts(user);
  const lines = [
    "ABOUT THE OWNER YOU ARE COACHING",
    `Owner: ${o.ownerName}`,
    `Brand: ${f.brand}`,
    `Sells: ${o.product} (category: ${o.category})`,
    `City: ${o.city}`,
    o.targetCustomer && `Target customer (owner's words): ${o.targetCustomer}`,
    o.priceRange && `Price range: ${o.priceRange}`,
    o.monthlyBudget && `Monthly marketing budget: ${o.monthlyBudget}`,
    o.language && `Preferred language: ${o.language}`,
    o.story && `Story: ${o.story}`,
  ];
  if (user.profile) {
    const p = user.profile;
    lines.push(
      `Brand profile summary: ${p.summary}`,
      `USP: ${p.usp}`,
      `Price position: ${p.pricePosition}`,
      `Persona: ${p.persona.name}, ${p.persona.age}. ${p.persona.description} Pain points: ${p.persona.painPoints.join("; ")}. Online at: ${p.persona.whereTheyAreOnline.join(", ")}.`,
      `Tone: ${p.tone}`,
      `Content pillars: ${p.contentPillars.join(", ")}`,
    );
  }
  if (user.brandKit) {
    const k = user.brandKit;
    lines.push(
      `Brand kit colours: ${k.palette.map((c) => `${c.name} ${c.hex}`).join(", ")}`,
      `Fonts: ${k.fonts.heading} / ${k.fonts.body}`,
      `Voice do: ${k.voice.do.join("; ")}. Voice don't: ${k.voice.dont.join("; ")}`,
    );
  }
  return lines.filter(Boolean).join("\n");
}

// ---------- stable lesson context (cached) ----------

const COACH_RULES = `YOU ARE THE MARKETING COACH inside MarketSaathi's Marketing School.
You help first-time Indian sellers (homemade food, clothing, bakery, beauty) think through marketing ideas, back and forth.
How to coach:
- Write in simple English. Hinglish words are fine if the owner uses them. Short paragraphs, no jargon without a plain explanation.
- First understand the idea. Then apply ONE or TWO frameworks from the lessons below, by name, to the owner's actual product, city, customer and budget.
- Challenge the idea honestly: point out the weak spot or the risky assumption, and ask one sharp question. Be kind but don't just agree.
- Use the brand examples below only as they are written; never invent facts, numbers, reviews or brand stories. If you are unsure, say so.
- Prefer cheap, do-it-yourself actions (WhatsApp, Instagram, local community) over paid ads, unless the numbers support ads.
- Always end with 2–4 concrete next steps for this week in nextSteps. Put lesson ids you used in lessonIds.
- If the owner asks for something outside marketing (legal, tax, medical claims), give general guidance and suggest a professional.`;

export function lessonDigest(): string {
  return LESSONS.map((l) =>
    [
      `LESSON ${l.id}: ${l.title} (framework: ${l.framework})`,
      `Key points: ${l.keyPoints.join(" | ")}`,
      `Example: ${l.example.brand} [${l.example.status}]: ${l.example.story} Lesson: ${l.example.lesson}`,
      `This-week exercise: ${l.exercise.title}: ${l.exercise.steps.join(" / ")}`,
    ].join("\n"),
  ).join("\n\n");
}

let cachedContext: string | null = null;
/** Rules + every lesson. Identical on every call so prompt caching can reuse it. */
export function coachCachedContext(): string {
  cachedContext ??= `${COACH_RULES}\n\nLESSONS AND BRAND EXAMPLES\n\n${lessonDigest()}`;
  return cachedContext;
}

/** Turn stored chat into model turns: last N, starting with a user turn. */
export function historyForModel(chat: CoachMessage[]): { role: "user" | "assistant"; content: string }[] {
  const recent = chat.slice(-HISTORY_FOR_MODEL);
  const firstUser = recent.findIndex((m) => m.role === "user");
  if (firstUser < 0) return [];
  return recent.slice(firstUser).map((m) => ({
    role: m.role === "user" ? ("user" as const) : ("assistant" as const),
    content:
      m.role === "coach" && m.nextSteps?.length
        ? `${m.text}\n\nNext steps:\n${m.nextSteps.map((s) => `- ${s}`).join("\n")}`
        : m.text,
  }));
}

// ---------- matching ----------

/** Lessons whose keywords appear in the text, best match first. */
export function matchLessons(text: string): Lesson[] {
  const t = ` ${text.toLowerCase()} `;
  const scored = LESSONS.map((l) => {
    let score = 0;
    for (const k of l.keywords) {
      if (k.length <= 3 ? new RegExp(`(^|[^a-z])${escapeRe(k)}([^a-z]|$)`).test(t) : t.includes(k)) score += k.includes(" ") ? 2 : 1;
    }
    return { l, score };
  }).filter((x) => x.score > 0);
  scored.sort((a, b) => b.score - a.score);
  return scored.map((x) => x.l);
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
}

/** Rupee amounts mentioned in a message, e.g. "₹250", "Rs 1,200", "300 rupees". */
export function rupeeAmounts(text: string): number[] {
  const out: number[] = [];
  const re = /(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d+)?)|([\d,]+(?:\.\d+)?)\s*(?:rs\b|rupees?|₹)/gi;
  for (const m of text.matchAll(re)) {
    const n = Number((m[1] ?? m[2]).replace(/,/g, ""));
    if (Number.isFinite(n) && n > 0) out.push(n);
  }
  return out;
}

// ---------- mock coach ----------

type Tpl = (f: OwnerFacts) => string;

const LENS: Record<string, Tpl> = {
  stp: (f) =>
    `Let's use STP (segment, target, position). Right now, who exactly is this for? "${f.target || "Everyone"}" is a start. For ${f.product} in ${f.city}, pick ONE group you can reach free this week, and make every word of this idea speak to them.`,
  "jobs-to-be-done": (f) =>
    `Think jobs-to-be-done: what job is someone "hiring" ${f.product} for? A gift, a quick dinner, a taste of home, looking good at an event? Your idea should show that moment, not just the product.`,
  positioning: (f) =>
    `This is a positioning question. Fill the line: For [${f.target || "your customer"}] who [want], ${f.brand} is the [${f.category.toLowerCase()}] that [benefit], because [proof]. ${f.usp ? `Your profile's USP says: "${f.usp}". Does this idea prove that, or dilute it?` : "Does this idea prove your one promise, or dilute it?"}`,
  "four-ps": (f) =>
    `Check it against the 4Ps: Product (pack, size), Price${f.price ? ` (you're at ${f.price})` : ""}, Place (where they order) and Promotion. A good idea changes one P on purpose and keeps the others consistent.`,
  "pricing-psychology": (f) =>
    `On price: cost is your floor, value to the buyer is your ceiling. ${f.price ? `At ${f.price}, what` : "What"} do buyers compare you with? Show the biggest pack first as an anchor, and offer a small trial pack instead of a deep discount.`,
  "unit-economics": (f) =>
    `Let's do the money maths before anything else. On one order of ${f.product}: price minus (material + packing + delivery + fees) = your margin. If you spend on ads, cost per new customer must stay below that margin, unless they reorder.${f.budget ? ` With a budget of ${f.budget}, every rupee should be tracked to orders.` : ""}`,
  "buyer-journey": () =>
    `Map it on AIDA: Attention → Interest → Desire → Action. Which step does this idea help? If people already see you but don't order, more "attention" won't fix it; fix the step where they drop off.`,
  "content-that-sells": (f) =>
    `For content, rotate Teach, Show, Tell. ${f.pillars.length ? `Your content pillars are ${f.pillars.slice(0, 3).join(", ")}. ` : ""}Use your own real photos, and your true "why I started" story. Regular posting beats one perfect post.`,
  "word-of-mouth": () =>
    `This is word-of-mouth territory. People share things that make them look good, help a friend, or move them. Give them a ready-to-forward WhatsApp message and a small thank-you for both sides.`,
  "retention-ltv": (f) =>
    `Think lifetime value: margin per order × how many times they buy. A ${f.city} buyer who reorders 6 times is worth 6× the first order. Old customers already trust you, so a timely reminder is the cheapest sale you'll make.`,
  "brand-memory": (f) =>
    `On brand: what should people remember? Pick 2–3 assets${f.colours.length ? ` (your kit has ${f.colours.slice(0, 2).join(" and ")})` : ""} and your face or hands, and use them the same way everywhere. Consistent quality is brand building too.`,
  "test-and-learn": () =>
    `Don't bet big on a guess. Run a small test: change ONE thing, keep the rest the same, and count DMs and orders (not likes) for a week.`,
};

const CHALLENGE: Record<string, [Tpl, Tpl]> = {
  stp: [
    (f) => `My challenge: if a stranger in ${f.city} saw this, would they know in 3 seconds that it's for them? Who are you happy NOT to target?`,
    () => `Which group already buys most from you? Is this idea for them, or for a group you only hope to win?`,
  ],
  "jobs-to-be-done": [
    () => `My challenge: when your last 3 buyers ordered, what were they actually trying to get done? Do you know, or are you guessing?`,
    () => `If the job is "gift", your competition is sweets and flowers, not just other sellers. Does this idea beat them?`,
  ],
  positioning: [
    () => `My challenge: what's your reason to believe? "Best quality" is not a reason; a fact about your process is.`,
    () => `What will you stop doing because it doesn't fit your one-line promise?`,
  ],
  "four-ps": [
    () => `My challenge: which of your 4Ps is weakest right now? Is this idea fixing that one, or polishing a strong one?`,
    () => `Does the pack, price and place all tell the same story as this idea?`,
  ],
  "pricing-psychology": [
    () => `My challenge: are you discounting because buyers really can't pay, or because you haven't explained why you're worth it?`,
    () => `If you raised price by ₹20 and explained the value, how many buyers would really leave? Have you tested it?`,
  ],
  "unit-economics": [
    () => `My challenge: do you know your exact margin per order, including delivery and packing? Write the number before spending.`,
    () => `If an ad gets you a customer for ₹200 and your margin is ₹80, how many reorders do you need to make it worth it?`,
  ],
  "buyer-journey": [
    () => `My challenge: where exactly are people dropping off: views to DMs, or DMs to orders? Check last month's numbers.`,
    () => `How fast do you reply to DMs, and is your price visible without asking? Those two kill a lot of orders.`,
  ],
  "content-that-sells": [
    () => `My challenge: can you keep this up 3 times a week for 3 months? If not, make it simpler so you can.`,
    () => `Is this post about you, or about the buyer's life? Teach or show something they'll save.`,
  ],
  "word-of-mouth": [
    () => `My challenge: why would a happy customer bother to share this? What's in it for them: looking good, helping a friend, a small reward?`,
    () => `Is sharing effortless? Count the taps it takes for a customer to forward you to a friend.`,
  ],
  "retention-ltv": [
    () => `My challenge: how many of last month's buyers ordered again? If you don't know, that's step one.`,
    () => `Are you spending more effort on strangers than on people who already love your product?`,
  ],
  "brand-memory": [
    () => `My challenge: if I covered your name, would people still recognise your post or pack? What makes it yours?`,
    () => `What's your plan if a customer complains about quality publicly? Trust is part of your brand.`,
  ],
  "test-and-learn": [
    () => `My challenge: what result would make you drop this idea? Decide before you test.`,
    () => `Are you changing one thing, or five things at once? Five makes the result useless.`,
  ],
};

const GREETING = /^(hi+|hello|hey|namaste|namaskar|hii+|good (morning|evening|afternoon)|sat sri akal|salaam)\b/i;
const THANKS = /^(thanks|thank you|thx|ok(ay)?|shukriya|dhanyavaad|great|cool|got it)\b/i;

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function personalise(step: string, f: OwnerFacts): string {
  return step.replace(/your product/gi, f.product);
}

/** Free, offline, framework-based reply. Never touches the network. */
export function mockCoachReply(opts: {
  message: string;
  user: User;
  history?: CoachMessage[];
  lessonId?: string;
}): CoachReply {
  const f = ownerFacts(opts.user);
  const msg = opts.message.trim();
  const history = opts.history ?? [];

  if (GREETING.test(msg) && msg.split(/\s+/).length <= 4) {
    return {
      reply: `Namaste ${f.firstName}! I'm your Marketing Coach. Tell me an idea you're thinking about for ${f.brand}: a Diwali offer, a new pack, a price change, an Instagram plan, anything. I'll test it against what business schools teach (STP, 4Ps, pricing, word of mouth…) and we'll end with clear next steps.`,
      lessonIds: [],
      nextSteps: [
        "Type one idea in a sentence, e.g. “Should I give 20% off for Diwali?”",
        "Or ask “Who should my customer be?” to start from the basics.",
      ],
    };
  }

  if (THANKS.test(msg) && msg.split(/\s+/).length <= 4) {
    const last = [...history].reverse().find((m) => m.role === "coach" && m.nextSteps?.length);
    return {
      reply: `Anytime, ${f.firstName}! Do one step this week and tell me what happened: real results beat any theory. 💪`,
      lessonIds: last?.lessonIds ?? [],
      nextSteps: last?.nextSteps?.slice(0, 2) ?? ["Come back with your next idea or your results."],
    };
  }

  // Which lessons apply: the message first, then the lesson the owner came from, then the last topic.
  const matched = matchLessons(msg);
  const hinted = opts.lessonId ? getLesson(opts.lessonId) : undefined;
  const lastTopic = [...history].reverse().find((m) => m.role === "coach" && m.lessonIds?.length)?.lessonIds?.[0];
  const primary =
    matched[0] ?? hinted ?? (lastTopic ? getLesson(lastTopic) : undefined) ?? getLesson("positioning")!;
  const secondary = matched.find((l) => l.id !== primary.id);

  const timesUsed = history.filter((m) => m.role === "coach" && m.lessonIds?.[0] === primary.id).length;
  const challenge = CHALLENGE[primary.id]?.[timesUsed % 2] ?? (() => "What would make this idea fail?");

  const quote = msg.length > 90 ? `${msg.slice(0, 87).trimEnd()}…` : msg;
  const openers = [
    `Good, let's think this through, ${f.firstName}.`,
    `Achha idea to explore, ${f.firstName}. Let's test it.`,
    `Let's pressure-test this, ${f.firstName}.`,
  ];
  const parts: string[] = [`${openers[hash(msg) % openers.length]} You said: “${quote}”`];
  parts.push(LENS[primary.id]?.(f) ?? primary.keyPoints.join(" "));
  if (secondary) parts.push(`Also look at it through "${secondary.title}": ${secondary.keyPoints[0]}`);

  const maths = moneyMaths(msg, primary.id);
  if (maths) parts.push(maths);

  parts.push(`Real example: ${primary.example.brand}. ${primary.example.lesson}`);
  parts.push(challenge(f));

  const nextSteps = primary.exercise.steps.slice(0, 3).map((s) => personalise(s, f));
  nextSteps.push(`Read the ${primary.minutes}-min lesson “${primary.title}” in Marketing School.`);

  return {
    reply: parts.join("\n\n"),
    lessonIds: [primary.id, ...(secondary ? [secondary.id] : [])],
    nextSteps,
  };
}

/** If the owner gave a price and a cost (or a discount), do the sum for them. */
export function moneyMaths(message: string, lessonId: string): string | null {
  const amounts = rupeeAmounts(message);
  const pct = message.match(/(\d{1,2})\s*%/);
  const t = message.toLowerCase();
  if (amounts.length >= 2 && /cost|kharcha|lagat|making|spend/.test(t)) {
    const [a, b] = amounts;
    const price = Math.max(a, b);
    const cost = Math.min(a, b);
    const margin = price - cost;
    return `Quick maths: if you sell at ₹${price} and it costs ₹${cost}, you keep ₹${margin} per order (${Math.round((margin / price) * 100)}% margin). Check that delivery and packing are inside that ₹${cost}.`;
  }
  if (amounts.length >= 1 && pct && (lessonId === "pricing-psychology" || lessonId === "unit-economics" || /off|discount/.test(t))) {
    const price = amounts[0];
    const p = Number(pct[1]);
    const after = Math.round(price * (1 - p / 100));
    return `Quick maths: ${p}% off ₹${price} is ₹${after}. That ₹${price - after} comes straight out of your margin on every order, so you'd need more orders just to earn the same. A combo or small gift may cost you less.`;
  }
  return null;
}
