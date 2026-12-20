# BrainBrawl — Product & Technical Strategy

> **Think Fast. Play Smart. Beat Your People.**

| | |
|---|---|
| Status | Approved direction. Design and the detailed technical plan still need approval before implementation |
| Last updated | 2026-12-17 |
| Decisions | [`docs/adr/`](adr/README.md) |

---

## 1. What we are building

BrainBrawl is a multiplayer trivia **party game** for families and friends. One person creates a room and shares a six-character code. The host signs in once; everyone else joins from their own phone with no install and no account, and plays a fast, timed, game-show-style match.

> "I'm bored. Let's start a BrainBrawl. Everybody grab your phone."

**Long-term vision:** a social trivia platform with themed arenas, game modes, personalized avatars, an AI question engine that learns what players enjoy, and eventually native apps and a 3D arena (the "Trivia Nexus" vision).

**First release goal:** a Classic Brawl match that people **voluntarily ask to play again**.

## 2. Guiding principles

1. **Fun beats infrastructure.** Every early decision serves the first playable match. We build only what the current phase needs.
2. **Architect for the long run, build for now.** Boundaries (engine, contracts, data model) are designed for the full vision. Their implementations stay minimal until a feature needs more.
3. **The server is authoritative.** The browser never decides timing, correctness or scores.
4. **One source of truth per concern.** Rules live in the game engine, durable state in Postgres, and delivery in Realtime. Nothing is implemented twice.
5. **AI improves the game but is never part of live gameplay.** Questions are generated, verified and human-approved ahead of time.
6. **Safe by default for families.** Collect minimal data, filter nicknames, no child accounts, no public profiles.
7. **Spend discipline.** $40/month total tooling budget, including Claude Pro. No new paid service without approval.
8. **Industry-standard workflow.** PR-based work, CI checks, tests on game rules, ADRs for decisions, and migrations in git.

## 3. Phased roadmap

| Phase | Name | Scope | Exit criterion |
|---|---|---|---|
| **0** | Product foundation | Repo protections ([ADR-0014](adr/0014-public-repository-for-now.md)), monorepo skeleton, Next.js, Supabase (local + hosted), design system, game-engine package with tests, basic CI | App runs locally and in CI. Design approved |
| **1** | **Classic Brawl** *(highest priority)* | Room codes, host accounts (13+, [ADR-0015](adr/0015-host-accounts.md)), guest join, lobby with presence, 2–30 players ([ADR-0018](adr/0018-larger-rooms-and-more-brawlers.md)), 36 preset avatars, synchronized timed questions, server scoring, live leaderboard, podium, awards, rematch, about 200 curated questions (about 60 in General Knowledge), Maths and Words categories ([ADR-0016](adr/0016-school-subject-categories.md)), How to play | 4–8 real people complete a game on their own phones and ask for a rematch |
| **2** | AI question engine | OpenAI generation, grounded verification, dedupe, moderation, mandatory human approval | A reviewed, sourced question bank grows without hand-writing |
| **3** | Identity & personalization | Player accounts (guest-to-account upgrade), game history, avatar builder, photo uploads (with full privacy/consent design) | Returning players keep their identity and stats |
| **4** | Modes & arenas | Chaos Mode, Family Face-Off, Daily Brawl, Category Wars, extra arenas, spectators | Measurable lift in repeat play |
| **5** | Commercial expansion | Monetization, native mobile app, dedicated room servers if needed, 3D arena | Sustainable revenue |

Phases are milestones, not calendar dates. The quality bar (RLS, server authority, tests, polished design) means Phase 1 takes longer than a weekend.

## 4. Product scope: Phase 1 (Classic Brawl)

