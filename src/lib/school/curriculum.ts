// Marketing School: a free (₹0) starter curriculum for first-time Indian sellers.
//
// The lessons are ORIGINAL writing by MarketSaathi. They teach frameworks that are part of
// core marketing courses at business schools (STP, 4Ps, jobs-to-be-done, AIDA, pricing,
// branding, word of mouth, retention/LTV, unit economics). We do not copy paid cases,
// HBS cases, lecture slides or transcripts: every lesson links to FREE public material
// ("go deeper") so owners can read the original thinking themselves.
//
// Brand examples reuse the source-checked Indian brands from the Brand Playbooks library
// (src/lib/playbook-library.ts, researched Dec 2026). Each example carries a status:
//   verified   = stated in the linked source
//   approx     = widely reported / sources round or disagree slightly
//   unverified = we couldn't confirm it; shown with a warning
//   opinion    = our reading of the story (the lesson we draw), not a reported fact
// Sources were checked on 2026-12-06.

export const CURRICULUM_CHECKED = "2026-12-06";

export type FactStatus = "verified" | "approx" | "unverified" | "opinion";

export type Source = {
  title: string;
  url: string;
  /** Who publishes it, e.g. "MIT OpenCourseWare". */
  publisher: string;
  kind: "free course" | "article" | "reference" | "research" | "news";
};

export type QuizQuestion = {
  q: string;
  options: string[];
  /** Index into options. */
  answer: number;
  why: string;
};

export type Lesson = {
  id: string;
  moduleId: string;
  title: string;
  emoji: string;
  minutes: number;
  /** The B-school framework this lesson teaches, in plain words. */
  framework: string;
  /** Where this idea is taught (public course pages only). */
  taughtIn: string;
  /** One-sentence hook shown on the module list. */
  hook: string;
  /** The idea in plain words: short paragraphs. */
  idea: string[];
  keyPoints: string[];
  example: {
    brand: string;
    /** Matches a brand name in the Brand Playbooks library, when it is one of those. */
    playbookBrand?: string;
    story: string;
    lesson: string;
    status: FactStatus;
    sources: Source[];
  };
  exercise: {
    title: string;
    time: string;
    cost: string;
    steps: string[];
    /** What we tell the agent when the owner taps "Hand to my agent". */
    agentBrief: string;
  };
  quiz: QuizQuestion[];
  goDeeper: Source[];
  /** Words in an owner's chat message that point to this lesson (lower case). */
  keywords: string[];
};

export type SchoolModule = {
  id: string;
  title: string;
  emoji: string;
  blurb: string;
  lessonIds: string[];
};

// ---------- shared free sources ----------

const MIT_15810: Source = {
  title: "15.810 Marketing Management (Fall 2015): lecture notes & readings",
  url: "https://ocw.mit.edu/courses/15-810-marketing-management-analytics-frameworks-and-applications-fall-2015/",
  publisher: "MIT OpenCourseWare (MIT Sloan)",
  kind: "free course",
};
const MIT_15810_NOTES: Source = {
  title: "15.810 lecture notes (starts with Strategic Positioning)",
  url: "https://ocw.mit.edu/courses/15-810-marketing-management-analytics-frameworks-and-applications-fall-2015/resources/lecture-notes",
  publisher: "MIT OpenCourseWare (MIT Sloan)",
  kind: "free course",
};
const MIT_15810_READINGS: Source = {
  title: "15.810 readings list (pricing, voice of the customer and more)",
  url: "https://ocw.mit.edu/courses/15-810-marketing-management-analytics-frameworks-and-applications-fall-2015/resources/readings",
  publisher: "MIT OpenCourseWare (MIT Sloan)",
  kind: "free course",
};
const IIMB_ESSENTIALS: Source = {
  title: "Introduction to Marketing Essentials (free on SWAYAM)",
  url: "https://iimbx.iimb.ac.in/introduction-to-marketing-essentials/",
  publisher: "IIMBx, IIM Bangalore",
  kind: "free course",
};
const IIMB_SWAYAM: Source = {
  title: "IIM Bangalore courses on SWAYAM (Marketing Management, Services Marketing…)",
  url: "https://iimbx.iimb.ac.in/swayam/",
  publisher: "IIMBx, IIM Bangalore",
  kind: "free course",
};
const NPTEL_MM1: Source = {
  title: "Marketing Management I (free to learn)",
  url: "https://onlinecourses.nptel.ac.in/noc22_mg57/preview",
  publisher: "NPTEL / SWAYAM (IIT Kanpur)",
  kind: "free course",
};
const NPTEL_MM2: Source = {
  title: "Marketing Management II (free to learn)",
  url: "https://onlinecourses.nptel.ac.in/noc22_mg05/preview",
  publisher: "NPTEL / SWAYAM (IIT Kanpur)",
  kind: "free course",
};
const WHARTON_INTRO: Source = {
  title: "Introduction to Marketing (Kahn, Fader, Raju): branding, customer centricity, go-to-market",
  url: "https://www.coursera.org/learn/wharton-marketing",
  publisher: "Wharton on Coursera (free to audit; certificate is paid)",
  kind: "free course",
};
const ILLINOIS_DIGITAL: Source = {
  title: "Marketing in a Digital World",
  url: "https://www.coursera.org/learn/marketing-digital",
  publisher: "University of Illinois on Coursera (free to explore; some parts paid)",
  kind: "free course",
};

// ---------- modules ----------

export const MODULES: SchoolModule[] = [
  {
    id: "customer",
    title: "Know your customer",
    emoji: "🎯",
    blurb: "Who exactly buys, why they buy, and the one promise you make them.",
    lessonIds: ["stp", "jobs-to-be-done", "positioning"],
  },
  {
    id: "offer",
    title: "Build an offer that pays",
    emoji: "🧺",
    blurb: "Product, price, place and promotion, and the money maths behind them.",
    lessonIds: ["four-ps", "pricing-psychology", "unit-economics"],
  },
  {
    id: "attention",
    title: "Get found and talked about",
    emoji: "📣",
    blurb: "How people go from scrolling to ordering, and how to make them talk.",
    lessonIds: ["buyer-journey", "content-that-sells", "word-of-mouth"],
  },
  {
    id: "loyalty",
    title: "Keep them coming back",
    emoji: "🔁",
    blurb: "Repeat buyers, a brand people remember, and small tests that teach you.",
    lessonIds: ["retention-ltv", "brand-memory", "test-and-learn"],
  },
];

// ---------- lessons ----------

