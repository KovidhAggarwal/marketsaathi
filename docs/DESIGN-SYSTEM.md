# MarketSaathi design system

Why it looks the way it does: [DESIGN-RESEARCH.md](DESIGN-RESEARCH.md). This file is the "how".

**Identity in one line:** warm white paper, near-black ink, one kesar (deep saffron) accent, a diya-flame
mark. Calm, confident, Indian without being kitsch.

**Rules that matter most**
1. Restyle through tokens and shared classes. Do not hard-code hex values or Tailwind palette colours
   (`bg-emerald-100`, `text-stone-700`…) in pages.
2. Line icons from `<Icon>`, not emoji, in chrome (headings, nav, buttons, badges). Emoji are fine
   *inside content* the owner or agent wrote (captions, WhatsApp messages).
3. One primary button per view. Everything else is `btn-ghost`, `btn-plain` or a link.
4. Simple words. "Approve", "Say no", "Skip 7 days". Premium is in the spacing, not the vocabulary.

Code lives in:
- `src/app/globals.css`: tokens (`:root`), Tailwind theme mapping (`@theme inline`), shared classes in
  `@layer components` (so Tailwind utilities on the same element still win).
- `src/app/layout.tsx`: fonts.
- `src/components/ui/**`: React components. Import from `@/components/ui` or the file directly.

---

## Colour tokens

Use as Tailwind colours: `bg-surface`, `text-muted`, `border-line`, `bg-brand-soft`, `text-ok`…

| Token | Value | Use |
|---|---|---|
| `background` | `#faf8f5` | Page canvas (warm white) |
| `surface` | `#ffffff` | Cards, inputs, popovers |
| `surface-2` | `#f4f1ec` | Sunken panels, card footers, hover |
| `foreground` | `#1a1612` | Main text, dark buttons |
| `ink-2` | `#3d3731` | Secondary text that must stay readable |
| `muted` | `#6e675f` | Descriptions, labels |
| `subtle` | `#9a9289` | Timestamps, placeholders, idle icons |
| `line` | `#ebe6de` | Hairline borders, dividers |
| `line-strong` | `#dcd4c8` | Input and ghost-button borders |
| `brand` | `#c53f0b` | Primary action, links, active nav icon (white text passes AA) |
| `brand-strong` | `#a63408` | Hover / pressed brand |
| `brand-soft` | `#fcefe7` | Brand-tinted backgrounds, brand badges |
| `accent` | `#b06a00` | Marigold: "needs you", stars, attention |
| `accent-soft` | `#fdf3e1` | Attention backgrounds |
| `ok` / `ok-soft` | `#1e7b4f` / `#e8f5ee` | Done, posted, approved |
| `danger` / `danger-soft` | `#c2312b` / `#fdecea` | Errors, failed |
| `info` / `info-soft` | `#2f5fb3` / `#ebf1fb` | Neutral information |

Tailwind `red-50…800` and `amber-700` are remapped to the danger / accent tokens in `@theme inline`, so
older error text (`text-red-700`, `bg-red-100`) still matches the system. New code should use `danger`.

Existing names (`brand`, `brand-soft`, `accent`, `muted`, `line`, `ok`, `surface`, `foreground`,
`background`) are unchanged so every page and parallel branch keeps working. `border` in CSS is
`--border`, exposed to Tailwind as `line`.

**Colour budget per screen:** neutrals everywhere, brand on one primary button + active nav + links,
status colours only inside small badges or icon circles.

## Typography

| Role | Font | Notes |
|---|---|---|
| UI + body | **Inter** (`font-sans`) | 15–16px body, 13–14px UI |
| Headings | **Bricolage Grotesque** (`font-display`) | 600 weight, `-0.028em` tracking by default |
| Hindi | Noto Sans Devanagari | In the stack after Inter; downloaded only if the page has Devanagari |
| Punjabi | Noto Sans Gurmukhi | Same, for Gurmukhi |

