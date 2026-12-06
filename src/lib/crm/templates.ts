import type { Campaign } from "@/lib/types/core";

// Outgoing message templates. {name} is replaced with the contact's first name.
// They only mention facts we have (campaign name/offer/end date), never invented prices.

export const DEFAULT_REVIEW_LINK = "https://g.page/r/YOUR-GOOGLE-REVIEW-LINK/review";

function offerText(c?: Campaign) {
  if (!c) return "";
  return c.offer ? `${c.name} (${c.offer})` : c.name;
}

export function shortDate(iso: string) {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
}

export function followUpText(campaign?: Campaign) {
  const offer = offerText(campaign);
  return `Namaste {name} ji! 😊 Bas yaad dilana tha${offer ? `, ${offer} abhi chal raha hai` : ""}. Koi bhi sawaal ho toh zaroor puchiye, hum yahin hain.`;
}

export function reorderText(campaign?: Campaign) {
  const offer = offerText(campaign);
  return `Namaste {name} ji! Umeed hai pichhla order pasand aaya 🙏 Stock khatam ho raha ho toh dobara order kar sakte hain.${offer ? ` Abhi ${offer} bhi chal raha hai!` : ""}`;
}

export function reviewRequestText(link: string) {
  return `Namaste {name} ji! Umeed hai aapko hamara order pasand aaya 😊 Agar 1 minute ho toh Google pe review de dijiye: ${link} Aapki ek line se hamari bahut madad hogi 🙏`;
}

export function broadcastText(businessName: string, c: Campaign) {
  const sparkle = /diwali|deepavali/i.test(`${c.occasion ?? ""} ${c.name}`) ? "🪔" : "✨";
  return `Namaste {name} ji! ${sparkle} ${businessName} ki taraf se: ${c.name}${c.offer ? ` (${c.offer})` : ""}. Offer ${shortDate(c.endDate)} tak hai. Order ke liye bas is message pe reply karein. (Offers band karne ke liye STOP likhein)`;
}

export const OPT_OUT_REPLY = "Theek hai {name} ji, ab aapko offers nahi bhejenge. Kabhi bhi zaroorat ho toh message kar dijiye 🙏";