export const LESSONS: Lesson[] = [
  // ===== Module 1: Know your customer =====
  {
    id: "stp",
    moduleId: "customer",
    title: "Pick your one customer (STP)",
    emoji: "🎯",
    minutes: 7,
    framework: "Segmentation, Targeting, Positioning (STP)",
    taughtIn: "Core marketing courses everywhere: MIT Sloan 15.810, IIM Bangalore's Marketing Management on SWAYAM, NPTEL Marketing Management I.",
    hook: "“Everyone” is not a customer. One clear person is.",
    idea: [
      "Most new sellers say “my product is for everyone”. It feels safe, but it makes your posts, price and packing weak, because you are talking to nobody in particular.",
      "Business schools teach a three-step habit called STP. Segment: split all possible buyers into groups that want different things (working moms who have no time, students who want cheap, gift buyers, people who miss food from home). Target: choose ONE group you can serve better than anyone. Position: decide what you want that group to think about you in one line.",
      "Choosing one group does not stop others from buying. It just means every photo, caption and price is made for one person, so that person feels “this is for me”. Others who like it will still come.",
      "For a small seller, the best target group is usually: people you can reach for free (your city, your community, your WhatsApp), who feel a pain strongly, and who can pay your price.",
    ],
    keyPoints: [
      "Segment = split buyers into groups with different needs.",
      "Target = choose one group you can reach cheaply and serve best.",
      "Position = the one thing you want that group to remember about you.",
      "Talking to one person makes your marketing sharper, not smaller.",
    ],
    example: {
      brand: "JhaJi Store",
      playbookBrand: "JhaJi Store",
      story:
        "Two homemakers from Darbhanga started selling Mithila pickles and chutneys from family recipes online. Instead of “pickles for everyone”, the range spoke to people from Bihar living in other cities who couldn't find these tastes. They grew from a single order to about 80,000 orders in roughly two years.",
      lesson:
        "A clear target (people who left Bihar and miss home food) gave every post a reason to exist. Regional, nostalgic, specific: that is STP in a kitchen.",
      status: "verified",
      sources: [
        { title: "India Retailing: one order to 80,000 orders", url: "https://www.indiaretailing.com/2023/05/25/starting-with-pickles-how-two-women-are-taking-bihari-cuisine-to-the-world/", publisher: "India Retailing", kind: "news" },
        { title: "YourStory: Sisters-in-law from Darbhanga", url: "https://yourstory.com/herstory/2022/01/how-these-sisters-in-law-from-darbhanga-are-spread", publisher: "YourStory", kind: "news" },
      ],
    },
    exercise: {
      title: "Write your one-customer card",
      time: "20 min",
      cost: "₹0",
      steps: [
        "List 3 groups who buy (or could buy) from you. Example: office-goers, new moms, gift buyers.",
        "For each group, write: what they want most, where they hang out online, what they pay today.",
        "Circle ONE group you can reach for free this week (your city, society group, community page).",
        "Write a one-line card: “My customer is ___ who wants ___ and is tired of ___.” Stick it near your phone.",
        "Look at your last 5 posts: would that one person stop scrolling? Rewrite one caption for them.",
      ],
      agentBrief:
        "Plan a small campaign aimed at ONE customer group only (the one the owner can reach for free, e.g. their city or community). Every post and the offer should speak to that one group's main want and pain.",
    },
    quiz: [
      {
        q: "What does the “T” in STP stand for?",
        options: ["Trend", "Targeting", "Testing", "Trust"],
        answer: 1,
        why: "Targeting means choosing the one group you will serve best.",
      },
      {
        q: "Simran sells homemade masala. Which target is the sharpest?",
        options: [
          "Everyone who cooks",
          "Indians",
          "Punjabi families in Pune who miss home-style food",
          "People on Instagram",
        ],
        answer: 2,
        why: "It names who, where and the feeling they have. You can write a caption for exactly them.",
      },
      {
        q: "If you target one group, what happens to other buyers?",
        options: [
          "They can't buy any more",
          "They can still buy; your marketing is just aimed at one person",
          "You must refuse them",
          "You must make a second brand",
        ],
        answer: 1,
        why: "Targeting is about focus in your message, not about turning people away.",
      },
    ],
    goDeeper: [MIT_15810_NOTES, IIMB_SWAYAM, NPTEL_MM1, {
      title: "Segmenting and positioning (overview)",
      url: "https://en.wikipedia.org/wiki/Segmenting_and_positioning",
      publisher: "Wikipedia",
      kind: "reference",
    }],
    keywords: ["my customer", "ideal customer", "customer be", "target", "audience", "who should", "who buys", "everyone", "segment", "niche", "kaun", "grahak"],
  },
  {
    id: "jobs-to-be-done",
    moduleId: "customer",
    title: "What job does your product do?",
    emoji: "🧰",
    minutes: 6,
    framework: "Jobs-to-be-done",
    taughtIn: "Popularised by Harvard Business School professor Clayton Christensen; discussed in HBS Working Knowledge and taught in innovation and marketing courses.",
    hook: "People don't buy a cake. They “hire” it to make a birthday special.",
    idea: [
      "Jobs-to-be-done is a simple question: when someone buys from you, what job are they hiring your product to do in their life?",
      "A Harvard team studied why so many milkshakes were bought early in the morning. The answer was not “people like milkshakes”. Many buyers had a long, boring drive and wanted something that lasts and keeps one hand busy. The job was “make my commute less boring”, not “give me a dessert”.",
      "When you know the job, you know your real competition and what to improve. A homemade ladoo box might be hired to “show my mother-in-law I care” (competes with dry fruits and sweets shops), or to “give my kids a healthy snack” (competes with biscuits). Same ladoo, different job, different marketing.",
      "Jobs have three parts: the practical part (save time, taste good), the emotional part (feel like a good parent), and the social part (look thoughtful in front of others).",
    ],
    keyPoints: [
      "Ask: “What were you trying to get done when you bought this?”",
      "The job tells you your real competition.",
      "Every job has practical, emotional and social sides.",
      "Sell the job (the moment), not just the item.",
    ],
    example: {
      brand: "Bakingo",
      playbookBrand: "Bakingo",
      story:
        "Bakingo launched as an online-first cake brand run from delivery kitchens. Its menu is organised around occasions (birthday, anniversary, photo cakes) with same-day and midnight delivery, so buyers choose by the moment, not the flavour.",
      lesson:
        "The job is “make this celebration happen on time”. Midnight delivery and occasion menus serve that job better than a long flavour list.",
      status: "approx",
      sources: [
        { title: "Jungleworks interview with co-founder Shrey Sehgal", url: "https://jungleworks.com/i-was-told-to-study-hard-because-we-cannot-afford-business/", publisher: "Jungleworks", kind: "news" },
        { title: "Entrackr: Bakingo crosses ₹200 cr in FY24", url: "https://entrackr.com/fintrackr/bakingo-crosses-rs-200-cr-revenue-in-fy24-with-marginal-losses-8600975", publisher: "Entrackr", kind: "news" },
      ],
    },
    exercise: {
      title: "Ask 5 buyers “why did you buy?”",
      time: "30 min over 2–3 days",
      cost: "₹0",
      steps: [
        "Message 5 past buyers on WhatsApp: “Thank you! Quick question: what was the occasion or reason you ordered?”",
        "Write down their exact words. Don't argue or explain.",
        "Group the answers into 2–3 jobs (e.g. gifting, healthy snack, taste of home).",
        "Pick the most common job and rewrite your WhatsApp catalogue intro around it.",
        "Make one post that shows the job happening (the gift being opened, the tiffin being packed).",
      ],
      agentBrief:
        "Build a campaign around the main 'job' customers hire the product for (the occasion or moment, e.g. gifting, tiffin, taste of home). Show the moment, not just the product, and name the occasion in the offer.",
    },
    quiz: [
      {
        q: "In jobs-to-be-done, what are you trying to find out?",
        options: [
          "The customer's age",
          "What the customer is trying to get done when they buy",
          "Your cheapest supplier",
          "Which hashtag is trending",
        ],
        answer: 1,
        why: "The job is the progress the customer wants in their life.",
      },
      {
        q: "A customer buys your handmade earrings as a Raksha Bandhan gift for her sister. The job is mostly…",
        options: ["Decorate my ears", "Show love and look thoughtful", "Use up spare cash", "Copy a celebrity"],
        answer: 1,
        why: "It's an emotional and social job: showing love, and being seen as a thoughtful sister.",
      },
      {
        q: "Why does knowing the job help?",
        options: [
          "It shows your real competition and what to improve",
          "It lets you skip taking photos",
          "It means you can charge any price",
          "It replaces customer service",
        ],
        answer: 0,
        why: "If the job is 'gift', you compete with sweets and flowers, not just other earring sellers.",
      },
    ],
    goDeeper: [
      { title: "Clay Christensen's Milkshake Marketing", url: "https://www.library.hbs.edu/working-knowledge/clay-christensens-milkshake-marketing", publisher: "HBS Working Knowledge (free)", kind: "article" },
      MIT_15810_READINGS,
      ILLINOIS_DIGITAL,
    ],
    keywords: ["why", "job", "occasion", "gift", "reason", "need", "problem", "use"],
  },
  {
    id: "positioning",
    moduleId: "customer",
    title: "Your one-line promise (positioning)",
    emoji: "📍",
    minutes: 6,
    framework: "Positioning statement",
    taughtIn: "The first lecture of MIT Sloan 15.810 is on strategic positioning; positioning is core to IIMB and NPTEL marketing courses.",
    hook: "If buyers can't say what makes you different in one line, they won't remember you.",
    idea: [
      "Positioning is the spot you own in the buyer's mind. Not what you say about yourself: what THEY say when a friend asks “where should I buy this?”",
      "A simple positioning line has four blanks: For [target customer] who [want/pain], [your brand] is the [category] that [main benefit], because [reason to believe].",
      "The “reason to believe” is the part most sellers skip. “Best quality” means nothing. “Stone-ground in small batches every Monday, so it's never older than a week” is a reason people can believe and repeat.",
      "Good positioning also means saying no. If you are “the purest homemade pickle”, you don't run a cheap discount war with factory brands. You show your process instead.",
    ],
    keyPoints: [
      "Positioning = the one thing buyers remember and repeat.",
      "Fill: For ___ who ___, we are the ___ that ___, because ___.",
      "A reason to believe beats words like “best” and “premium”.",
      "Your position decides what you will NOT do.",
    ],
    example: {
      brand: "Minimalist",
      playbookBrand: "Minimalist",
      story:
        "Minimalist launched from Jaipur during the pandemic with plain packs and product names like “Niacinamide 10%”: the ingredient and its strength became the name. Hindustan Unilever later bought a 90.5% stake.",
      lesson:
        "Its position is “honest, ingredient-first skincare”, and the label itself is the reason to believe. Every design choice said the same thing.",
      status: "approx",
      sources: [
        { title: "HUL press release: HUL to acquire Minimalist", url: "https://www.hul.co.in/news/press-releases/2025/hul-to-acquire-premium-beauty-brand-minimalist/", publisher: "Hindustan Unilever", kind: "news" },
        { title: "Inc42: HUL completes 90.5% acquisition", url: "https://inc42.com/buzz/hul-completes-acquisition-of-90-5-stake-in-minimalist", publisher: "Inc42", kind: "news" },
      ],
    },
    exercise: {
      title: "Fill your positioning line and test it",
      time: "25 min",
      cost: "₹0",
      steps: [
        "Fill the line: For ___ who ___, [brand] is the ___ that ___, because ___.",
        "Replace every vague word (best, premium, quality) with a fact (how, where, how often).",
        "Put the short version in your Instagram bio and WhatsApp Business description.",
        "Send it to 3 customers: “Does this sound like us?” Note what they change.",
        "Write down one thing you will stop doing because it doesn't fit this line.",
      ],
      agentBrief:
        "Create posts that make the owner's positioning clear: who it is for, the one main benefit, and a concrete reason to believe (process, ingredient, origin). Avoid vague words like 'best' or 'premium'.",
    },
    quiz: [
      {
        q: "Which is a real “reason to believe”?",
        options: ["Best taste in India", "Premium quality", "Ground fresh every Monday in our home kitchen", "Loved by all"],
        answer: 2,
        why: "It's a specific fact a buyer can picture and repeat.",
      },
      {
        q: "Positioning lives mainly in…",
        options: ["Your logo file", "The buyer's mind", "Your bank account", "Google Maps"],
        answer: 1,
        why: "It's what buyers think and say about you, not what you print.",
      },
      {
        q: "You are positioned as “the purest homemade ghee in Indore”. What fits?",
        options: [
          "Running a 50% off sale every week",
          "Showing your process video and the farm the milk comes from",
          "Selling a cheaper factory-made version too",
          "Copying a big brand's ad",
        ],
        answer: 1,
        why: "Proof of purity strengthens the position; constant deep discounts weaken it.",
      },
    ],
    goDeeper: [MIT_15810_NOTES, IIMB_ESSENTIALS, {
      title: "Positioning (marketing) overview",
      url: "https://en.wikipedia.org/wiki/Positioning_(marketing)",
      publisher: "Wikipedia",
      kind: "reference",
    }],
    keywords: ["different", "unique", "usp", "position", "stand out", "competition", "competitor", "promise", "tagline"],
  },

  // ===== Module 2: Build an offer that pays =====
  {
    id: "four-ps",
    moduleId: "offer",
    title: "The 4Ps for a home business",
    emoji: "🧺",
    minutes: 7,
    framework: "Marketing mix: 4Ps (and the 7Ps for services)",
    taughtIn: "Taught in nearly every first marketing course, including IIM Bangalore's Marketing Management (SWAYAM) and NPTEL Marketing Management I.",
    hook: "Product, Price, Place, Promotion: four knobs you can turn this week.",
    idea: [
      "The marketing mix is a checklist of four things you control. Product: what you sell, its size, packing and quality. Price: what you charge and how (single, combo, subscription). Place: where and how people buy (WhatsApp, Instagram DM, a stall, a local shop, Amazon). Promotion: how people hear about you (posts, Reels, word of mouth, a society group).",
      "For services and food businesses, schools add three more Ps: People (who serves the customer), Process (how ordering and delivery feel), and Physical evidence (packaging, reviews, photos: proof you are real).",
      "The 4Ps must agree with each other. A ₹900 premium gift hamper in a plastic bag, sold only via a messy DM chat, confuses people. A small, nice box, a clear price and an easy WhatsApp catalogue all say the same thing.",
      "When sales are slow, don't change everything. Check the Ps one by one and change the weakest one.",
    ],
    keyPoints: [
      "Product, Price, Place, Promotion are knobs you control.",
      "Add People, Process, Physical evidence for food and services.",
      "All Ps should tell the same story.",
      "Fix the weakest P first, one at a time.",
    ],
    example: {
      brand: "Biba",
      playbookBrand: "Biba",
      story:
        "Meena Bindra borrowed ₹8,000 and used about half on fabric, printing and tailoring for her first batch. Friends and neighbours bought it at a home exhibition and the loan was cleared in about three months. Biba later supplied department stores before opening its own outlets.",
      lesson:
        "Product (a small, designed batch), Price (right for friends and neighbours), Place (a home exhibition, then stores) and Promotion (word of mouth) all fitted the stage she was at.",
      status: "verified",
      sources: [
        { title: "Scroll: Meena Bindra on the ₹8,000 loan", url: "https://scroll.in/article/1076254/in-her-memoir-meena-bindra-recalls-how-a-rs-8000-loan-helped-her-start-the-clothing-brand-biba", publisher: "Scroll", kind: "news" },
        { title: "Biba Apparels (Wikipedia)", url: "https://en.wikipedia.org/wiki/Biba_Apparels", publisher: "Wikipedia", kind: "reference" },
      ],
    },
    exercise: {
      title: "Score your 4Ps out of 5",
      time: "20 min",
      cost: "₹0",
      steps: [
        "Write the 4Ps on paper. Give each a score from 1 to 5, honestly.",
        "Under each, write one line: what a customer complains about or asks most.",
        "Pick the lowest score. Write one change you can make in 7 days (e.g. Place: add a WhatsApp catalogue; Product: a smaller trial pack).",
        "Make that one change and tell your customers about it in a post or status.",
        "Next week, score again.",
      ],
      agentBrief:
        "Plan a campaign that fixes the owner's weakest 'P' (product pack, price/combo, place to buy, or promotion) and tells customers about the change, for example a new trial pack or an easier way to order on WhatsApp.",
    },
    quiz: [
      {
        q: "Which one is “Place”?",
        options: ["Your price of ₹299", "Selling through a WhatsApp catalogue and a Sunday stall", "Your logo colour", "A Diwali Reel"],
        answer: 1,
        why: "Place is where and how people buy.",
      },
      {
        q: "Your sweets taste great but sell slowly. Many people say “how do I order?”. Which P is weakest?",
        options: ["Product", "Price", "Place / Process", "People"],
        answer: 2,
        why: "If ordering is confusing, the buying path (Place/Process) is the problem, not the product.",
      },
      {
        q: "What does “Physical evidence” mean for a home baker?",
        options: ["A shop licence only", "Packaging, real photos and reviews that prove you're real and good", "A big warehouse", "Paying for ads"],
        answer: 1,
        why: "It's the visible proof that builds trust before someone tastes.",
      },
    ],
    goDeeper: [IIMB_SWAYAM, NPTEL_MM1, WHARTON_INTRO, {
      title: "Marketing mix overview",
      url: "https://en.wikipedia.org/wiki/Marketing_mix",
      publisher: "Wikipedia",
      kind: "reference",
    }],
    keywords: ["product", "packaging", "pack", "place", "where to sell", "amazon", "meesho", "stall", "exhibition", "4p", "mix"],
  },
  {
    id: "pricing-psychology",
    moduleId: "offer",
    title: "Price psychology: ₹299, anchors and combos",
    emoji: "🏷️",
    minutes: 8,
    framework: "Value-based and psychological pricing",
    taughtIn: "Pricing modules in Wharton's Introduction to Marketing (Coursera) and MIT Sloan 15.810 readings.",
    hook: "Buyers don't judge price alone. They judge it against something.",
    idea: [
      "Start with value, not cost. Cost tells you the lowest price you can charge. Value (what it's worth to the buyer) tells you the highest. Your price lives between the two.",
      "Buyers always compare. An anchor is the first price they see. If your hamper menu starts with a ₹1,500 box, the ₹800 box looks reasonable. If it starts at ₹300, ₹800 looks costly.",
      "Charm prices like ₹299 or ₹499 are very common because people read the left digit first (“two hundred something”). They work best for everyday, value products. For premium gifts, a round ₹500 can feel more honest and classy. Test, don't assume.",
      "Combos and sizes give choice without discounting: a trial pack (low risk), a regular pack, and a family/gift pack. Many people pick the middle one. Explaining why you cost more (ingredients, handwork, time) also makes price objections smaller.",
      "Be careful with discounts. Frequent sales teach buyers to wait. A gift-with-order or a combo protects your price better than “40% off”.",
    ],
    keyPoints: [
      "Cost = floor. Value to the buyer = ceiling.",
      "The first price they see becomes the anchor.",
      "₹299-style prices suit everyday items; round prices can suit premium.",
      "3 sizes or combos beat constant discounts.",
      "Explain why you cost more.",
    ],
    example: {
      brand: "The Baker's Dozen",
      playbookBrand: "The Baker's Dozen",
      story:
        "Chef Aditi Handa and Sneh Jain started a bakery focused on sourdough and breads without preservatives, and spent effort explaining fermentation and ingredients to buyers who had never heard of sourdough. The business reached about ₹6.5 crore in sales.",
      lesson:
        "Their bread cost more than regular sliced bread, so teaching the value (how it's made, what's not in it) was part of the price strategy. Explaining the premium reduces “too expensive” replies.",
      status: "approx",
      sources: [
        { title: "YourStory: Aditi Handa on a ₹6.5 cr bread business", url: "https://yourstory.com/weekender/chef-aditi-handa-the-bakers-dozen", publisher: "YourStory", kind: "news" },
      ],
    },
    exercise: {
      title: "Build a 3-option price ladder",
      time: "30 min",
      cost: "₹0",
      steps: [
        "Write your cost per unit (ingredients + packing + delivery share). That's your floor.",
        "Find 3 prices buyers compare you with (a shop brand, another home seller, a sweets shop).",
        "Make 3 options: Trial (small, low risk), Regular (your hero), Gift/Family (bigger, nicer pack).",
        "Put the biggest option FIRST in your catalogue so it becomes the anchor.",
        "Write one line under the price: why it's worth it (e.g. “hand-roasted in small batches”).",
      ],
      agentBrief:
        "Plan a campaign that introduces a simple 3-option price ladder (trial pack, regular, gift/family pack) with the biggest option shown first, and explains in posts why the product is worth its price. Avoid deep discounts; prefer combos or a gift with order.",
    },
    quiz: [
      {
        q: "What sets the lowest price you should charge?",
        options: ["What competitors charge", "Your full cost per unit", "What your friends say", "The value to the buyer"],
        answer: 1,
        why: "Below cost, every sale loses money.",
      },
      {
        q: "Your catalogue shows ₹1,200, ₹750 and ₹450 hampers, in that order. The ₹1,200 one mainly…",
        options: ["Is a mistake", "Acts as an anchor so ₹750 feels fair", "Should be removed", "Lowers trust"],
        answer: 1,
        why: "The first price shown sets the comparison point.",
      },
      {
        q: "Which protects your price better than a 40% off sale?",
        options: ["A bigger discount next week", "A combo or a small gift with orders", "Lowering quality", "Hiding the price"],
        answer: 1,
        why: "Combos and gifts add value without teaching buyers to wait for discounts.",
      },
    ],
    goDeeper: [
      { title: "Psychological aspects of pricing (lecture)", url: "https://www.coursera.org/lecture/wharton-marketing/psychological-aspects-of-pricing-KxGvO", publisher: "Wharton on Coursera", kind: "free course" },
      MIT_15810_READINGS,
      { title: "Psychological pricing overview", url: "https://en.wikipedia.org/wiki/Psychological_pricing", publisher: "Wikipedia", kind: "reference" },
    ],
    keywords: ["price", "pricing", "discount", "off", "% off", "offer", "sale", "expensive", "costly", "mehenga", "cheap", "combo", "charge", "₹", "rs"],
  },
  {
    id: "unit-economics",
    moduleId: "offer",
    title: "Do the money maths (unit economics)",
    emoji: "🧮",
    minutes: 8,
    framework: "Contribution margin, customer acquisition cost (CAC), break-even",
    taughtIn: "Unit economics and customer profitability appear in MIT Sloan 15.810, Wharton's customer-centricity module and most D2C/entrepreneurship courses.",
    hook: "Selling more is only good if each order makes money.",
    idea: [
      "Unit economics means: on ONE order, how much do you actually keep? Price minus everything that order costs: ingredients/fabric, packing, delivery, payment fees, platform commission. What's left is your contribution margin.",
      "Then ask: how much did it cost to get that customer? If you spent ₹1,000 on ads and got 5 new buyers, your customer acquisition cost (CAC) is ₹200. If your margin per order is ₹80, the first order loses ₹120. You only win if they come back (that's next module).",
      "Break-even tells you how many orders cover your fixed monthly costs (gas, rent share, phone, your helper's salary). Fixed costs ÷ margin per order = orders needed per month.",
      "Big D2C brands sometimes grow for years while losing money, paid for by investors. A home business can't. Know your numbers before spending on ads.",
    ],
    keyPoints: [
      "Margin per order = price − all costs of that order.",
      "CAC = marketing spend ÷ new customers.",
      "Break-even orders = fixed monthly costs ÷ margin per order.",
      "If CAC > margin, you need repeat orders to profit.",
    ],
    example: {
      brand: "SUGAR Cosmetics",
      playbookBrand: "SUGAR Cosmetics",
      story:
        "SUGAR grew revenue about 20% to ₹505 crore, but losses stayed large (₹67.6 crore in FY24). Fast growth bought with heavy marketing is expensive.",
      lesson:
        "Even a famous, fast-growing brand can lose money on its growth. For a small seller with no investors, margin per order and CAC are survival numbers, not finance jargon.",
      status: "verified",
      sources: [
        { title: "Inc42: SUGAR sales cross ₹500 cr", url: "https://inc42.com/buzz/sugar-cosmetics-sales-jump-20-to-cross-inr-500-cr-mark", publisher: "Inc42", kind: "news" },
        { title: "YourStory: SUGAR FY24 revenue up, losses down", url: "https://yourstory.com/2024/11/sugar-cosmetics-revenue-up-losses-down-fy24", publisher: "YourStory", kind: "news" },
      ],
    },
    exercise: {
      title: "Fill your one-order money sheet",
      time: "30 min",
      cost: "₹0",
      steps: [
        "Pick your best-selling item. Write its price.",
        "List every cost of one order: raw material, packing, label, delivery, payment/platform fee. Add them.",
        "Margin = price − costs. Write it big.",
        "Add your fixed monthly costs and divide by the margin: that's your break-even orders per month.",
        "If you ran ads last month: spend ÷ new customers = CAC. Is it lower than your margin?",
      ],
      agentBrief:
        "Plan a low-cost campaign that protects margin: push the highest-margin product or a combo that raises order value, and prefer free channels (WhatsApp, referrals, organic posts) over paid ads.",
    },
    quiz: [
      {
        q: "Price ₹400, costs per order ₹250. What's the margin per order?",
        options: ["₹650", "₹150", "₹250", "₹400"],
        answer: 1,
        why: "₹400 − ₹250 = ₹150.",
      },
      {
        q: "You spent ₹2,000 on ads and got 10 new customers. CAC is…",
        options: ["₹20", "₹200", "₹2,000", "₹10"],
        answer: 1,
        why: "₹2,000 ÷ 10 = ₹200 per new customer.",
      },
      {
        q: "Fixed costs are ₹6,000 a month and margin is ₹150 per order. Break-even is…",
        options: ["20 orders", "40 orders", "60 orders", "150 orders"],
        answer: 1,
        why: "₹6,000 ÷ ₹150 = 40 orders a month.",
      },
    ],
    goDeeper: [
      WHARTON_INTRO,
      { title: "Contribution margin (definition and examples)", url: "https://en.wikipedia.org/wiki/Contribution_margin", publisher: "Wikipedia", kind: "reference" },
      { title: "Break-even (economics)", url: "https://en.wikipedia.org/wiki/Break-even_(economics)", publisher: "Wikipedia", kind: "reference" },
      MIT_15810,
    ],
    keywords: ["profit", "margin", "loss", "cost", "ads budget", "ad spend", "cac", "break even", "breakeven", "munafa", "kharcha", "money"],
  },

  // ===== Module 3: Get found and talked about =====
  {
    id: "buyer-journey",
    moduleId: "attention",
    title: "From scroll to order (AIDA)",
    emoji: "🛤️",
    minutes: 6,
    framework: "Customer journey and AIDA (Attention, Interest, Desire, Action)",
    taughtIn: "Communication-campaign design in Wharton's Introduction to Marketing; digital funnels in Illinois' Marketing in a Digital World (Coursera).",
    hook: "Most lost sales are lost in the middle, not at the start.",
    idea: [
      "Buyers move through steps. AIDA is the oldest map: Attention (they notice you), Interest (they want to know more), Desire (they want it), Action (they order). Today we add one more: Repeat/Share.",
      "Each post or message should do one job on this map. A Reel with a striking first second earns Attention. A carousel about ingredients builds Interest. Real customer photos and reviews build Desire. A clear price and “tap to WhatsApp” drives Action.",
      "Small sellers often post only “Attention” content (pretty photos) and then wonder why nobody orders. Or they only post “Buy now!” to people who don't know them yet.",
      "Find your leak: lots of views but few DMs = Interest/Desire problem. Lots of DMs but few orders = Action problem (price unclear, slow replies, hard payment).",
    ],
    keyPoints: [
      "Attention → Interest → Desire → Action (→ Repeat/Share).",
      "Give every post one job on the map.",
      "Views without DMs: build interest and desire.",
      "DMs without orders: make action easy (price, UPI, fast reply).",
    ],
    example: {
      brand: "Snitch",
      playbookBrand: "Snitch",
      story:
        "When the lockdown shut the shops Snitch supplied, it launched its own website with just 30–35 products and pushed them through Instagram. Revenue later grew to about ₹243 crore in FY24.",
      lesson:
        "Instagram gave attention and interest; a small, clear range on its own site made action simple. Fewer choices made the path from scroll to order shorter.",
      status: "verified",
      sources: [
        { title: "YourStory (2021): B2B to D2C in the pandemic", url: "https://yourstory.com/2021/05/b2b-mens-apparel-brand-snitch-d2c-route-covid-pandemic/amp", publisher: "YourStory", kind: "news" },
        { title: "Inc42: Snitch FY24 revenue ₹243 cr", url: "https://inc42.com/buzz/snitchs-fy24-revenue-zooms-2-3x-to-inr-243-cr", publisher: "Inc42", kind: "news" },
      ],
    },
    exercise: {
      title: "Find your leak and plug it",
      time: "25 min",
      cost: "₹0",
      steps: [
        "From last month, note: post views, profile visits, DMs/WhatsApp chats, orders.",
        "Find the biggest drop between two steps. That's your leak.",
        "If the leak is views → DMs: post 2 'interest' posts (how it's made, who it's for).",
        "If the leak is DMs → orders: pin your price list, add UPI QR, and reply within 1 hour.",
        "Write a 'next step' line at the end of every caption: “Tap the WhatsApp button to order.”",
      ],
      agentBrief:
        "Plan a campaign with a clear funnel: one attention post, one interest post (how it's made / who it's for), one desire post (real customer proof) and one action post with price and a 'WhatsApp to order' step.",
    },
    quiz: [
      {
        q: "What does the “D” in AIDA stand for?",
        options: ["Discount", "Desire", "Delivery", "Data"],
        answer: 1,
        why: "Desire: the buyer moves from 'interesting' to 'I want this'.",
      },
      {
        q: "Your Reels get 5,000 views but you get 40 DMs and only 2 orders. Where is the leak?",
        options: ["Attention", "Interest", "Action (DM to order)", "No leak"],
        answer: 2,
        why: "People are interested enough to message; something stops them from ordering (price, reply speed, payment).",
      },
      {
        q: "Which post mainly builds Desire?",
        options: ["A random trending meme", "Real customers using and praising your product", "Your logo", "A post saying 'closed today'"],
        answer: 1,
        why: "Social proof from real buyers makes people want it.",
      },
    ],
    goDeeper: [
      { title: "Designing a communications campaign (lecture)", url: "https://www.coursera.org/lecture/wharton-marketing/designing-a-communications-campaign-95haJ", publisher: "Wharton on Coursera", kind: "free course" },
      ILLINOIS_DIGITAL,
      { title: "AIDA (marketing) overview", url: "https://en.wikipedia.org/wiki/AIDA_(marketing)", publisher: "Wikipedia", kind: "reference" },
    ],
    keywords: ["views", "reach", "dm", "orders", "funnel", "no sales", "not selling", "conversion", "followers", "likes"],
  },
  {
    id: "content-that-sells",
    moduleId: "attention",
    title: "Content that sells: teach, show, tell",
    emoji: "🎬",
    minutes: 7,
    framework: "Content marketing and brand storytelling",
    taughtIn: "Storytelling research by Stanford GSB professor Jennifer Aaker (signature stories); social and content marketing in Illinois' Marketing in a Digital World.",
    hook: "People skip ads. They watch stories and useful tips.",
    idea: [
      "Good content for a small brand rotates three types. Teach: useful tips (how to store masala so it stays fresh, how to drape a saree for office). Show: the making, the packing, the real product in real light. Tell: stories of you, your makers and your customers.",
      "Stanford's Jennifer Aaker calls the strongest brand stories “signature stories”: true, interesting stories that show what the brand stands for. Your “why I started” story (mother's recipe, a problem you faced) is one. Tell it often, in different ways.",
      "Use your own real photos and videos, and real customers (with permission). They cost nothing and build trust faster than polished stock images.",
      "Consistency beats perfection: 3 decent posts a week for 3 months will do more than one perfect post a month.",
    ],
    keyPoints: [
      "Rotate Teach, Show, Tell.",
      "Find and repeat your signature story.",
      "Real photos and real customers beat stock images.",
      "Regular beats perfect.",
    ],
    example: {
      brand: "Suta",
      playbookBrand: "Suta",
      story:
        "Two sisters left their jobs and started Suta with ₹6 lakh of their own money, working directly with weavers. Their Instagram mixed saree stories, draping tips and stories of the women wearing them, and became the main shop window. Three years in, revenue was about ₹5.5 crore with around 50 weavers.",
      lesson:
        "Teach (draping), Show (the sarees on real women) and Tell (weavers, wearers) together made Instagram feel like a community, not a catalogue.",
      status: "verified",
      sources: [
        { title: "YourStory (2019): Two women, 50 weavers, ₹5.5 cr", url: "https://yourstory.com/herstory/2019/02/incredible-story-behind-suta-handwoven-sarees-69nhln5fzn", publisher: "YourStory", kind: "news" },
        { title: "Business Today (2025): Bootstrapped to ₹75 cr", url: "https://www.businesstoday.in/latest/corporate/story/bootstrapped-to-rs-75-cr-how-sutas-sister-duo-is-weaving-an-ipo-dream-477960-2025-05-27", publisher: "Business Today", kind: "news" },
      ],
    },
    exercise: {
      title: "Plan one week of Teach–Show–Tell",
      time: "40 min",
      cost: "₹0",
      steps: [
        "Write your 'why I started' story in 5 lines. That's your signature story.",
        "Plan 3 posts: 1 Teach (a tip), 1 Show (making or packing video), 1 Tell (your story or a customer's).",
        "Shoot all 3 in one go with your phone near a window (daylight).",
        "Ask one happy customer for a photo with your product and permission to post it.",
        "Post on Monday, Wednesday and Friday. Note which got the most saves and DMs.",
      ],
      agentBrief:
        "Plan a week of content that rotates Teach (a useful tip), Show (making/packing with the owner's real photos) and Tell (the owner's 'why I started' story or a real customer story), ending with a clear way to order.",
    },
    quiz: [
      {
        q: "Which is a “Teach” post for a pickle seller?",
        options: ["A photo of the logo", "How to keep pickle fresh for a year", "‘Order now!!!’", "A stock photo of mangoes"],
        answer: 1,
        why: "It gives useful knowledge that people save and share.",
      },
      {
        q: "What is a signature story?",
        options: [
          "A made-up story that sounds nice",
          "A true, interesting story that shows what your brand stands for",
          "Your signature on the bill",
          "A paid influencer post",
        ],
        answer: 1,
        why: "It must be true; that's what makes it powerful.",
      },
      {
        q: "Which plan is better for a new seller?",
        options: ["One perfect post a month", "3 decent, real posts a week, every week", "20 posts in one day, then nothing", "Only reposting memes"],
        answer: 1,
        why: "Regular, real content builds memory and trust.",
      },
    ],
    goDeeper: [
      { title: "Strong signature stories can shape a company's brand", url: "https://www.gsb.stanford.edu/insights/strong-signature-stories-can-shape-more-companys-brand", publisher: "Stanford GSB Insights (free)", kind: "article" },
      { title: "Jennifer Aaker: the seven deadly sins of storytelling", url: "https://www.gsb.stanford.edu/insights/jennifer-aaker-seven-deadly-sins-storytelling", publisher: "Stanford GSB Insights (free)", kind: "article" },
      ILLINOIS_DIGITAL,
    ],
    keywords: ["content", "reel", "reels", "post", "instagram", "video", "story", "caption", "photo", "youtube", "what to post"],
  },
  {
    id: "word-of-mouth",
    moduleId: "attention",
    title: "Make people talk (word of mouth)",
    emoji: "🗣️",
    minutes: 7,
    framework: "Word of mouth, referrals and the STEPPS ideas",
    taughtIn: "Research by Wharton's Jonah Berger (Contagious) and Kellogg's Derek Rucker; customer referral research at Wharton.",
    hook: "In India, the WhatsApp forward is the biggest ad channel.",
    idea: [
      "Word of mouth is free and trusted: people believe friends more than ads. But it doesn't happen by luck. You can design reasons for people to talk.",
      "Wharton professor Jonah Berger groups the reasons people share into six ideas (STEPPS): Social currency (sharing makes me look good), Triggers (something everyday reminds me of you), Emotion (it moved me), Public (others can see me using it), Practical value (it's useful to share), and Stories (it's wrapped in a story).",
      "For a home business this looks like: a box so pretty people post it (Public, Social currency); a tip card inside (Practical value); tying your product to a daily moment like evening chai (Trigger); and your origin story (Stories).",
      "Make referring easy: a ready-to-forward WhatsApp message and a small thank-you for both sides (e.g. a free sample for the friend and the person who referred). Research from Wharton suggests referred customers tend to refer more people themselves, so referrals can snowball.",
    ],
    keyPoints: [
      "People share to look good, help others, or because they felt something.",
      "Design shareable moments: the unboxing, the tip card, the story.",
      "Give a ready-to-forward message.",
      "Reward both the referrer and the friend, modestly.",
    ],
    example: {
      brand: "Lijjat Papad",
      playbookBrand: "Lijjat Papad",
      story:
        "Seven women started Lijjat on a Mumbai rooftop in 1959 with ₹80. Reports in Gujarati newspapers and neighbours telling neighbours brought in more women to roll and more homes to buy. It grew into a cooperative with turnover above ₹1,600 crore.",
      lesson:
        "Consistent quality gave people something safe to recommend, and a story (women building their own business) gave them a reason to talk. The spreading itself is widely reported but not measured, so treat that part as approximate.",
      status: "approx",
      sources: [
        { title: "Lijjat Papad (Wikipedia)", url: "https://en.wikipedia.org/wiki/Shri_Mahila_Griha_Udyog_Lijjat_Papad", publisher: "Wikipedia", kind: "reference" },
        { title: "WIPO: Pappadums and the path to empowerment", url: "https://www.wipo.int/web/ip-advantage/w/stories/pappadums-and-the-path-to-empowerment", publisher: "WIPO", kind: "article" },
      ],
    },
    exercise: {
      title: "Launch a 'share with a friend' kit",
      time: "30 min",
      cost: "₹0–₹500",
      steps: [
        "Write a 2-line forwardable message: what you sell + why it's special + your WhatsApp link.",
        "Pick a small, affordable thank-you (sample pack, ₹50 off next order) for BOTH the referrer and the friend.",
        "Add a small card to every order: “Loved it? Forward our message to one friend.”",
        "Send the message to your 10 happiest customers personally, with a thank-you.",
        "Count referrals in a notebook for 2 weeks.",
      ],
      agentBrief:
        "Plan a referral campaign: a ready-to-forward WhatsApp message, a small thank-you for both the referrer and the friend (sample or small off on next order), and posts that make the unboxing shareable.",
    },
    quiz: [
      {
        q: "In STEPPS, “Practical value” means…",
        options: ["It's cheap", "It's useful, so sharing helps others", "It's a practical joke", "It's made by hand"],
        answer: 1,
        why: "People share useful things because it helps their friends (and makes them look helpful).",
      },
      {
        q: "Which makes referring easiest?",
        options: [
          "Saying “please tell your friends” once",
          "A ready-to-forward WhatsApp message and a thank-you for both sides",
          "Asking for 10 referrals before giving anything",
          "Paying strangers to post",
        ],
        answer: 1,
        why: "Remove effort and reward both people.",
      },
      {
        q: "A beautiful box that people photograph mostly uses…",
        options: ["Triggers", "Public and social currency", "Price psychology", "Retention"],
        answer: 1,
        why: "It's visible (public) and posting it makes the buyer look good (social currency).",
      },
    ],
    goDeeper: [
      { title: "Contagious: Jonah Berger on why things catch on", url: "https://knowledge.wharton.upenn.edu/article/contagious-jonah-berger-on-why-things-catch-on/", publisher: "Knowledge at Wharton (free)", kind: "article" },
      { title: "The science behind word-of-mouth recommendations", url: "https://insight.kellogg.northwestern.edu/article/why-we-share-opinions-and-word-of-mouth-marketing", publisher: "Kellogg Insight (free)", kind: "article" },
      { title: "The trick to boosting customer referrals (podcast)", url: "https://knowledge.wharton.upenn.edu/podcast/knowledge-at-wharton-podcast/the-trick-to-boosting-customer-referrals/", publisher: "Knowledge at Wharton (free)", kind: "research" },
    ],
    keywords: ["word of mouth", "referral", "refer", "share", "forward", "whatsapp group", "viral", "recommend", "friends", "influencer", "creator"],
  },

  // ===== Module 4: Keep them coming back =====
  {
    id: "retention-ltv",
    moduleId: "loyalty",
    title: "Repeat customers are your profit (LTV)",
    emoji: "🔁",
    minutes: 7,
    framework: "Customer retention and customer lifetime value (LTV/CLV)",
    taughtIn: "Customer centricity module (Peter Fader) in Wharton's Introduction to Marketing; customer churn work at HBS; Bain's loyalty research.",
    hook: "The second order is cheaper to win than the first, and usually more profitable.",
    idea: [
      "Getting a new customer costs money and effort (ads, samples, time in DMs). Getting an old customer to order again is often much cheaper: they already trust you.",
      "Customer lifetime value (LTV) is roughly: margin per order × how many times they buy. A buyer who orders a ₹150-margin masala box 6 times a year is worth ₹900 a year to you, not ₹150. That's why it can be fine to spend more on winning the right customer.",
      "A well-known Bain & Company study by Fred Reichheld found that in financial services, a 5% increase in customer retention lifted profits by more than 25%. Your numbers will differ, but the direction holds for many businesses: loyal customers buy more, cost less to serve and refer others.",
      "Not every customer is worth chasing. Focus on the ones who reorder and recommend. Simple tools: a reorder reminder at the right time, a 'regulars' broadcast list, a thank-you note, and asking what they'd like next.",
    ],
    keyPoints: [
      "LTV ≈ margin per order × number of orders.",
      "Old customers are cheaper to sell to than new ones.",
      "Remind people at the right time (when the jar is nearly empty).",
      "Spend your care on the customers who reorder and recommend.",
    ],
    example: {
      brand: "Bakingo (birthdays repeat)",
      playbookBrand: "Bakingo",
      story:
        "Bakingo built its menu around occasions like birthdays and anniversaries, with same-day and midnight delivery.",
      lesson:
        "Our reading: occasions come back every year, so a seller who remembers your family's birthdays has a built-in reason to win the next order. A simple birthday list on WhatsApp is a home-business version of that retention idea.",
      status: "opinion",
      sources: [
        { title: "Jungleworks interview with co-founder Shrey Sehgal", url: "https://jungleworks.com/i-was-told-to-study-hard-because-we-cannot-afford-business/", publisher: "Jungleworks", kind: "news" },
      ],
    },
    exercise: {
      title: "Set up a reorder reminder",
      time: "30 min",
      cost: "₹0",
      steps: [
        "From your WhatsApp chats, list everyone who ordered in the last 3 months.",
        "Mark who ordered 2+ times. These are your regulars: make a broadcast list for them.",
        "Work out when your product runs out (e.g. a 200 g masala lasts about 4–6 weeks).",
        "Send a friendly reminder just before that: “Your masala must be almost over. Want the same again?”",
        "For each regular, write one thing you know (birthday, favourite item) and use it.",
      ],
      agentBrief:
        "Plan a retention campaign for existing customers: a reorder reminder timed to when the product runs out, a small thank-you for regulars, and a birthday/occasion reminder. No new-customer ads.",
    },
    quiz: [
      {
        q: "Margin per order ₹100; a customer orders 8 times a year. Yearly value?",
        options: ["₹100", "₹108", "₹800", "₹8"],
        answer: 2,
        why: "₹100 × 8 orders = ₹800.",
      },
      {
        q: "When is the best time to send a reorder reminder?",
        options: ["The day after delivery", "Just before the product usually runs out", "Only during Diwali", "Never; it's annoying"],
        answer: 1,
        why: "Timing it to when they need more feels helpful, not pushy.",
      },
      {
        q: "The Bain finding about 5% more retention was measured in…",
        options: ["Indian sweet shops", "Financial services", "Cosmetics", "Every business on earth"],
        answer: 1,
        why: "It was financial services. The idea travels, but the exact number won't be the same for you.",
      },
    ],
    goDeeper: [
      { title: "Prescription for cutting costs (Reichheld, Bain brief)", url: "https://www.bain.com/insights/prescription-for-cutting-costs-bain-brief/", publisher: "Bain & Company (free)", kind: "research" },
      { title: "Living in a customer-centric world (lecture)", url: "https://www.coursera.org/lecture/wharton-marketing/living-in-a-customer-centric-world-TcAFI", publisher: "Wharton on Coursera", kind: "free course" },
      { title: "The right way to manage churn for maximum profit", url: "https://www.library.hbs.edu/working-knowledge/the-right-way-to-manage-churn-for-maximum-profit", publisher: "HBS Working Knowledge (free)", kind: "article" },
      { title: "Customer lifetime value overview", url: "https://en.wikipedia.org/wiki/Customer_lifetime_value", publisher: "Wikipedia", kind: "reference" },
    ],
    keywords: ["repeat", "retention", "loyal", "loyalty", "reorder", "come back", "regular", "old customers", "ltv", "subscription", "dobara"],
  },
  {
    id: "brand-memory",
    moduleId: "loyalty",
    title: "A brand is being remembered",
    emoji: "🧠",
    minutes: 6,
    framework: "Brand building: distinctive assets, consistency and trust",
    taughtIn: "Branding module (Barbara Kahn) in Wharton's Introduction to Marketing; IIM Bangalore brand courses on SWAYAM; Ehrenberg-Bass Institute research on distinctive brand assets.",
    hook: "Your logo isn't your brand. What people remember and feel is.",
    idea: [
      "A brand is the set of memories and feelings people have about you. The goal is simple: when someone needs what you sell, your name pops into their head first, and they trust it.",
      "Researchers at the Ehrenberg-Bass Institute call the things that trigger that memory “distinctive assets”: a colour, a character, a face, a sound, a pack shape. They only work if you use them the same way for a long time. Changing your look every few months resets memory.",
      "Trust is the other half. Buyers pay more for knowing what they'll get. That means the same taste, size and packing every time, and honest answers when something goes wrong.",
      "For a small seller: pick 2–3 assets (one colour, one font, your own face or hand in videos), use them everywhere, and protect your consistency like your shop's most valuable thing.",
    ],
    keyPoints: [
      "Brand = what people remember and feel about you.",
      "Pick 2–3 distinctive assets and never change them casually.",
      "Consistent quality is brand building.",
      "Trust takes years to build and weeks to lose.",
    ],
    example: {
      brand: "MDH",
      playbookBrand: "MDH",
      story:
        "MDH's founder Dharampal Gulati appeared in the brand's TV ads and on packs for decades, and became known as India's 'Spice King'. In 2024, Hong Kong suspended sales of three MDH blends over alleged ethylene oxide; MDH said its spices are safe.",
      lesson:
        "A face used consistently for years became a powerful brand asset. And the 2024 scare shows that trust built over decades can be questioned in weeks, so proof of quality is part of your brand too.",
      status: "approx",
      sources: [
        { title: "MDH and Everest global safety concerns (Wikipedia)", url: "https://en.wikipedia.org/wiki/MDH_and_Everest_global_safety_concerns", publisher: "Wikipedia", kind: "reference" },
        { title: "Gulf News: MDH says its spices are safe", url: "https://gulfnews.com/world/asia/india/indias-mdh-says-its-spices-safe-after-quality-allegations-1.102374964", publisher: "Gulf News", kind: "news" },
      ],
    },
    exercise: {
      title: "Lock your 3 brand assets",
      time: "20 min",
      cost: "₹0",
      steps: [
        "Open your Brand Kit. Choose ONE main colour and ONE font to use everywhere.",
        "Choose one 'signature' you'll repeat: your face, your hands, a phrase, a sticker, a ribbon.",
        "Check your Instagram grid, WhatsApp catalogue and packing: fix anything that doesn't match.",
        "Write a 3-line quality promise (what never changes) and share it with customers.",
        "Draft a calm reply you'd send if a customer complains about quality, so you're ready.",
      ],
      agentBrief:
        "Plan posts that use the owner's brand kit consistently (same colour, font and signature element such as the owner's face or hands) and share a simple quality promise with proof (process, ingredients, licence).",
    },
    quiz: [
      {
        q: "What is a “distinctive asset”?",
        options: [
          "Your bank balance",
          "Something people link to your brand, like a colour, face or pack shape",
          "A paid ad",
          "A discount code",
        ],
        answer: 1,
        why: "It's a memory trigger that points to you.",
      },
      {
        q: "Changing your logo and colours every two months…",
        options: ["Keeps people excited", "Makes it harder for people to remember you", "Is required by Instagram", "Has no effect"],
        answer: 1,
        why: "Assets only work with consistency over time.",
      },
      {
        q: "What does the MDH 2024 episode teach a small seller?",
        options: [
          "Fame protects you from everything",
          "Quality proof and trust are part of the brand",
          "Never put your face in ads",
          "Spices can't be sold abroad",
        ],
        answer: 1,
        why: "Trust can be questioned fast; showing your quality proof is marketing.",
      },
    ],
    goDeeper: [
      { title: "Marketing 101: building strong brands (lecture)", url: "https://www.coursera.org/lecture/wharton-marketing/marketing-101-building-strong-brands-part-i-lL58q", publisher: "Wharton on Coursera", kind: "free course" },
      IIMB_SWAYAM,
      { title: "Ehrenberg-Bass Institute for Marketing Science", url: "https://marketingscience.info/", publisher: "University of South Australia", kind: "research" },
    ],
    keywords: ["brand", "logo", "name", "colour", "color", "look", "identity", "trust", "remember", "packaging design", "branding"],
  },
  {
    id: "test-and-learn",
    moduleId: "loyalty",
    title: "Start small, test, learn",
    emoji: "🧪",
    minutes: 6,
    framework: "Voice of the customer and simple experiments (A/B tests)",
    taughtIn: "Voice-of-the-customer reading in MIT Sloan 15.810; new product development courses from IIM Bangalore on SWAYAM.",
    hook: "Don't guess for months. Test for a week.",
    idea: [
      "Big companies spend crores on research. You can do a home version for free: ask customers, try small changes, and keep what works.",
      "Voice of the customer means collecting customers' own words about what they need and dislike. Their exact phrases are gold: they become your captions and product ideas.",
      "A simple A/B test: change ONE thing, keep everything else the same, and compare. Two captions for the same photo. Two prices on two weeks. A trial pack vs no trial pack. Count DMs or orders, not likes.",
      "Launch narrow. A few products done brilliantly teach you faster than 20 average ones, and cost less stock. Add the next product only when customers keep asking for it.",
    ],
    keyPoints: [
      "Collect customers' exact words.",
      "Change one thing at a time and count orders.",
      "Start with a few hero products.",
      "Add what customers ask for, not what you guess.",
    ],
    example: {
      brand: "SUGAR Cosmetics",
      playbookBrand: "SUGAR Cosmetics",
      story:
        "Before SUGAR, its founders ran a beauty subscription business that showed which products customers wanted and couldn't find for Indian skin. SUGAR launched with just two products: a black kajal and a black matte eyeliner.",
      lesson:
        "They listened first (the subscription data) and launched narrow (two products). Learning before scaling is cheaper than guessing.",
      status: "verified",
      sources: [
        { title: "YourStory: A beauty subscription led to SUGAR", url: "https://yourstory.com/2022/10/beauty-subscription-startup-led-launch-cosmetics-brand-sugar/amp", publisher: "YourStory", kind: "news" },
      ],
    },
    exercise: {
      title: "Run one tiny test this week",
      time: "15 min to set up, 7 days to run",
      cost: "₹0",
      steps: [
        "Ask 5 customers: “What almost stopped you from ordering?” and “What should I make next?” Write their exact words.",
        "Pick ONE thing to test (caption, price, trial pack, photo style).",
        "Version A this week (or first half of the week), version B next. Change nothing else.",
        "Count DMs and orders for each, not likes.",
        "Keep the winner. Write what you learned in one line.",
      ],
      agentBrief:
        "Plan a small test campaign: two versions of one thing (e.g. two captions or a trial pack vs regular), run one after the other with everything else the same, and compare DMs/orders. Use customers' own words in the copy.",
    },
    quiz: [
      {
        q: "In a fair A/B test you change…",
        options: ["Everything at once", "One thing only", "Nothing", "Only the day you post"],
        answer: 1,
        why: "If you change many things, you can't tell what made the difference.",
      },
      {
        q: "What should you count to judge a test?",
        options: ["Likes", "DMs and orders", "Followers of your competitor", "Number of hashtags"],
        answer: 1,
        why: "Likes are nice; orders pay the bills.",
      },
      {
        q: "A good time to add a new product is when…",
        options: ["You are bored", "Customers keep asking for it", "A competitor launched 20 products", "Never"],
        answer: 1,
        why: "Demand you can hear is cheaper than demand you have to create.",
      },
    ],
    goDeeper: [
      { ...MIT_15810_READINGS, title: "15.810 readings (includes Voice of the Customer)" },
      IIMB_SWAYAM,
      NPTEL_MM2,
      { title: "A/B testing overview", url: "https://en.wikipedia.org/wiki/A/B_testing", publisher: "Wikipedia", kind: "reference" },
    ],
    keywords: ["test", "try", "experiment", "new product", "launch", "idea", "feedback", "survey", "which is better", "a/b"],
  },
];

// ---------- helpers ----------

export function getLesson(id: string): Lesson | undefined {
  return LESSONS.find((l) => l.id === id);
}

export function getModule(id: string): SchoolModule | undefined {
  return MODULES.find((m) => m.id === id);
}

/** Lessons in curriculum order (module order, then lesson order inside each module). */
export function orderedLessons(): Lesson[] {
  return MODULES.flatMap((m) => m.lessonIds.map((id) => getLesson(id)!).filter(Boolean));
}

export function neighbours(id: string): { prev?: Lesson; next?: Lesson } {
  const list = orderedLessons();
  const i = list.findIndex((l) => l.id === id);
  if (i < 0) return {};
  return { prev: list[i - 1], next: list[i + 1] };
}

/** Score a quiz attempt. `answers[i]` is the chosen option index for question i. */
export function scoreQuiz(lesson: Lesson, answers: number[]): { score: number; total: number } {
  const total = lesson.quiz.length;
  const score = lesson.quiz.reduce((n, q, i) => n + (answers[i] === q.answer ? 1 : 0), 0);
  return { score, total };
}
