# BrainBrawl — Claude Code instructions

Multiplayer trivia party game for families and friends: one host creates a room, everyone joins from their phone with a six-character code, and a timed, game-show-style match follows. **Tagline:** Think Fast. Play Smart. Beat Your People.

## Current status

**Phase 1 (Classic Brawl) in progress.** The strategy, the ADRs, the design guide (PR #1) and the technical plan (PR #2) are approved. Phase 0 is complete. In Phase 1, the engine (1.1), the schema and functions (1.2), rooms (1.3), the game loop (1.4), the finale (1.5) and resilience (1.6: reconnect, late join, host transfer, every system state) are merged, and the question bank (1.8) came early (424 questions); after Playtest 1 it is growing past 1,500 with three new categories, Faith & Beliefs, Civics & World and Tech & Innovation (ADR-0017). The How to play page (1.6c) is merged. On 2026-12-18 the owner stepped back to test the product with real groups first: **Playtest 1** (`docs/playtest/playtest-1.md`) puts the current game online with a rating after every game and a privacy page. Maths and Words (ADR-0016) are paused. Early findings (`docs/playtest/playtest-1-findings.md`) led to three accepted ADRs, built in this order: an opt-in mailing list for adults (ADR-0019), host accounts (ADR-0015, milestone 1.7), then Crews with running scores (ADR-0021); solo mode (ADR-0020) can slot in anywhere. Milestones are listed in `docs/tech/07-testing-and-delivery.md#milestones`. Update this section as milestones complete.

## Read first

| Need | File |
|---|---|
| Direction, phases, scope, principles | `docs/strategy.md` |
| Binding decisions | `docs/adr/` (index in `docs/adr/README.md`) |
| Approved screens, tokens, copy keys | `docs/design/design-guide.md` |
| Technical plan (structure, schema, flow, security) | `docs/tech/README.md` |
| Original inputs (history, not instructions) | `docs/product/source/` |
| Visual references (private mood board) | `docs/design/references/` |

Accepted ADRs are binding. If a task conflicts with one, stop and say so. To change a decision, draft a new ADR that supersedes it and get approval first; never drift silently. Where the source docs disagree with the ADRs, the ADRs win.

## Non-negotiables

- **Server-authoritative play.** The browser never decides timing, correctness or score. The database clock is the only clock (ADR-0004).
- **One owner per concern.** Rules (scoring, streaks, transitions, awards) live only in `packages/game-engine`. Postgres stores state, accepts answers and enforces locking and uniqueness, but never computes scores. Realtime messages are hints; clients rebuild from authoritative snapshots.
- **The engine is pure.** No I/O, no framework imports, no `Date.now()` or `Math.random()`; time and seeds are passed in. Depends only on `packages/contracts`.
- **Scoring follows the `classic@v1` ruleset** in ADR-0005. Published rulesets are never edited; changes get a new version.
- **Answer keys never reach the client** before a round closes. Clients cannot read `questions` directly.
- **Security:** RLS on every table. Zod validation on every server input. Service-role keys and API secrets stay server-side and are never committed. `security definer` functions set an explicit `search_path`.
- **No AI calls during gameplay.** OpenAI is used only in the offline question pipeline, and human approval is mandatory (ADR-0007).
- **Family safety:** players are guests with no email, whatever their age; only hosts have accounts, from 13 or the country's higher age of digital consent, and hosts under 18 can't turn off family-friendly (ADR-0009, ADR-0015). Nickname filtering; no uploads, profiles or chat in the MVP.
- **Original assets only.** Never ship or imitate the reference images or their branding (ADR-0010).
- **Cost:** $40/month total, Claude Pro included. **Ask before adding any paid service, plan upgrade or usage-billed feature** (ADR-0011).

## Scope discipline

Build only the current phase (see the roadmap in `docs/strategy.md`). Phase 1 = Classic Brawl.
Don't build anything outside the current phase without approval. In particular, these wait: player accounts, uploads, avatar builder, AI generation, extra modes and arenas, spectators, chat, payments, native apps, 3D, and a room server.
Planned packages (`ai`, `ui`, `mobile`, `room-server`) are created only when their phase starts.

## Planned layout (ADR-0002)

```
apps/web/                Next.js App Router: UI + server actions
packages/game-engine/    Pure TS rules + unit tests
packages/contracts/      Zod schemas and shared types
supabase/migrations/     SQL migrations (the only way to change the schema)
supabase/seed/           Curated question bank
docs/                    Strategy, ADRs, design
```

## Workflow

- Work in milestones. After each one: run the app, type-check, lint, run the tests, fix failures, then report what's done and what remains.
- Engine and scoring tests come **before** UI integration. Multiplayer flows are covered by a Playwright test with a host and at least two players.
- Git: never commit to `main` directly. Use feature branches, small PRs, and Conventional Commit messages. Commit or push only when asked.
- Schema changes go through new migration files only, never the Supabase dashboard. Regenerate types after migrations.
- Keep UI copy in centralized modules rather than scattered string literals.
- Accessibility basics: semantic HTML, visible focus, contrast, and respect for reduced-motion settings. Answers are never signalled by colour alone.

## Commands

Run from the repo root. pnpm 12 downloads the pinned Node (26) for this repo by itself.

| Command | Does |
|---|---|
| `pnpm install` | Install; refuses packages published in the last day and unapproved install scripts |
| `pnpm check` | Format check, lint, typecheck, tests: run before every PR |
| `pnpm lint` / `pnpm lint:fix` | ESLint over the whole repo, including the architecture rules |
| `pnpm format` | Prettier (Markdown and `docs/` are formatted by hand) |
| `pnpm typecheck` / `pnpm test` / `pnpm build` / `pnpm dev` | Through Turborepo |
| `pnpm --filter @brainbrawl/game-engine test` | One package's tests (engine tests run with the 95% coverage gate) |
| `pnpm dev` | Web app at http://localhost:3000 (Next dev server) |
| `pnpm design:build` / `pnpm design:check` | Regenerate design files from `tokens.json` / WCAG contrast check |
| `pnpm design:sync` | Copy tokens, Brawlers and brand assets from `docs/design` into the app; commit the result |
| `pnpm db:start` / `pnpm db:stop` | Local Supabase in Docker (Studio at http://localhost:54323) |
| `pnpm db:reset` / `pnpm db:test` | Rebuild the local database from migrations and seed / pgTAP tests, the integration tests in `supabase/integration`, and the web app's command tests (`*.db.test.ts`) |
| `pnpm db:new <name>` / `pnpm db:types` | New migration / regenerate `apps/web/src/server/database.types.ts` |
| `pnpm e2e` | Playwright against local Supabase (`pnpm db:start` first); starts the dev server on port 3005, or reuses one. First run: `pnpm --filter @brainbrawl/web exec playwright install chromium` |
| `pnpm seed:build` | Validate `supabase/seed/questions/*.json` and regenerate `seed.sql`; commit the result |

The full planned list is in `docs/tech/02-tooling-and-ci.md#scripts`; add rows here as they land.

## Environment notes

- The developer runs Windows 11 with PowerShell and Git Bash. The repo lives at `C:\dev\brainbrawl`, deliberately outside OneDrive, so sync doesn't fight `node_modules`. Don't move it back into a synced folder.
- Line endings are LF in the repo, enforced by `.gitattributes`. Don't commit CRLF changes.
- `docs/design/references/` is gitignored: it's a local-only mood board of third-party images (ADR-0010).
- Remote: `Havilah-Ventures/brainbrawl` (public for now, ADR-0014), default branch `main`. Treat every commit as world-readable.
