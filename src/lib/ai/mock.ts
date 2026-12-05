import type { AIProvider } from "./provider";
import type {
  BrandKit,
  BrandProfile,
  CalendarPost,
  ContentCalendar,
  OnboardingInput,
  Playbook,
} from "../schemas";
import { localISODate, type Festival } from "../festivals";
import { SAMPLE_PLAYBOOKS, genericPlaybook } from "../playbooks";

// Free, instant, template-based answers. They read like real output so the
// whole app can be demoed and tested before spending anything on the API.

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

function titleCase(s: string) {
  return s.replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase());
}

function slug(s: string) {
  return s.replace(/[^a-zA-Z0-9]/g, "");
}

export class MockProvider implements AIProvider {
  readonly mode = "mock" as const;

  async brandProfile(input: OnboardingInput): Promise<BrandProfile> {
    await delay(600);
    const product = input.product;
    const target =
      input.targetCustomer || `home cooks in ${input.city} and nearby cities who care about taste`;
    const premium = /premium|organic|handmade|homemade|artisan/i.test(
      `${input.product} ${input.story} ${input.priceRange}`,
    );
    return {
      summary: `${input.businessName || input.ownerName + "'s brand"} sells ${product} from ${input.city}. The goal for the first 90 days is to build trust online and get the first 100 repeat customers through Instagram, Facebook and WhatsApp.`,
      persona: {
        name: "Priya, the busy home cook",
        age: "28–42",
        description: `Lives in a city, cooks for family most days, and wants food that tastes like home without spending hours. Matches: ${target}.`,
        painPoints: [
          "Packaged products taste the same and feel low quality",
          "Not sure what is pure and what is adulterated",
          "No time to make things from scratch",
        ],
        whereTheyAreOnline: [
          "Instagram Reels (recipes)",
          "WhatsApp family groups",
          "YouTube cooking channels",
          "Facebook local groups",
        ],
      },
      usp: input.story
        ? `A real story people can trust: ${input.story.slice(0, 140)}`
        : `Small-batch ${product}, made fresh and honest, with a face behind the brand.`,
      pricePosition: premium ? "premium" : "mid",
      tone: "Warm, desi and honest, like a family member sharing a secret recipe",
      contentPillars: [
        "Recipes & quick how-tos",
        "Behind the scenes: how it's made",
        "Customer stories & reviews",
        "Festivals & seasonal moments",
      ],
      firstSteps: [
        "Pick your brand name and logo in the Brand Kit",
        "Create an Instagram Business account and a Facebook Page (see Setup Guides)",
        "Take 10 clean product photos in daylight near a window",
        "Post your first 3 Reels from the content calendar",
        "Send a launch message with an intro offer to 50 WhatsApp contacts",
      ],
    };
  }

  async brandKit(input: OnboardingInput, profile: BrandProfile): Promise<BrandKit> {
    await delay(800);
    const base = titleCase(input.businessName || `${input.ownerName}'s`);
    const word = titleCase(input.category.split(" ")[0]);
    const city = titleCase(input.city);
    const names = [
      input.businessName
        ? { name: base, tagline: `Ghar ka swaad, ${city} se`, why: "Your own name builds trust: people buy from people." }
        : { name: `${base} Kitchen`, tagline: "Made like maa makes it", why: "Personal and warm, and it puts a face to the brand." },
      { name: `${city} ${word} Co.`, tagline: `Real ${input.category.toLowerCase()} from real kitchens`, why: "Local pride plus a clear category, easy to search." },
      { name: `Desi ${word} Ghar`, tagline: "Swaad jo yaad rahe", why: "Simple Hindi words that feel homely and are easy to remember." },
      { name: `Asli ${word}`, tagline: "No fillers. No colour. Just asli.", why: "Directly answers the biggest fear: adulteration." },
      { name: `Masala Mitti`, tagline: "From the soil to your kitchen", why: "Earthy and premium, so it suits gift boxes." },
    ];
    return {
      nameIdeas: names,
      palette:
        profile.pricePosition === "premium"
          ? [
              { name: "Deep Saffron", hex: "#C2410C" },
              { name: "Turmeric Gold", hex: "#D4A017" },
              { name: "Cardamom Green", hex: "#3F6212" },
              { name: "Clay Cream", hex: "#FAF3E3" },
              { name: "Clove Brown", hex: "#3B2416" },
            ]
          : [
              { name: "Chilli Red", hex: "#B91C1C" },
              { name: "Haldi Yellow", hex: "#EAB308" },
              { name: "Curry Leaf", hex: "#4D7C0F" },
              { name: "Rice White", hex: "#FFFBF2" },
              { name: "Tamarind", hex: "#422006" },
            ],
      fonts: { heading: "Playfair Display", body: "Poppins" },
      voice: {
        do: [
          "Talk like a friend: 'aap', 'hum', short sentences",
          "Show real hands, real kitchens, real customers",
          "Mix Hindi and English naturally (Hinglish)",
          "Tell people exactly what to do: 'DM to order'",
        ],
        dont: [
          "Use stock photos that look like every big brand",
          "Make health claims you cannot prove",
          "Post only sales offers, every day",
          "Copy another brand's captions or designs",
        ],
      },
    };
  }