Scale (mobile → desktop):

| Use | Class |
|---|---|
| Landing hero | `font-display text-[2.6rem] sm:text-6xl lg:text-[4.1rem] font-semibold tracking-[-0.04em] leading-[1.02]` |
| Landing section title | `font-display text-3xl sm:text-[2.75rem] font-semibold tracking-[-0.03em]` |
| App page title | `<PageHeader>` → `font-display text-[1.75rem] sm:text-[2rem] font-semibold` |
| Card / section title | `text-base font-semibold tracking-[-0.01em]` (`<SectionHeader>`, `<CardHeader>`) |
| Body | `text-[15px] leading-relaxed text-ink-2` or `text-sm text-muted` |
| Eyebrow | `.eyebrow` (11px, uppercase, 0.08em tracking, muted) |
| Numbers | add `.tabular` so digits line up |

Inputs use 16px text on phones so iOS does not zoom.

## Spacing, radius, elevation

- Page column: `max-w-5xl`, padding `px-4 sm:px-6 md:px-10`, `py-6 md:py-10`. Sections `space-y-7`/`space-y-8`.
- Card padding `p-5 sm:p-6`. Rows in lists `px-4 py-3.5 sm:px-5`.
- Radius: cards `1rem` (`--radius-card`), controls `0.7rem`, badges full, phone/hero frames 1.75–2.6rem.
- Elevation: hairline border + `shadow-card` (barely there). `shadow-pop` for floating things (menus,
  hover on interactive cards, landing mockups). Never heavy drop shadows.

## Shared classes (work in any page, no import)

| Class | What |
|---|---|
| `card` | White surface, hairline border, soft shadow |
| `card-quiet` | Sunken grey panel for secondary info |
| `card-hover` | Adds hover lift for clickable cards |
| `btn` + `btn-primary` | Kesar filled, the one main action |
| `btn` + `btn-dark` | Ink filled (landing nav, high-contrast actions on light backgrounds) |
| `btn` + `btn-ghost` | White with border, secondary |
| `btn` + `btn-soft` | Brand-tinted, tertiary |
| `btn` + `btn-plain` | Text-only with hover background |
| `btn-sm` / `btn-lg` | Sizes (default is 40px tall; lg 48px for landing/onboarding) |
| `input` | Text input / textarea / select, brand focus ring |
| `badge` + `badge-brand/ok/warn/danger/info/outline` | Status pills |
| `eyebrow` | Small uppercase label |
| `link` | Brand underlined link |
| `progress` > `span` | Thin progress track (`style={{width}}` on the span) |
| `tabular` | Tabular figures |
| `rise`, `float-slow` | Entrance / gentle float; both off under `prefers-reduced-motion` |
| `pb-safe` | Bottom padding on phones so content clears the tab bar |
| `no-scrollbar` | Hide scrollbar on horizontal scrollers |

## Components (`src/components/ui`)

| Component | Use |
|---|---|
| `Icon` | `<Icon name="camera" size={18} />`. 24px grid, 1.75 stroke. Add icons to `PATHS` in `Icon.tsx`. |
| `Button`, `ButtonLink`, `buttonClass()` | `variant` primary/dark/ghost/soft/plain, `size` sm/md/lg, optional `icon`/`iconRight` |
| `Spinner` | Inline spinner in the current text colour |
| `Card`, `CardHeader` | `tone` default/quiet/highlight, `interactive`, `pad` |
| `Field`, `Input`, `Textarea`, `Select` | Label + control + hint |
| `Badge` | `tone`, optional `dot` + `pulse` for live states |
| `PageHeader` | Eyebrow, title, description, actions. Top of every app page. |
| `SectionHeader` | Section title + description + actions inside a page |
| `StatTile` | Label, big number, sub-line, optional icon and tone |
| `EmptyState` | Icon in a soft square, title, one sentence, one action |
| `Tabs` | Link-based segmented tabs (server-friendly) |
| `SidebarItem`, `SidebarFrame` | Sidebar link and desktop sidebar frame (used by the app shell) |
| `LogoMark`, `Wordmark` | Diya-flame mark and "Market**Saathi**" wordmark |

