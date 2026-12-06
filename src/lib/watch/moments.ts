import type { User } from "@/lib/db";
import { daysUntil, localISODate } from "@/lib/festivals";
import { businessProfile, slug } from "@/lib/intel/profile";
import type { InsightDraft } from "@/lib/intel/research";

// Night Watchman: everything happening around the business that is NOT a festival.
// Pure functions of (user, now) so the mock path is deterministic and testable.
//  - shopping moments: salary week, Father's Day, Black Friday, year-end sales... (calendar rules, real)
//  - local life: wedding season, exams, school holidays, city fairs (real patterns, approximate dates)
//  - sports + weather: example data in mock mode (live mode uses real forecasts and web search)

const DAY = 86_400_000;
const WINDOW_DAYS = 21;

const iso = (d: Date) => localISODate(d);
const at = (y: number, m: number, d: number) => new Date(y, m, d, 12);

/** nth weekday of a month, e.g. 3rd Sunday of June. weekday: 0 = Sunday. */
function nthWeekday(year: number, month: number, weekday: number, n: number) {
  const first = at(year, month, 1);
  const offset = (weekday - first.getDay() + 7) % 7;
  return at(year, month, 1 + offset + (n - 1) * 7);
}

type Moment = { date: Date; name: string; detail: string; suggestion: string; relevance?: InsightDraft["relevance"] };

function shoppingMoments(year: number, food: boolean): Moment[] {
  const thanksgiving = nthWeekday(year, 10, 4, 4);
  return [
    {
      date: nthWeekday(year, 5, 0, 3),
      name: "Father's Day",
      detail: "Gifts for papa: people look for something personal and useful.",
      suggestion: food ? "A 'papa ka favourite' masala or pickle gift pack." : "A 'gift for papa' pick from your range.",
    },
    {
      date: nthWeekday(year, 7, 0, 1),
      name: "Friendship Day",
      detail: "Young buyers send small gifts to friends.",
      suggestion: "A small ₹199–299 'for your bestie' combo.",
    },
    {
      date: at(year, 8, 5),
      name: "Teachers' Day",
      detail: "Students and parents buy small thank-you gifts for teachers.",
      suggestion: "Mini gift jars that parents can order in bulk for a class.",
    },
    {
      date: at(year, 10, 14),
      name: "Children's Day",
      detail: "Schools celebrate; parents look for treats for kids.",
      suggestion: "A kid-friendly product or a fun 'made with mummy' post.",
    },
    {
      date: new Date(thanksgiving.getTime() + DAY),
      name: "Black Friday sales",
      detail: "Online shoppers in cities expect discounts this weekend.",
      suggestion: "A 48-hour offer on your best-seller, announced on WhatsApp first.",
    },
    {
      date: at(year, 11, 20),
      name: "Year-end sale season",
      detail: "From now to New Year, people gift, party and use leftover budgets.",
      suggestion: `A year-end combo and a 'thank you for ${year}' message to past buyers.`,
    },
  ];
}

/** Salary usually lands around the 1st: the first week of the month is the easiest week to sell. */
function salaryWeek(now: Date): Moment {
  const day = now.getDate();
  const inWeek = day <= 5;
  const first = inWeek ? at(now.getFullYear(), now.getMonth(), 1) : at(now.getFullYear(), now.getMonth() + 1, 1);
  return {
    date: first,
    name: inWeek ? "It's salary week" : "Salary week is coming",
    detail: "Most salaried customers get paid around the 1st, so they spend more in the first 5 days of the month.",
    suggestion: inWeek
      ? "Send your offer on WhatsApp today: people have money this week."
      : "Plan a 'salary week' offer and post it on the 1st.",
    relevance: inWeek ? "high" : "medium",
  };
}

type Season = { from: [number, number]; to: [number, number]; name: string; detail: string; food: string; other: string };

