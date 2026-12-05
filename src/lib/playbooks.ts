import type { Playbook } from "./schemas";

// Sample playbook used in mock mode. Written from widely reported public information,
// kept deliberately general where details are uncertain. In live mode, Claude researches
// each category once and the result is cached for every user.

export const SAMPLE_PLAYBOOKS: Record<string, Playbook> = {
  spice: {
    category: "Spices",
    brands: [
      {
        name: "MDH",
        founded: "1919",
        origin: "Sialkot (now Pakistan), restarted in Delhi after Partition",
        oneLiner: "A family spice shop that became a household name by putting its founder's face on every pack and ad.",
        timeline: [
          { when: "1919", event: "Mahashian Di Hatti starts as a small spice shop in Sialkot" },
          { when: "1947", event: "After Partition, the family rebuilds from a small shop in Delhi" },
          { when: "Later decades", event: "Dharampal Gulati becomes the face of the brand in TV ads" },
          { when: "2020", event: "Dharampal Gulati passes away; the brand remains one of India's best known" },
          { when: "2024", event: "Food regulators in Hong Kong and Singapore flag some spice mixes; the company disputes the findings" },
        ],
        didRight: [
          "Founder as the face: a real person built trust that no logo could",
          "Consistent packaging for decades, instantly recognisable on a shelf",
          "Wide range of ready blends (chana masala, kitchen king) that solve 'what do I cook today'",
        ],
        mistakes: [
          "2024 quality controversy abroad showed how fast trust can be hit, even for a 100-year-old brand",
          "Heavy reliance on one face makes succession and brand refresh harder",
        ],
        copyThis: [
          "Put YOUR face in Reels: a real maker beats a stock photo",
          "Keep the same colours and pack design on every post",
          "Sell 'blends that solve a dish', not just single spices",
        ],
      },
      {
        name: "Everest",
        founded: "1967",
        origin: "Mumbai",
        oneLiner: "Grew from a small Mumbai operation into a national leader through taste consistency and memorable advertising.",
        timeline: [
          { when: "1967", event: "Starts in Mumbai" },
          { when: "Growth years", event: "Builds a wide distribution network across Indian kirana stores" },
          { when: "Ongoing", event: "Catchy jingle-style advertising makes the brand name stick" },
          { when: "2024", event: "One masala recalled in Singapore and flagged in Hong Kong over a quality concern" },
        ],
        didRight: [
          "Obsessed with consistent taste batch after batch, so customers trust repeat purchases",
          "Distribution first: being available in every local shop",
          "A short, catchy tagline people remember for years",
        ],
        mistakes: [
          "The 2024 international recall shows that testing and certification are marketing too",
          "Big legacy brands react slowly to new direct-to-consumer and Instagram-first competitors",
        ],
        copyThis: [
          "Write one short tagline and repeat it in every caption",
          "Show your quality checks or lab reports on Instagram: proof builds trust",
          "Get into 5 local shops near you in addition to selling online",
        ],
      },
      {
        name: "Catch",
        founded: "unknown (DS Group brand)",
        origin: "Delhi NCR",
        oneLiner: "Stood out in a crowded market with a different format: table-top salt and pepper sprinklers.",
        timeline: [
          { when: "Launch", event: "Enters with salt & pepper sprinklers, a format few competitors offered" },
          { when: "Expansion", event: "Grows into a full spice and blends range under the same brand" },
        ],
        didRight: [
          "Differentiated through packaging format, not just taste",
          "Entered with one hero product, then expanded",
          "Modern, clean branding aimed at urban buyers",
        ],
        mistakes: [
          "A format that's easy to copy needs constant innovation to stay ahead",
        ],
        copyThis: [
          "Find ONE hero product and make it famous before adding more",
          "Try a different pack: gift box, sampler, refill pouch",
          "Design for the Instagram photo, not just the shelf",
        ],
      },
    ],
    patterns: [
      "Trust is the real product: purity, consistency and proof matter more than price",
      "A recognisable face or format beats a long product list",
      "Every winner started with one hero product before expanding",
      "Quality slip-ups spread fast, so show your quality openly before anyone asks",
    ],
  },
};

export function genericPlaybook(category: string): Playbook {
  return {
    category,
    brands: [],
    patterns: [
      "Start with one hero product and make it famous locally",
      "Show the maker's face: people buy from people",
      "Collect and post customer reviews every week",
      "Tie posts to festivals and seasons your customers already celebrate",
    ],
  };
}
