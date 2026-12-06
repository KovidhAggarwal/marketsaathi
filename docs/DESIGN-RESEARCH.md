# Design research: what makes marketing startups look premium

Researched December 2026 for the MarketSaathi redesign. The aim was to learn **patterns**, not to copy
anyone. No layout, copy, logo, illustration or brand asset below was reused. Everything shipped in
MarketSaathi is drawn from scratch around our own audience: first-time small-business owners in India,
mostly on phones.

## What we looked at

**YC directory** (searches: "marketing", "social media", "creator", "AI marketing agent"). About 530
marketing results and 300+ social-media results. The newest batches are full of "AI marketing agent"
companies, so this space has become a category.

| Company (YC batch) | What it does | Why it was useful |
|---|---|---|
| Render (W27) | AI agent that makes and runs ads for small businesses | Closest to MarketSaathi: an autopilot agent for SMB owners |
| Beluga (S25) | Creator ad marketing | Warm off-white canvas, one saturated accent |
| Lapis (F25) | AI that creates and runs paid ads | Dark, editorial, ad creative as the hero |
| Theo (F26) | Gets small businesses found on Google / AI search | Bold, loud SMB tone; plain-language promise |
| Plai (S21) | Ad platform for SMBs | Classic "big headline + one blue word" SaaS hero |
| Hightouch (S19) | CDP for marketers | Enterprise polish: big type, soft gradient, product in a frame |
| Syncly (W23) | Social listening | Real UGC faces as the hero proof |
| Bluma (F25), Vyra (F26), Typa (S24), Argil (S24), Knowlify (S25), treble.ai (S19) | Video ads, content agents, WhatsApp campaigns | Checked for hero/product-shot conventions |

**Well-known modern social SaaS** (not YC-only): Buffer and Typefully, the reference points for "social
media tool done well".

Measured values (computed styles, desktop 800px viewport):

| Site | H1 | Body | Primary button | Canvas |
|---|---|---|---|---|
| Render | Inter 48px / 650 / **-0.045em** / line-height 1.02 | 13px muted grey | near-black, 8px radius, 34px tall | pure white |
| Plai | Space Grotesk 82px / 700 / -0.02em | 22px | brand blue | white |
| Typefully | Inter 44px / 700 | 14.5px, cool grey | blue pill | near-black |
| Buffer | Custom grotesk, light weight | 17.5px / 1.4 | soft green pill | warm off-white `#FEFDFB` |
| Beluga | Work Sans | 20px / 1.4 | deep blue pill | warm off-white `#FAF9F5` |

## The patterns that read as premium

### 1. Typography does most of the work
- **One grotesque sans** (Inter-class, or something with a little character) for both headings and body.
  Nobody in this set uses a decorative serif for UI headings. Serif display type (like our old Playfair)
  reads as "wedding card / restaurant menu", not "software".
- **Tight tracking on big type**: -0.02em to -0.045em on headlines, line-height 1.0–1.1. This one detail
  separates a polished hero from a template.
- **Semi-bold, not bold**: 600–650 weight headings feel expensive; 800+ feels shouty.
- **Clear jump between sizes**: hero 44–80px, section titles 28–36px, then a quiet body (15–17px) in a muted
  grey. Few sizes, big ratios.
- Small uppercase "eyebrow" labels above section titles, letter-spaced, in muted or accent colour.

### 2. Colour restraint
- A near-white canvas (often warm: `#FAF9F5`, `#FEFDFB`) and pure-white cards; near-black ink (`#1C1C1A`)
  instead of pure black.
- **One** brand colour, used for the main call to action, links and a few highlights. Status colours
  (green, amber, red) appear only as small soft-tinted badges.
- The primary button is often **near-black** with the brand colour saved for accents. Render, Hightouch,
  Lapis all do this.
- Many hairline borders (1px, very low contrast) instead of heavy shadows. When shadows are used they are
  layered and soft (a 1px ring plus a large faint blur).