/** Recurring life seasons in India (approximate windows). month is 0-based. */
const LIFE_SEASONS: Season[] = [
  {
    from: [10, 15], to: [1, 28],
    name: "Wedding season",
    detail: "Shaadi season: families buy in bulk for functions, shagun and guests.",
    food: "Offer bulk packs and shagun gift boxes for weddings; post 'order for your function' with your phone number.",
    other: "Show wedding-ready picks and offer bulk orders for functions.",
  },
  {
    from: [3, 15], to: [5, 30],
    name: "Summer wedding season",
    detail: "A second wedding wave in summer: bulk and gifting orders go up.",
    food: "Bulk packs for weddings and summer functions.",
    other: "Wedding-ready picks for summer functions.",
  },
  {
    from: [1, 15], to: [2, 31],
    name: "Board exam season",
    detail: "Families stay home for exams; parents want quick, healthy food and small treats for kids.",
    food: "Post 'exam-time quick meals' with your masala; offer home delivery.",
    other: "Keep posts calm and helpful; offer 'after exams' deals.",
  },
  {
    from: [4, 15], to: [5, 30],
    name: "School summer holidays",
    detail: "Kids are home, families travel to relatives and cook more at home.",
    food: "Holiday recipes kids love; travel-friendly packs for people visiting family.",
    other: "Holiday offers and travel-friendly items.",
  },
];

function seasonFor(now: Date, s: Season): { start: Date; end: Date } | null {
  const y = now.getFullYear();
  for (const year of [y - 1, y]) {
    const start = at(year, s.from[0], s.from[1]);
    const endYear = s.to[0] < s.from[0] ? year + 1 : year;
    const end = at(endYear, s.to[0], s.to[1]);
    const soon = start.getTime() - now.getTime() <= WINDOW_DAYS * DAY;
    if (soon && end.getTime() >= now.getTime()) return { start, end };
  }
  return null;
}

/** Big local fairs and events by city (approximate dates: confirm locally). */
const CITY_EVENTS: Record<string, { month: number; day: number; name: string; detail: string; suggestion: string }[]> = {
  ludhiana: [
    { month: 2, day: 20, name: "PAU Kisan Mela", detail: "Punjab Agricultural University's farmers' fair brings huge crowds from all over Punjab to Ludhiana.", suggestion: "Run a 'coming to the Mela?' offer or ask about a small stall." },
    { month: 8, day: 20, name: "PAU Kisan Mela (autumn)", detail: "The autumn farmers' fair at PAU Ludhiana: big footfall for two days.", suggestion: "Run a 'coming to the Mela?' offer or ask about a small stall." },
  ],
  amritsar: [
    { month: 10, day: 14, name: "Gurpurab at Harmandir Sahib", detail: "Lakhs of visitors come to Amritsar around Gurpurab.", suggestion: "Gift packs for visitors taking something home." },
  ],
  delhi: [
    { month: 10, day: 14, name: "India International Trade Fair (Pragati Maidan)", detail: "Two weeks of shoppers and small brands at Pragati Maidan.", suggestion: "Tell followers which stall or online offer to look for." },
  ],
  jaipur: [
    { month: 0, day: 20, name: "Jaipur Literature Festival", detail: "Visitors from all over India and abroad in Jaipur.", suggestion: "A 'take Jaipur home' gift pack." },
  ],
  mumbai: [
    { month: 1, day: 3, name: "Kala Ghoda Arts Festival", detail: "Nine days of crowds and local makers in south Mumbai.", suggestion: "A festival-week offer for visitors." },
  ],
};

const SPORTS_MONTHS = new Set([0, 1, 2, 3, 4, 9, 10, 11]); // international season + IPL (Mar–May)

function draft(key: string, source: InsightDraft["source"], title: string, when: Date, now: Date, rest: Partial<InsightDraft> & Pick<InsightDraft, "detail">): InsightDraft {
  return {
    key,
    source,
    title,
    when: iso(when),
    relevance: "medium",
    simulated: false,
    expiresAt: new Date(Math.max(when.getTime(), now.getTime()) + DAY).toISOString(),
    ...rest,
  };
}

const inDays = (d: Date, now: Date) => daysUntil(iso(d), now);
const dayWord = (n: number) => (n <= 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);

