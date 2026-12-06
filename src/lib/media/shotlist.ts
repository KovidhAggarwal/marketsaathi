import type { ShotItem } from "@/lib/types/content";
import type { CampaignFacts } from "./brand";

/**
 * The exact shots we ask the owner for. Deterministic and phone-friendly: the agent never
 * fakes footage, so the shot list is what makes the posts and Reel look good.
 */
export function buildShotList(facts: CampaignFacts): ShotItem[] {
  const isGift = /gift|hamper|box|combo/i.test(`${facts.title} ${facts.offer ?? ""}`);
  const thing = isGift ? "gift box" : "product";
  const festive = facts.occasion ? `${facts.occasion} ` : "";
  const decor = /diwali|deepavali/i.test(facts.occasion ?? "")
    ? "diyas"
    : /holi/i.test(facts.occasion ?? "")
      ? "a few gulal colours"
      : /rakhi|raksha/i.test(facts.occasion ?? "")
        ? "a rakhi"
        : "flowers or a festive cloth";

  return [
    {
      id: "p1",
      kind: "photo",
      label: `Your ${festive}${thing} from the top, on a wooden table, in daylight`,
      tip: "Stand over it and shoot straight down. Near a window, no flash.",
    },
    {
      id: "p2",
      kind: "photo",
      label: "Close-up of the masala texture (or the product itself)",
      tip: "Get very close so we can see the grains. Hold the phone steady for a second.",
    },
    {
      id: "p3",
      kind: "photo",
      label: `You packing a ${thing} (your hands are enough)`,
      tip: "Real hands make people trust homemade products.",
    },
    {
      id: "p4",
      kind: "photo",
      label: `The ${thing} with ${decor} around it`,
      tip: "Evening light or warm lights look lovely here.",
    },
    {
      id: "c1",
      kind: "clip",
      label: "Pouring masala into a jar or bowl",
      tip: "Hold the phone upright (vertical). Slow pour.",
      seconds: "5–10 sec",
    },
    {
      id: "c2",
      kind: "clip",
      label: `Closing and sealing the ${thing}`,
      tip: "Vertical video, keep the box in the middle of the frame.",
      seconds: "5–10 sec",
    },
    {
      id: "c3",
      kind: "clip",
      label: `A smile while holding the ${thing} (you or a family member)`,
      tip: "Only if you are comfortable. Hands holding the box also works.",
      seconds: "5–10 sec",
    },
  ];
}