  async calendar(
    input: OnboardingInput,
    profile: BrandProfile,
    brandName: string,
    startDate: Date,
    festivals: Festival[],
  ): Promise<ContentCalendar> {
    await delay(900);
    const product = input.product;
    const tagBase = [`#${slug(brandName)}`, `#${slug(input.city)}Food`, "#DesiKitchen", "#HomeCooking"];
    const ideas: Omit<CalendarPost, "day" | "date" | "festival" | "bestTime">[] = [
      { format: "Reel", pillar: profile.contentPillars[1], idea: "Making process: 15-second Reel of your hands preparing a batch", caption: `Yeh hai hamara ${product}, banta hai pyaar se, chhote batches mein. No machines shortcuts, no fillers. 💛 Order karne ke liye DM karein!`, hashtags: ["#MadeWithLove", "#SmallBusinessIndia", "#BehindTheScenes"] },
      { format: "Carousel", pillar: profile.contentPillars[0], idea: "3 quick recipes using your product (one per slide)", caption: `Ek ${product}, teen recipes! 👉 Swipe karein aur save karna mat bhoolna. Which one are you trying tonight?`, hashtags: ["#EasyRecipes", "#IndianRecipes", "#QuickDinner"] },
      { format: "Photo", pillar: profile.contentPillars[2], idea: "Screenshot of a happy customer's WhatsApp message (ask permission)", caption: "Aapka pyaar hi hamari taakat hai 🙏 Thank you for this sweet message! Tag someone who'd love this.", hashtags: ["#CustomerLove", "#HappyCustomers", "#Reviews"] },
      { format: "Story", pillar: "Engagement", idea: "Poll sticker: 'Mild or extra spicy?'", caption: "Aap team mild ho ya team teekha? 🌶️ Vote karein!", hashtags: ["#Poll", "#FoodLovers"] },
      { format: "Reel", pillar: profile.contentPillars[0], idea: "Before/after: plain dish vs dish with your product", caption: `Same dal. Ek mein hamara ${product}. Farak dikh raha hai? 😋`, hashtags: ["#FoodReels", "#TasteTest", "#Desi"] },
      { format: "Reel", pillar: profile.contentPillars[1], idea: "Meet the maker: introduce yourself in 20 seconds", caption: `Namaste! Main ${input.ownerName} hoon. ${input.city} se, apne kitchen se, aapke kitchen tak. Yeh hai meri kahani 💛`, hashtags: ["#FounderStory", "#SmallBusinessOwner", "#MadeInIndia"] },
      { format: "Carousel", pillar: "Education", idea: "How to spot adulterated products at home (3 easy tests)", caption: "Kya aapke kitchen ka masala asli hai? 🤔 Ghar pe check karne ke 3 aasaan tarike. Save & share!", hashtags: ["#FoodSafety", "#KitchenTips", "#PureFood"] },
      { format: "Photo", pillar: "Offer", idea: "Clean product shot with a simple offer: 'Free delivery this week'", caption: `Is hafte free delivery in ${input.city}! 🚚 DM 'ORDER' karein.`, hashtags: ["#Offer", "#FreeDelivery", "#ShopLocal"] },
    ];
    const times = ["7:30 PM", "1:00 PM", "8:30 PM", "12:30 PM", "7:00 PM"];
    const festivalByDate = new Map(festivals.map((f) => [f.date, f]));
    const posts: CalendarPost[] = [];
    for (let i = 0; i < 30; i++) {
      const d = new Date(startDate);
      d.setDate(d.getDate() + i);
      const date = localISODate(d);
      const fest = festivalByDate.get(date);
      if (fest) {
        posts.push({
          day: i + 1,
          date,
          format: "Reel",
          pillar: profile.contentPillars[3],
          idea: `${fest.name} special: ${fest.angle}`,
          caption: `${fest.name} ki dher saari shubhkamnayein! 🎉 Is ${fest.name}, banaiye kuch khaas, hamare ${product} ke saath. Festive orders open hain, DM karein!`,
          hashtags: [`#${slug(fest.name)}`, "#FestiveVibes", ...tagBase.slice(0, 3)],
          bestTime: "10:00 AM",
          festival: fest.name,
        });
        continue;
      }
      const t = ideas[i % ideas.length];
      posts.push({
        ...t,
        day: i + 1,
        date,
        hashtags: [...t.hashtags, ...tagBase],
        bestTime: times[i % times.length],
        festival: null,
      });
    }
    return { posts };
  }

  async playbook(category: string): Promise<Playbook> {
    await delay(700);
    const key = category.trim().toLowerCase();
    const hit = Object.entries(SAMPLE_PLAYBOOKS).find(([k]) => key.includes(k) || k.includes(key));
    return hit ? hit[1] : genericPlaybook(category);
  }
}
