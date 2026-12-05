// Marketing moments for the Festival & Trend Radar.
// `verify: true` marks lunar-calendar dates that shift every year:
// confirm them before relying on them (and before launch, move this list to the database).

export type Festival = {
  date: string; // YYYY-MM-DD
  name: string;
  regions: string;
  angle: string;
  verify?: boolean;
};

export const FESTIVALS: Festival[] = [
  { date: "2026-12-25", name: "Christmas", regions: "All India", angle: "Gift hampers, plum cake and winter baking" },
  { date: "2026-12-31", name: "New Year's Eve", regions: "All India", angle: "Party snacks and New Year offers" },
  { date: "2027-01-13", name: "Lohri", regions: "Punjab, Haryana, Delhi", angle: "Bonfire snacks, gajak, til and family gatherings" },
  { date: "2027-01-14", name: "Makar Sankranti / Pongal", regions: "Pan-India (regional names)", angle: "Til-gud, khichdi and harvest recipes" },
  { date: "2027-01-26", name: "Republic Day", regions: "All India", angle: "Made-in-India pride, tricolour recipes, sale" },
  { date: "2027-02-14", name: "Valentine's Day", regions: "Urban India", angle: "Cook-for-your-partner recipes, couple combos" },
  { date: "2027-03-08", name: "Women's Day", regions: "All India", angle: "Celebrate the women behind home kitchens" },
  { date: "2027-03-22", name: "Holi", regions: "North & West India", angle: "Gujiya, thandai, festive snack boxes", verify: true },
  { date: "2027-04-14", name: "Baisakhi", regions: "Punjab & Sikh diaspora", angle: "Harvest feast, Punjabi recipes", verify: true },
  { date: "2027-05-09", name: "Mother's Day", regions: "All India", angle: "Maa ke haath ka swaad: recipes passed down" },
  { date: "2027-08-15", name: "Independence Day", regions: "All India", angle: "Local, swadeshi brand story and freedom sale" },
  { date: "2027-10-16", name: "World Food Day", regions: "Global", angle: "Your food story and traditional methods" },
];

/** YYYY-MM-DD in the server's local time zone (toISOString would use UTC and shift Indian dates back a day). */
export function localISODate(d: Date) {
  return d.toLocaleDateString("en-CA");
}

export function upcomingFestivals(from: Date, days: number): Festival[] {
  const start = from.getTime();
  const end = start + days * 86_400_000;
  return FESTIVALS.filter((f) => {
    const t = new Date(f.date + "T00:00:00").getTime();
    return t >= start - 86_400_000 && t <= end;
  });
}

export function daysUntil(date: string, from = new Date()) {
  const t = new Date(date + "T00:00:00").getTime();
  const today = new Date(from.toDateString()).getTime();
  return Math.round((t - today) / 86_400_000);
}
