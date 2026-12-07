# Marketing School + Marketing Coach

Short, ready-made marketing lessons for first-time Indian sellers, plus a coach chatbot to bounce ideas off.
Route: `/school` (nav: Your brand → 🎓 Marketing School).

## What's where

| Piece | File |
|---|---|
| Curriculum (typed data: 4 modules, 12 lessons) | `src/lib/school/curriculum.ts` |
| Per-user progress + chat storage (`db.school[userId]`) | `src/lib/school/store.ts` |
| Coach brain: owner context, lesson digest, mock replies | `src/lib/school/coach.ts` |
| Service layer: credits, coach turn, quiz, progress | `src/lib/school/service.ts` |
| Server actions (incl. "Hand to my agent") | `src/app/(app)/school/actions.ts` |
| Pages: overview, lesson reader, coach | `src/app/(app)/school/page.tsx`, `[lesson]/page.tsx`, `coach/page.tsx` |
| Live multi-turn Claude helper | `askStructuredChat` in `src/lib/ai/structured.ts` |
| Tests | `src/lib/school/school.test.ts` |

## How it works

- **Lessons** are free. Each has: the idea in plain words, key points, one real (mostly Indian) brand example with a fact
  status (`verified` / `approx` / `unverified` / `opinion`) and sources, a "do this in your shop this week" exercise,
  a 3-question quiz, and free "go deeper" links.
- **Progress** (read, best quiz score, exercise done, handed to agent) is stored per user.
- **Hand to my agent** sends the exercise to `runTool(TOOL.proposeCampaigns, { ownerNote })`, the same path as
  Brand Playbooks' copy-this moves and the Night Watchman's "Plan for this". The owner then picks a campaign on Approvals.
- **Coach**: 1 credit per reply (`COSTS.coachMessage`) through `withCredits` (refunded if the AI call fails).
  - Mock mode (default): `mockCoachReply` is pure and offline. It matches the message to lessons by keywords, applies
    that lesson's framework to the owner's profile (product, city, target, price, USP, content pillars, brand-kit colours),
    does rupee maths when the owner gives a price/cost or a % discount, gives the brand example, asks a challenge
    question (rotates on repeat topics), and ends with next steps from the lesson's exercise.
  - Live mode: `askStructuredChat` sends `SYSTEM_PROMPT` + a cached block (coach rules + every lesson and example) +
    the owner context, then the last 20 chat turns, and parses `{ reply, lessonIds, nextSteps }`. The stable block has its
    own cache breakpoint; top-level automatic caching also caches the growing conversation.
- **Storage** is a separate JSON slice, `db.school[userId] = { version: 1, progress, chat }` (chat capped at 80 messages),
  so it can move to a JSONB column or its own table when storage moves to Postgres.

## Copyright approach

All lesson text is original. We teach frameworks in our own words and link to free public sources. No HBS cases,
paid case studies, lecture slides or transcripts were copied. Brand facts come from public news/reference articles
(the same set the Brand Playbooks library checked), each linked; one example (Bakingo in the retention lesson)
is marked `opinion` because it is our reading, not a reported fact.

## Research: what top schools teach (core marketing)

Across MIT Sloan 15.810, IIM Bangalore's Marketing Management (SWAYAM), NPTEL Marketing Management I/II and
Wharton's Introduction to Marketing, the shared core is: STP and positioning, the marketing mix (4Ps/7Ps),
customer understanding (voice of the customer, jobs-to-be-done), pricing (value-based, psychological),
communications and the customer journey, branding, customer centricity/retention/CLV, word of mouth, and
digital/content marketing. The curriculum maps these to 12 lessons:

| Module | Lessons |
|---|---|
| Know your customer | STP · Jobs-to-be-done · Positioning statement |
| Build an offer that pays | 4Ps/7Ps · Pricing psychology · Unit economics (margin, CAC, break-even) |
| Get found and talked about | AIDA / buyer journey · Content (teach-show-tell, signature stories) · Word of mouth (STEPPS, referrals) |
| Keep them coming back | Retention and LTV · Brand memory (distinctive assets, trust) · Test and learn (A/B, voice of customer) |

### Sources used (all free to read; checked 2026-12-06)

Courses
- MIT OpenCourseWare, 15.810 Marketing Management (Fall 2015): https://ocw.mit.edu/courses/15-810-marketing-management-analytics-frameworks-and-applications-fall-2015/
- IIMBx Introduction to Marketing Essentials: https://iimbx.iimb.ac.in/introduction-to-marketing-essentials/ and IIMB on SWAYAM: https://iimbx.iimb.ac.in/swayam/
- NPTEL Marketing Management I: https://onlinecourses.nptel.ac.in/noc22_mg57/preview and II: https://onlinecourses.nptel.ac.in/noc22_mg05/preview
- Wharton, Introduction to Marketing (Coursera, audit): https://www.coursera.org/learn/wharton-marketing
- University of Illinois, Marketing in a Digital World (Coursera): https://www.coursera.org/learn/marketing-digital

Articles and research
- HBS Working Knowledge, Clay Christensen's Milkshake Marketing: https://www.library.hbs.edu/working-knowledge/clay-christensens-milkshake-marketing
- HBS Working Knowledge, The right way to manage churn: https://www.library.hbs.edu/working-knowledge/the-right-way-to-manage-churn-for-maximum-profit
- Bain & Company, Prescription for cutting costs (Reichheld): https://www.bain.com/insights/prescription-for-cutting-costs-bain-brief/
- Knowledge at Wharton, Contagious (Jonah Berger): https://knowledge.wharton.upenn.edu/article/contagious-jonah-berger-on-why-things-catch-on/
- Knowledge at Wharton, The trick to boosting customer referrals: https://knowledge.wharton.upenn.edu/podcast/knowledge-at-wharton-podcast/the-trick-to-boosting-customer-referrals/
- Kellogg Insight, The science behind word-of-mouth: https://insight.kellogg.northwestern.edu/article/why-we-share-opinions-and-word-of-mouth-marketing
- Stanford GSB Insights, signature stories (Jennifer Aaker): https://www.gsb.stanford.edu/insights/strong-signature-stories-can-shape-more-companys-brand
- Ehrenberg-Bass Institute: https://marketingscience.info/
- Wikipedia reference pages for definitions (segmenting & positioning, positioning, marketing mix, psychological pricing,
  AIDA, contribution margin, break-even, CLV, A/B testing)

Brand example sources are listed per lesson in `curriculum.ts`.

### Facts we could not fully verify

- ISB and IIM Ahmedabad/Calcutta: no free public marketing course pages were found to link, so none are cited.
- HBS Working Knowledge milkshake article: author attribution differs between secondary sources; we link the page only.
- The Bain 5% → 25%+ figure is specific to financial services; the lesson says so and the quiz tests it.
- Word of mouth as Lijjat's main growth driver is widely reported but not measured, so it is marked `approx`.
- Charm pricing (₹299) research is mixed; the lesson tells owners to test rather than assume.

## Not done / follow-ups

- Brand Playbooks library (`src/lib/playbook-library.ts`) wasn't on this branch's base. Examples reuse those brands
  and sources by name (`example.playbookBrand`), and the coach's live context uses the lesson examples. After merging
  both branches, the coach could also load the full library.
- Live mode (Claude) was type-checked but not run against the API (no key in this environment).
- In mock mode, the existing campaign planner suggests spice-themed ideas even for a bakery. That is pre-existing mock
  behaviour in the intel module, not part of this feature.