## App shell

- **Desktop (≥768px):** 256px sidebar on the canvas colour. Groups "Autopilot" and "Your brand" with line
  icons; active item is a white pill with a hairline ring and a brand-coloured icon. Approvals shows a
  pending count. Footer: credits card, then owner avatar + business + sign-out.
- **Phone:** sticky top bar (wordmark + credits pill) and a fixed bottom tab bar: Feed, Approvals (with
  count), Studio, Reports, More. "More" opens a bottom sheet with every page as a 3-column grid.
- The nav list itself lives in `src/components/NavLinks.tsx` (`GROUPS`); module sessions still should not
  edit it.

## Patterns

**Page header**
```tsx
<PageHeader eyebrow="Autopilot" title="Reports" description="One line in simple words."
  actions={<ActionButton ...>Make this week's report now</ActionButton>} />
```

**Something needs the owner** (approval, upload request): a `card` with a small icon tile + type label +
time, a 17px semibold title, muted description, primary action, and a `bg-surface-2/50` footer row for
secondary actions ("Change something").

**Lists:** one `card` with `divide-y divide-line`, rows with a 32px icon circle, title, muted detail and a
meta line (`badge` + `.tabular` time). Rows that need the owner get `bg-accent-soft/40` and a small
primary "Answer" button.

**Status badges:** done/posted → `badge-ok`; waiting for owner → `badge-warn`; scheduled/brand → `badge-brand`;
failed → `badge-danger`; neutral → plain `badge`; example/simulated → `badge-outline`.

**Empty states:** always `<EmptyState>` with the next action, never grey text alone (except inside a
section that already explains itself; then use `card-quiet`).

**Numbers:** `StatTile` or `font-display tabular` for figures; rupees with `toLocaleString("en-IN")`.

**Motion:** 150–300ms ease-out on hover/press; `rise` on landing/hero blocks only; live dots `animate-ping`.

## Accessibility and audience checklist

- Tap targets ≥40px (buttons are 40px by default, bottom tabs ~56px).
- Text contrast: body `ink-2`/`foreground` on white; `muted` only for secondary text ≥13px.
- Focus: visible 2px brand outline on every focusable element; inputs get a 4px brand ring.
- Icons are `aria-hidden`; buttons that are icon-only have `aria-label`.
- Respect `prefers-reduced-motion`.
- Check Hindi/Punjabi copy renders in the Noto faces (no tofu boxes) when adding new text.

## Migrating a page (the "pass" for remaining pages)

1. Replace the emoji `<h1>` header with `<PageHeader eyebrow=… title=… description=… />`.
2. Swap Tailwind palette colours for tokens/badges (`bg-emerald-100 text-emerald-800` → `badge badge-ok`).
3. Swap emoji in buttons/labels for `<Icon>`.
4. Empty boxes → `<EmptyState>`; number boxes → `<StatTile>`.
5. Keep server actions, data and behaviour exactly as they are.

**Migrated after the branches merged (integration pass):** `/publishing` + `/publishing/compose` (Composer,
ChannelStatuses, PostCard channel line), `/connections` (+ coach chat, step cards, practice login, PhoneMock),
`/guides`, `/playbook`, the Content Calendar header and idea cards, and Marketing School (`/school`, lessons, quiz,
Marketing Coach). Channel and post-type icons live in `src/components/publishing/channel-icons.ts`. Icons added
for these pages: `school`, `facebook`, `instagram`, `arrowLeft`, `minus`, `gift`, `tag`, `flag`, `info`.
PhoneMock keeps the outside apps' header colours on purpose: they are content (what the owner will see), not chrome.