/** Shopping moments, local life seasons and city events in the next three weeks. */
export function localMoments(user: User, now: Date): InsightDraft[] {
  const p = businessProfile(user);
  const food = p.kind === "food";
  const out: InsightDraft[] = [];

  // Salary week (every month).
  const sw = salaryWeek(now);
  out.push(
    draft(`shopping:salary-week:${iso(sw.date)}`, "shopping", sw.name, sw.date, now, {
      detail: sw.detail,
      suggestion: sw.suggestion,
      relevance: sw.relevance,
      expiresAt: new Date(sw.date.getTime() + 5 * DAY).toISOString(),
    }),
  );

  // Calendar-rule shopping days.
  for (const year of [now.getFullYear(), now.getFullYear() + 1]) {
    for (const m of shoppingMoments(year, food)) {
      const n = inDays(m.date, now);
      if (n < 0 || n > WINDOW_DAYS) continue;
      out.push(
        draft(`shopping:${slug(m.name)}:${iso(m.date)}`, "shopping", `${m.name} ${dayWord(n)}`, m.date, now, {
          detail: m.detail,
          suggestion: m.suggestion,
          relevance: n <= 10 ? "high" : "medium",
        }),
      );
    }
  }

  // Life seasons (weddings, exams, holidays).
  for (const s of LIFE_SEASONS) {
    const w = seasonFor(now, s);
    if (!w) continue;
    const started = w.start.getTime() <= now.getTime();
    out.push(
      draft(`local:${slug(s.name)}:${iso(w.start)}`, "local_event", started ? `${s.name} is on in ${p.city}` : `${s.name} starts ${dayWord(inDays(w.start, now))}`, started ? now : w.start, now, {
        detail: s.detail,
        suggestion: food ? s.food : s.other,
        relevance: "medium",
        expiresAt: new Date(w.end.getTime() + DAY).toISOString(),
      }),
    );
  }

  // City fairs and big local events.
  for (const e of CITY_EVENTS[p.city.trim().toLowerCase()] ?? []) {
    for (const year of [now.getFullYear(), now.getFullYear() + 1]) {
      const d = at(year, e.month, e.day);
      const n = inDays(d, now);
      if (n < 0 || n > WINDOW_DAYS) continue;
      out.push(
        draft(`local:${slug(e.name)}:${iso(d)}`, "local_event", `${e.name} ${dayWord(n)} (around ${iso(d).slice(5)})`, d, now, {
          detail: `${e.detail} Dates move a little every year: confirm locally.`,
          suggestion: e.suggestion,
          relevance: n <= 10 ? "high" : "medium",
        }),
      );
    }
  }

  return out;
}

/**
 * Example sports + weather signals for mock mode (flagged simulated). In live mode the Watchman
 * replaces them with a real forecast (Open-Meteo) and a real web search for fixtures and news.
 */
export function exampleSportsAndWeather(user: User, now: Date): InsightDraft[] {
  const p = businessProfile(user);
  const food = p.kind === "food";
  const out: InsightDraft[] = [];
  const month = now.getMonth();

  if (SPORTS_MONTHS.has(month)) {
    const sunday = new Date(now.getTime() + ((7 - now.getDay()) % 7 || 7) * DAY);
    const ipl = month >= 2 && month <= 4;
    out.push(
      draft(`sports:${ipl ? "ipl" : "india"}-match:${iso(sunday)}`, "sports", ipl ? "Big IPL match this Sunday evening" : "India cricket match this Sunday", sunday, now, {
        detail: "Families and friends watch together at home: snack and food orders jump on match days.",
        suggestion: food ? "A 'match-day masala combo' post on Saturday night, plus a chaat masala recipe." : "A match-day offer that ends when the match starts.",
        relevance: "medium",
        simulated: true,
      }),
    );
  }

  const weather =
    month === 11 || month === 0
      ? { k: "cold-wave", t: `Cold wave and fog in ${p.city} this week`, d: "Nights near 5°C: people stay in, cook warm food and order online.", s: food ? "Post a hot saag or chai masala Reel in the evening and offer home delivery." : "Push warm, cosy items and home delivery." }
      : month >= 3 && month <= 5
        ? { k: "heatwave", t: `Heatwave in ${p.city}: 42°C+ days`, d: "People avoid going out in the afternoon and shop online in the evening.", s: food ? "Cooling recipes (chaas, jaljeera) with your masala; post after 7 pm." : "Post after 7 pm when people are scrolling indoors." }
        : month >= 6 && month <= 8
          ? { k: "rain", t: `Rain expected in ${p.city} this week`, d: "Rainy evenings mean chai, pakoras and staying home.", s: food ? "A chai masala + pakora Reel on the first rainy evening." : "A rainy-day offer for people stuck at home." }
          : null;
  if (weather) {
    out.push(
      draft(`weather:${weather.k}:${iso(now)}`, "weather", weather.t, now, now, {
        detail: weather.d,
        suggestion: weather.s,
        relevance: "medium",
        simulated: true,
        expiresAt: new Date(now.getTime() + 3 * DAY).toISOString(),
      }),
    );
  }
  return out;
}