**In scope:**
- Home: Create game, Join game, How to play
- Host accounts: email one-time code, hosts 13+ (or the country's higher age of digital consent), players stay guests ([ADR-0015](adr/0015-host-accounts.md))
- Setup: categories (mixable), difficulty, question count, time per question, family-friendly toggle
- Six-character room codes and QR join
- Guest entry: nickname (filtered) and preset avatar
- Waiting room with live presence; host can remove players; host starts
- 10 questions by default, 20 s each, four options, answer locking, "X of Y answered" indicator
- Server-side scoring with speed bonus and streaks ([ADR-0005](adr/0005-scoring-ruleset.md))
- Round reveal with score animation and live leaderboard
- Final podium, awards (Brainiac, Speed Demon, Comeback King, Unlucky Genius), rematch, shareable result card
- Late-join and reconnect handling
- 11 live categories: General Knowledge, Sports, Music, Movies & TV, Science, Tech & Innovation, Geography, History, Civics & World, Faith & Beliefs, Fun & Weird ([ADR-0017](adr/0017-faith-civics-tech-categories.md)); Maths and Words are designed but paused ([ADR-0016](adr/0016-school-subject-categories.md))

**Out of scope until a later phase:** player accounts, photo uploads, avatar builder, AI generation, extra modes and arenas, spectators, chat, matchmaking, payments, native apps, 3D.

## 5. Architecture overview

```
 Phones / browsers (PWA)
   │  reads + realtime (supabase-js, RLS)       ▲ broadcast (private room channels)
   ▼                                            │
 apps/web (Next.js, Vercel)                     │
   ├─ UI (React, Tailwind, shadcn/ui)           │
   └─ server actions ── packages/game-engine    │   (pure TS rules: state machine, scoring)
            │            packages/contracts     │   (Zod schemas shared client/server)
            ▼                                   │
 Supabase Postgres ─────────────────────────────┘
   tables + RLS · RPC functions (validation, locking, atomic writes) · realtime.send
   append-only game_events · pg_cron (cleanup only)
```

Key decisions:
- **Monorepo, lean package set**: [ADR-0002](adr/0002-monorepo-lean-packages.md)
- **Stack**: [ADR-0003](adr/0003-technology-stack.md)
- **Who owns game state**: engine for rules, Postgres for state and locking, Realtime for delivery: [ADR-0004](adr/0004-game-authority-boundary.md)
- **Room server deferred**, with a documented upgrade path: [ADR-0012](adr/0012-defer-dedicated-room-server.md)

### Future provisions (designed in, not built)
| Future need | Provision made now |
|---|---|
| Native app | Engine and contracts are framework-free packages that Expo can reuse |
| Continuous live clock / 3D arena | Engine is infrastructure-free, so it can move into a per-room server ([ADR-0012](adr/0012-defer-dedicated-room-server.md)) |
| Accounts | Every guest has a real anonymous auth identity that can be upgraded ([ADR-0006](adr/0006-guest-identity.md)) |
| Custom avatars and uploads | Avatar data model already supports preset, builder and upload ([ADR-0008](adr/0008-avatar-model.md)) |
| New modes | Scoring is a versioned, data-driven ruleset ([ADR-0005](adr/0005-scoring-ruleset.md)) |
| Arenas | Visual theme is a config, not code ([ADR-0010](adr/0010-visual-identity-and-assets.md)) |
| Analytics, replays, difficulty learning | Append-only `game_events` log from day one |
| AI questions | Question schema already carries source, explanation and review status ([ADR-0007](adr/0007-ai-question-pipeline.md)) |

## 6. AI strategy

- Provider: **OpenAI**, behind a thin adapter.
- Offline pipeline: **generate → grounded verify → dedupe → moderate → human approve → publish → learn**.
- Each question stores an explanation, a source URL and the exact supporting quote, model and prompt version, and review status.
- Human approval stays mandatory until measured accuracy justifies otherwise.
- Model choice is benchmarked on our own evaluation set at implementation time, and costs are checked against OpenAI's official pricing then.
- Details: [ADR-0007](adr/0007-ai-question-pipeline.md).

## 7. Safety, privacy & children

- Players under 13 join **as guests only**: nickname plus preset avatar.
- Hosts sign in with an email from age 13 (or the country's higher age of digital consent); hosts under 18 can't turn off family-friendly. Players never need an account ([ADR-0015](adr/0015-host-accounts.md)).
- No child accounts, no photo uploads, no public profiles or player search in the MVP.
- Nickname profanity/abuse filter, and the host can remove players.
- Anonymous users and their room data are deleted after 30 days.
- A privacy policy is required before any public launch.
- Details: [ADR-0009](adr/0009-children-and-privacy.md).

## 8. Cost policy

Total: **$40/month, including Claude Pro.** ([ADR-0011](adr/0011-cost-policy.md))

| Service | Approach |
|---|---|
| Claude Pro (Claude Code) | Existing subscription, ~$20 |
| OpenAI API | Pay-as-you-go, prepaid credits, auto-recharge **off**, ≤ $10/month |
| Supabase | Free tier (note: inactive projects pause) |
| Vercel | Hobby tier (note: **non-commercial use only**, so going commercial means Pro ≈ $20/month. Revisit before monetizing) |
| Sentry | Free tier, added before the first family test |
| PostHog | Deferred |
| Cursor | Cancelled |

## 9. Engineering standards

- Strict TypeScript; business logic kept out of UI components; Zod validation on every server input.
- Supabase RLS on every table; the service-role key and API secrets never reach the browser.
- Schema changes only through SQL migrations in git.
- Work goes through PRs to a protected `main`. CI runs type-check, lint, unit tests and one end-to-end test with a host and several players.
- Game engine and scoring: tests written **before** UI integration.
- Accessibility basics from day one: semantic HTML, focus states, contrast, and respecting reduced-motion settings.
- After every milestone: run the app, type-check, lint, test, fix, and report.
- Details: [ADR-0013](adr/0013-quality-gates-and-observability.md).

## 10. Success metrics (hypotheses)

| Metric | Initial target |
|---|---|
| Games completed / started | 80%+ |
| Players per room | 4+ |
| Average game duration | 10–15 min |
| Players returning within 7 days | 25%+ |
| Rematch rate | 30%+ |

The question that matters: **do people come back and play again without being asked?**

## 11. Open items

- The repo lives under the `Havilah-Ventures` GitHub org, while the brief says BrainBrawl should be a standalone brand. Fine for now; revisit if the product spins out.
- Vercel Hobby non-commercial terms: re-check before any monetization.
- OpenAI model selection and pricing: decide by benchmark in Phase 2.

## 12. Next steps

1. Screen-by-screen design guide and mockups for approval.
2. Detailed technical plan: folder structure, database schema, state machine, security model.
3. Phase 0 implementation, **only after both are approved**.
