import type { User } from "@/lib/db";

// Facebook Marketplace has no public listing API for ordinary sellers (docs/META-CONNECT.md §5), so the
// agent prepares the listing and the owner pastes it into Marketplace from their own account (~1 minute).

export const MARKETPLACE_CREATE_URL = "https://www.facebook.com/marketplace/create/item";

export type MarketplaceListing = { title: string; price: string; description: string; text: string };

/** Lowest rupee amount in a range like "₹150–₹400" (Marketplace wants one number). */
export function firstPrice(range: string | undefined): string {
  const m = range?.match(/\d[\d,]*/);
  return m ? m[0].replace(/,/g, "") : "";
}

export function marketplaceListing(user: Pick<User, "onboarding" | "chosenName">): MarketplaceListing {
  const o = user.onboarding;
  const name = user.chosenName ?? o.businessName;
  const title = `${o.product}`.slice(0, 95);
  const price = firstPrice(o.priceRange);
  const description = [
    `${o.product} by ${name}, ${o.city}.`,
    o.story ? o.story : null,
    `Price: ${o.priceRange ?? "message us"}.`,
    `Message here or WhatsApp us to order. Delivery in ${o.city}. 🙏`,
  ]
    .filter(Boolean)
    .join("\n");
  return { title, price, description, text: `${title}\n₹${price}\n\n${description}` };
}
