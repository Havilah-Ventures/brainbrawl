# Quiz Crown: product and technical strategy

> **Know more. Win the crown.**

| | |
|---|---|
| Status | Approved direction, being revised for Quiz Crown ([ADR-0022](adr/0022-rename-to-quiz-crown.md), [ADR-0023](adr/0023-daily-first-strategy.md)) |
| Last updated | 2026-12-21 |
| Formerly | Quiz Crown (the name is taken) |
| Decisions | [`docs/adr/`](adr/README.md) |

---

## 1. What we are building

**Quiz Crown is the daily trivia game the whole world plays, and the party game your friends join in ten seconds.**

- **Every day,** everyone on Earth plays the same 7-question Daily, keeps a streak, sees how rare their knowledge is ("Only 18% got this") and shares a spoiler-free result ([ADR-0024](adr/0024-daily-challenge.md)).
- **Any time,** a host opens a room and up to 30 people join from their phones with a code: no app, no sign-up, a fast game-show match.
- **For anyone, anywhere.** Content, language and fairness work for a room on any continent, never for one country by default.

**The bet:** curiosity drives retention. Every question should leave players wanting to know more and wanting to come back tomorrow.

**The standard:** world-class. Every feature is benchmarked against the best game that does something similar (Wordle, Duolingo, Kahoot, Jackbox, Trivia Crack) and must beat it on the moment it's built for.

### Product pillars
Every feature serves at least one ([ADR-0023](adr/0023-daily-first-strategy.md)):
1. **Daily habit:** a reason to open the game every day, alone.
2. **Instant party:** a room anyone can join in seconds.
3. **Curiosity:** surprising facts, world statistics, "go deeper" moments.
4. **Fair for the world:** questions, units and language that work for any room on Earth.
5. **Crown-worthy polish:** a premium game show, never a web form.

### Non-goals
- No cash prizes, wagering or real-money rewards.
- No pay-to-win.
- No mandatory player accounts.
- No personal data from players beyond what an optional account needs.

## 2. Guiding principles

1. **Evidence before expansion.** Each phase has a gate. The next phase's big work starts only when the data says so.
2. **Architect for the long run, build for now.** Boundaries (engine, contracts, data model) are designed for the full vision; implementations stay minimal until a feature needs more.
3. **The server is authoritative.** The browser never decides timing, correctness or scores.
4. **One source of truth per concern.** Rules live in the game engine, durable state in Postgres, and delivery in Realtime.
5. **AI helps make content but is never part of live gameplay.** Humans approve every question.
6. **Safe by default for families.** Minimal data, filtered nicknames, no public profiles; players are guests.
7. **Spend discipline.** $40/month until revenue or investment changes it. No new paid service without approval.
8. **Industry-standard workflow.** PRs, CI, tests on every rule, ADRs for decisions, migrations in git.

<a id="3-phased-roadmap"></a>

## 3. Roadmap

Four phases, two gates. The full table is in [ADR-0023](adr/0023-daily-first-strategy.md). Every feature, its benchmark and its phase are listed in [`docs/product/feature-specs.md`](product/feature-specs.md); the Phase A bug list is in [`docs/product/phase-a.md`](product/phase-a.md).

| Phase | Scope | Gate |
|---|---|---|
| **A · Fix and rebrand** | Playtest bug fixes, link previews, the Quiz Crown rename, analytics events, mailing list | A clean playtest on phone and desktop |
| **B · Daily and world stats** | Daily challenge, world answer stats, calibrated difficulty, streaks, share grid, content standard | **Habit proven:** players return the next day without reminders |
| **C · Curiosity and reach** | Go deeper and fact collection, challenge links, knowledge profile, host accounts, Crews, translation layer | Shares bring new players; Daily players host rooms |
| **D · Monetise** | TV / big-screen mode, Pro plan, first new languages | **Ready to raise:** real retention and first paying hosts |
| **Later** | Creator and AI packs, modes and power-ups, schools and events, Maths and Words | |

What's already built (Phase 1) is the foundation every phase stands on: rooms of 2–30, 36 avatars, server-timed questions, `classic@v1` scoring, live leaderboard, podium, awards, rematch, reconnect and late join, sound styles, 11 categories and 1,303 questions.

<a id="4-product-scope-phase-1-classic-brawl"></a>

## 4. Current scope: Phases A and B

**In scope now:**
- The playtest fixes: link previews, award cards, the first leaderboard, a 1–2 player podium, rematch before feedback, home-screen icons.
- The rename to Quiz Crown ([ADR-0022](adr/0022-rename-to-quiz-crown.md)).
- The opt-in mailing list ([ADR-0019](adr/0019-tester-mailing-list.md)).
- Analytics events and world answer stats ([ADR-0025](adr/0025-answer-stats-and-analytics.md)).
- The content standard and an audit of the bank ([ADR-0026](adr/0026-content-standard.md)).
- The Daily challenge ([ADR-0024](adr/0024-daily-challenge.md)).
- Solo play beside the Daily, a room of one ([ADR-0031](adr/0031-solo-play.md)).
- The translation layer, English only ([ADR-0027](adr/0027-translation-layer.md)).

**Out of scope until their phase, each with its own ADR first:** optional player accounts, payments and Pro, ads, TV mode, uploads, creator and AI packs, power-ups, chat, matchmaking with strangers, native apps, 3D.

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

## 10. Success metrics

Built in from the first Daily ([ADR-0025](adr/0025-answer-stats-and-analytics.md)). These are the numbers investors and buyers ask for.

| Metric | Why it matters |
|---|---|
| Next-day, day-7 and day-30 return, without reminders | The habit. The Phase B gate |
| Median streak; share of players on 7+ days | Depth of the habit |
| New players per live game and per shared Daily | Growth built into the game |
| Daily players who later join or host a room | Solo feeds the party |
| Repeat hosts who upgrade to Pro | Revenue (Phase D) |
| Question health: correct rate, flags, times played | The content moat |

Room health stays tracked too: games finished ÷ started (Playtest 1: 100%), and rooms that rematch (Playtest 1: 54%).

## 11. Open decisions (the owner decides)

- Trademark, app-store and handle checks, then the domain (`quizcrown.gg` was free on 2026-12-20; paid, so asked first).
- Whether avatars stay "Avatars", become "Crowners", or are simply avatars.
- The free-tier player cap and Pro prices by region.
- Sign-in providers for optional accounts.
- Which community to win first: teachers, pub-quiz and event hosts, remote teams, or streamers.
- Fundraising: amount, terms and runway.
- Vercel Hobby is non-commercial: move to Pro before any revenue.

## 12. Next steps

1. Approve ADR-0022 to ADR-0027.
2. Phase A, as small PRs: bug fixes and link previews, then the mailing list, then analytics events, then the rename once the name checks pass.
3. The Daily: design-guide section for the four screens first, then the engine (`daily@v1`), schema, and screens.
