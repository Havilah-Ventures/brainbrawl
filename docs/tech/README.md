# BrainBrawl Technical Plan

| | |
|---|---|
| Status | **Step 1 (architecture and repo) for review.** Step 2 (data and game flow) and step 3 (security, testing and delivery) follow. The whole plan then goes for approval; Phase 0 starts only after that |
| Scope | Phase 0 (foundation) and Phase 1 (Classic Brawl) from [`strategy.md`](../strategy.md) |
| Binding inputs | The [ADRs](../adr/README.md) and the approved [design guide](../design/design-guide.md). Where this plan and an ADR disagree, the ADR wins and this plan is wrong |
| Last updated | 2026-12-17 |

## Documents

| # | Document | Covers | Step |
|---|---|---|---|
| 1 | [Repository structure](01-repo-structure.md) | Folder tree, packages, import rules, where each kind of code lives | 1 |
| 2 | [Tooling and CI](02-tooling-and-ci.md) | pnpm, Turborepo, TypeScript, linting, tests, scripts, GitHub Actions, dependency hygiene | 1 |
| 3 | [Environments and secrets](03-environments-and-secrets.md) | Local, CI and production; every variable and secret and where it lives; release flow | 1 |
| 4 | Data model | Tables, constraints, indexes, the question bank format, `game_events` | 2 |
| 5 | Game flow | State machine, pacing, who advances the game, engine API, contracts, realtime messages, sequence diagrams | 2 |
| 6 | Security model | RLS matrix, RPC list, answer-key protection, rate limits, nickname filter, retention, threat model | 3 |
| 7 | Testing and delivery | Test plan by layer, observability, cost check, Phase 0 and Phase 1 milestones as PRs | 3 |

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
| P7 | The server holds one privileged credential, the Supabase secret key, used only to persist engine results | [03](03-environments-and-secrets.md#variables-and-secrets) |

## Open questions for the owner

| # | Question | Why it matters |
|---|---|---|
| Q1 | **The GitHub repo is public.** CLAUDE.md and the strategy say private. Keep it public or make it private? | It decides branch protection, secret scanning and CI minutes on the free plan. See [02](02-tooling-and-ci.md#github-plan-and-repo-visibility) |
| Q2 | Install Docker Desktop for local Supabase (Phase 0) | The Supabase CLI runs Postgres, Auth and Realtime in Docker. Docker Desktop is free for personal use and small businesses, but it is a new install |
