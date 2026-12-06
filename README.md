# MarketSaathi

> **Now building: Autopilot**, an AI agent that runs a small business's marketing. Architecture, module ownership and rules: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Phase 1 (built)

An all-in-one marketing guide for first-time sellers: onboarding → brand profile → brand kit →
setup guides → 30-day content calendar → brand playbooks, with a credits system.

## Run it

```powershell
npm install
npm run dev
```

Open http://localhost:3000. It runs in **mock AI mode** by default: free sample answers, no API key needed.

## Switch on real AI (Claude)

1. Copy `.env.example` to `.env.local`
2. Set `AI_MODE=live` and `ANTHROPIC_API_KEY=...` (Anthropic Console, prepaid credits)
3. Restart `npm run dev`

Routine tasks use `claude-haiku-5-5`, strategy tasks use `claude-sonnet-5-5` (change in `.env.local`).

## How it's organised

| Where | What |
|---|---|
| `src/lib/ai/provider.ts` | Picks mock or live Claude |
| `src/lib/ai/mock.ts` / `claude.ts` | The two AI providers (same output shapes, see `schemas.ts`) |
| `src/lib/credits.ts` | Gatekeeper: reserve credits → run AI → refund on failure |
| `src/lib/plans.ts` | Plan prices, monthly credits and cost per action |
| `src/lib/db/` | Postgres (PGlite locally, `DATABASE_URL` in production); see `docs/SCALE.md` |
| `src/lib/festivals.ts` | Festival radar dates (`verify: true` = lunar date, confirm yearly) |
| `src/app/actions.ts` | All server actions (onboarding, generate, test payments) |
| `src/app/(app)/…` | Dashboard, Brand Kit, Guides, Calendar, Playbooks, Credits pages |

## Before launch (not done yet)

- Real login (Supabase Auth) instead of the demo cookie
- Hosted Postgres (`DATABASE_URL`) + object storage (`STORAGE_DRIVER=s3`) + a separate `npm run worker`
- Razorpay checkout + webhook in place of the test-payment buttons
- Limit free sign-ups per person (onboarding is free and calls the AI in live mode)
- Live playbook research with web search + sources
