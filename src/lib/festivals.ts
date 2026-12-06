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

export const FESTIVALS: Festival[] = ([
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
  // Lunar / regional dates below shift every year: verify before relying on them.
  { date: "2027-01-15", name: "Guru Gobind Singh Jayanti", regions: "Punjab & Sikh community", angle: "Langar-style seva, community pride", verify: true },
  { date: "2027-03-06", name: "Maha Shivratri", regions: "All India", angle: "Fasting (vrat) foods and thandai", verify: true },
  { date: "2027-03-10", name: "Eid al-Fitr", regions: "All India", angle: "Sewaiyan, biryani masala, Eidi gift boxes", verify: true },
  { date: "2027-04-15", name: "Ram Navami", regions: "North India", angle: "Satvik food and prasad", verify: true },
  { date: "2027-05-17", name: "Eid al-Adha", regions: "All India", angle: "Feast masalas and family gatherings", verify: true },
  { date: "2027-08-17", name: "Raksha Bandhan", regions: "All India", angle: "Rakhi gift hampers for brothers and sisters far away", verify: true },
  { date: "2027-08-25", name: "Janmashtami", regions: "All India", angle: "Makhan-mishri, fasting snacks", verify: true },
  { date: "2027-09-04", name: "Ganesh Chaturthi", regions: "Maharashtra, Karnataka, all India", angle: "Modak and festive sweets", verify: true },
  { date: "2027-09-12", name: "Onam", regions: "Kerala", angle: "Onam sadya", verify: true },
  { date: "2027-09-30", name: "Navratri begins", regions: "All India", angle: "Vrat-friendly products, garba", verify: true },
  { date: "2027-10-09", name: "Dussehra", regions: "All India", angle: "Start of the festive gifting run", verify: true },
  { date: "2027-10-18", name: "Karwa Chauth", regions: "Punjab, Haryana, Delhi, UP, Rajasthan", angle: "Sargi boxes and gifts for wives", verify: true },
  { date: "2027-10-27", name: "Dhanteras", regions: "All India", angle: "Auspicious shopping day", verify: true },
  { date: "2027-10-29", name: "Diwali", regions: "All India", angle: "The biggest gifting week of the year: gift boxes, sweets, corporate hampers", verify: true },
  { date: "2027-10-31", name: "Bhai Dooj", regions: "North India", angle: "Gifts between brothers and sisters", verify: true },
  { date: "2027-11-04", name: "Chhath Puja", regions: "Bihar, Jharkhand, east UP", angle: "Thekua and traditional prasad", verify: true },
  { date: "2027-11-14", name: "Guru Nanak Jayanti (Gurpurab)", regions: "Punjab & Sikh community", angle: "Langar, kada prasad, community seva", verify: true },
  { date: "2027-12-25", name: "Christmas", regions: "All India", angle: "Gift hampers, plum cake and winter baking" },
] as Festival[]).sort((a, b) => a.date.localeCompare(b.date));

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
