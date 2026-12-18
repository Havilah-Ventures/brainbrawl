# BrainBrawl Technical Plan

| | |
|---|---|
| Status | Steps 1 and 2 committed. **Step 3 (security, testing and delivery) for review.** Then the whole plan goes for approval; Phase 0 starts only after that |
| Scope | Phase 0 (foundation) and Phase 1 (Classic Brawl) from [`strategy.md`](../strategy.md) |
| Binding inputs | The [ADRs](../adr/README.md) and the approved [design guide](../design/design-guide.md). Where this plan and an ADR disagree, the ADR wins and this plan is wrong |
| Last updated | 2026-12-17 |

## Documents

| # | Document | Covers | Step |
|---|---|---|---|
| 1 | [Repository structure](01-repo-structure.md) | Folder tree, packages, import rules, where each kind of code lives | 1 |
| 2 | [Tooling and CI](02-tooling-and-ci.md) | pnpm, Turborepo, TypeScript, linting, tests, scripts, GitHub Actions, dependency hygiene | 1 |
| 3 | [Environments and secrets](03-environments-and-secrets.md) | Local, CI and production; every variable and secret and where it lives; release flow | 1 |
| 4 | [Data model](04-data-model.md) | Tables, constraints, indexes, the question bank format, `game_events` | 2 |
| 5 | [Game flow](05-game-flow.md) | State machine, pacing, who advances the game, engine API, contracts, realtime messages, sequence diagrams | 2 |
| 6 | [Security model](06-security-model.md) | RLS matrix, RPC list, answer-key protection, rate limits, nickname filter, retention, threat model | 3 |
| 7 | [Testing and delivery](07-testing-and-delivery.md) | Test plan by layer, observability, cost check, Phase 0 and Phase 1 milestones as PRs | 3 |

## Decisions made in this plan

Choices below ADR level: they follow from the ADRs and can change through a normal PR. Anything that would contradict an ADR gets a new ADR instead.

| # | Decision | Where |
|---|---|---|
| P1 | Internal packages ship TypeScript source; no build step for `contracts` or `game-engine` | [01](01-repo-structure.md#packages) |
| P2 | One room route (`/r/[code]`). The screen is a function of the room snapshot, not of the URL | [01](01-repo-structure.md#web-app-appsweb) |
| P3 | Engine purity is enforced three ways: its `tsconfig` has no DOM or Node types, lint bans clocks and randomness, and its `package.json` allows only `contracts` | [02](02-tooling-and-ci.md#enforcing-the-architecture) |
| P4 | Database tests use pgTAP through `supabase test db` | [02](02-tooling-and-ci.md#tests) |
| P5 | `tokens.json` stays the single design source; the app's CSS and avatar files are generated from it and CI fails on drift | [02](02-tooling-and-ci.md#design-tokens-in-the-app) |
| P6 | Production releases go through one GitHub Actions workflow: migrations first, then the Vercel deploy. No Vercel preview deployments | [03](03-environments-and-secrets.md#release-flow) |
| P7 | Every database write goes through the server with the Supabase secret key and the verified user id; players call only three read functions | [03](03-environments-and-secrets.md#variables-and-secrets) |
| P8 | Every timed beat is a timestamp set by the close transaction. The only server decisions are *start a game* and *close a round*; any phone can trigger a close | [05](05-game-flow.md#who-moves-the-game-forward) |
| P9 | "Open" is never stored: a round is open while `revealed_at ≤ now() ≤ ends_at + grace`. The question text is served only from `revealed_at` | [04](04-data-model.md#rounds), [05](05-game-flow.md#question-delivery) |
| P10 | Presence drives the UI; a 15 s heartbeat (`last_seen_at`) is what server rules trust for "connected" | [05](05-game-flow.md#presence-and-connection) |
| P11 | Answer options are shuffled per round from the game seed, so the right answer isn't always in the same slot | [04](04-data-model.md#rounds) |
| P12 | Nicknames and Brawlers are unique among a room's active players, enforced by partial unique indexes | [04](04-data-model.md#room_players) |
| P13 | Anonymous totals roll up nightly into `metrics_daily`, so success metrics outlive the 30-day data deletion | [04](04-data-model.md#metrics_daily) |
| P14 | Pacing and award thresholds complete `classic@v1` before it is first published | [05](05-game-flow.md#classicv1-completed) |
| P15 | Default deny: tables have RLS on with no player policies, and default privileges are revoked, so a new table is never exposed by accident | [06](06-security-model.md#tables) |
| P16 | Rate limits live in Postgres and key IPs by HMAC, so there's no new service and no stored IP address | [06](06-security-model.md#rate-limits) |
| P17 | Anonymous sign-in happens on create or join, not on the Home screen | [06](06-security-model.md#identity) |
| P18 | Phase 0 in 5 milestones and Phase 1 in 9; no new monthly cost | [07](07-testing-and-delivery.md#milestones) |

## Owner questions

| # | Question | Answer |
|---|---|---|
| Q1 | The GitHub repo is public, but the docs said private. Which? | **Public for now** (2026-12-17), recorded in [ADR-0014](../adr/0014-public-repository-for-now.md). See [02](02-tooling-and-ci.md#github-plan-and-repo-visibility) |
| Q2 | Docker Desktop for local Supabase? | **Approved** (2026-12-17). Already installed (engine 26.1, WSL 2) and checked working |
| Q3 | The bank is planned at about 100 questions over 8 categories, about 12 each. With General Knowledge as the only default category, a room repeats questions from its second game, and rematches are the success metric. Grow the bank before the first family test? | **About 200** (2026-12-17), with about 60 in General Knowledge, before the first family test. Strategy updated |