### 3. Whitespace and rhythm
- Generous vertical padding between landing sections (96–160px desktop, 64–80px mobile).
- Narrow measure for body copy (~60ch). Headlines wrap to two or three lines on purpose.
- Content lives in a 1100–1200px container; the app content column is narrower (~960px) for reading.

### 4. Hero structure
- Left: eyebrow or small trust badge → headline → one-sentence promise → one primary + one secondary action
  → a quiet line of proof ("no card needed", "₹0 to start").
- Right (or below on mobile): **the product itself**, not an illustration: a live-looking agent feed, an
  ad creative, a phone. The strongest SMB-agent pattern is showing the agent's to-do/activity list as the
  hero visual, because it explains "it works for you" in one glance.
- Mobile: the headline comes first, then the product visual, then the buttons stay full width.

### 5. Product screenshots and mockups
- Product UI is shown inside a soft frame (rounded 16–24px, hairline border, subtle shadow), sometimes
  floating cards layered over each other to suggest motion.
- Real content inside the mock (real-sounding names, times, numbers) makes it believable.
- Platform icons (Instagram, Facebook, WhatsApp, Google) as small neutral marks, not colourful clip-art.

### 6. Social proof
- Logo strips ("Teams we've worked with"), user counts ("Join 19,400+ business owners"), star ratings with
  source, and real faces.
- **Rule for MarketSaathi:** we have no customers yet, so we show **honest proof only**: what platforms it
  works with, languages, price ("₹0 to start, 50 free credits"), and what the agent does each day. No
  invented testimonials, logos or user counts.

### 7. Motion
- Subtle: content fades and rises 8–16px on scroll, live dots pulse, numbers tick. Durations 150–300ms,
  ease-out. Nothing bounces.
- Everything respects `prefers-reduced-motion`.

### 8. Dashboard layout (seen in product shots and in-app screens)
- Light sidebar on the canvas colour, grouped links with small line icons (not emoji), the active item as
  a white "pill" with a hairline ring. Account/credits at the bottom.
- Page header: small eyebrow, title (24–30px semi-bold, tight tracking), one line of description, actions
  on the right.
- Content in white cards with 1px borders and 16–20px radius; lists use dividers, not boxes inside boxes.
- Stat tiles: small label, big number, tiny delta/sub-line. Numbers in tabular figures.

### 9. Empty states
- An icon in a soft tinted circle, a short title ("All caught up"), one sentence, and the single next
  action as a button. Never just grey text in a box.

### 10. Onboarding
- One focused column; progress shown; questions grouped into small sections; a side panel (desktop)
  saying what you get at the end. Friendly placeholders. A single, full-width primary button.

## What made the old MarketSaathi look cheap

1. Playfair Display serif headings in orange: decorative, low-contrast, "template" feel.
2. Emoji as the icon system (in headings, nav, buttons, badges). Emoji render differently on every phone
   and fight for attention with the content.
3. Cream background + orange + many tinted boxes: too many warm tones, no neutral base, so nothing stands out.
4. Flat cards with identical weight: no hierarchy between "this needs you" and "background info".
5. Rainbow badges (sky, fuchsia, lime, teal, rose…) for activity kinds.
6. Landing page with no product visual: a headline and six emoji cards.
7. Mobile nav as a horizontally scrolling chip row that hides most of the app.

## How we translate this for our audience

- **Simple words stay.** Premium does not mean jargon. Keep "Approve", "Say no", "Skip 7 days".
- **Hindi/Gurmukhi-friendly**: Inter for Latin, with Noto Sans Devanagari and Noto Sans Gurmukhi in the
  font stack so captions in हिंदी or ਪੰਜਾਬੀ render in a matching, legible face.
- **Mobile first**: a bottom tab bar for the five most used places, 44px+ tap targets, full-width buttons on
  phones, no horizontal scroll.
- **Warmth without kitsch**: a deep saffron ("kesar") brand colour and a marigold highlight are distinctly
  Indian, used sparingly on a neutral warm-white base.
- **WhatsApp is the interface people know**: the landing hero shows a phone with the agent asking for an
  OK, which is what using MarketSaathi actually feels like.
