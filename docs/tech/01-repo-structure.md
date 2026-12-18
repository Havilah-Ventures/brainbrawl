# 1. Repository structure

Implements [ADR-0002](../adr/0002-monorepo-lean-packages.md): pnpm workspaces and Turborepo, with only what Phase 1 needs.

## Tree

```
brainbrawl/
├─ apps/
│  └─ web/                         Next.js App Router: UI, server actions          (@brainbrawl/web)
├─ packages/
│  ├─ contracts/                   Zod schemas + inferred types                     (@brainbrawl/contracts)
│  └─ game-engine/                 Pure rules: state machine, scoring, awards       (@brainbrawl/game-engine)
├─ supabase/
│  ├─ config.toml                  Local stack config (auth, realtime, ports)
│  ├─ migrations/                  Timestamped SQL: the only way to change the schema
│  ├─ seed/                        Curated question bank + seed loader
│  └─ tests/                       pgTAP tests: RPCs and RLS
├─ docs/                           Strategy, ADRs, design guide, this plan
├─ .github/
│  ├─ workflows/                   ci.yml, release.yml
│  └─ dependabot.yml
├─ package.json                    Root scripts only; no runtime dependencies
├─ pnpm-workspace.yaml
├─ turbo.json
├─ tsconfig.base.json              Shared strict settings
├─ eslint.config.mjs               Flat config, including the architecture rules
├─ .prettierrc.json  .editorconfig  .nvmrc  .gitattributes  .gitignore
└─ CLAUDE.md
```

Not created until their phase starts: `packages/ai` (Phase 2), `packages/ui` (when a second app exists), `apps/mobile` (Phase 5), `apps/room-server` ([ADR-0012](../adr/0012-defer-dedicated-room-server.md)).

## Dependency rules

```
apps/web ──────────► packages/game-engine ──► packages/contracts ──► zod
    │                                              ▲
    └──────────────────────────────────────────────┘
```

| Package | May import | Must never import |
|---|---|---|
| `contracts` | `zod` | Anything else in the repo; React, Next, Supabase |
| `game-engine` | `contracts` (types and constants) | Any I/O, framework, clock or randomness. No `zod` at runtime: inputs arrive already validated |
| `apps/web` | Both packages, Next, React, Supabase, Sentry | Nothing imports `apps/web` |

How each rule is enforced: [Tooling, Enforcing the architecture](02-tooling-and-ci.md#enforcing-the-architecture).

## Packages

**Internal packages are TypeScript source, with no build step (P1).** Each `package.json` points `exports` at `src/index.ts`, and Next compiles them through `transpilePackages`. Vitest and `tsc` read the source directly. This removes a build-and-watch step and keeps "go to definition" pointing at real code. If `apps/mobile` or a room server ever needs compiled output, a build step is added then.

### `packages/contracts`

The shared vocabulary between browser, server and engine. Schemas first; types are inferred with `z.infer`, never written twice.

```
src/
├─ ids.ts            Branded ids (RoomId, PlayerId, RoundId…) and the room code schema
├─ ruleset.ts        Ruleset schema: time-limit options, grace, points, pacing beats
├─ room.ts           Room settings, player, avatar id (the 24 Brawler ids, generated)
├─ game.ts           Game, round, answer and result shapes
├─ actions.ts        Input schema for every server action (create room, join, answer, advance…)
├─ events.ts         Realtime broadcast messages (discriminated union, versioned)
├─ snapshot.ts       The authoritative room snapshot that every screen renders from
├─ copy-keys.ts      Error and system codes that map to copy keys (no strings)
└─ index.ts
```

Contents are specified in step 2 (game flow).

### `packages/game-engine`

```
src/
├─ rulesets/
│  └─ classic-v1.ts  Frozen ruleset object. Published rulesets are never edited (ADR-0005)
├─ machine.ts        Room and game state machine: (state, event, now) → next state + effects
├─ scoring.ts        classic@v1 formula: t, speed, streak, total
├─ round.ts          Close a round: answers + key → results
├─ ranking.ts        Standings, ties, rank changes
├─ awards.ts         End-of-game awards (rules from design guide §14)
├─ moments.ts        One leaderboard moment per round
├─ questions.ts      Seeded question selection (seed passed in)
└─ index.ts          Public API only
test/                Table-driven and property-based tests, one file per module
```

Every exported function takes time and seeds as arguments and returns data. Nothing in the engine reads a clock, a database or the network.

## Web app (`apps/web`)

```
apps/web/
├─ src/
│  ├─ app/                       Routes only: thin files that compose features
│  │  ├─ layout.tsx              Fonts, theme, providers
│  │  ├─ page.tsx                1 Home
│  │  ├─ join/[[...code]]/       2 Join (a QR link pre-fills the code), 3 Player setup
│  │  ├─ host/                   4 Host setup
│  │  ├─ r/[code]/               5–13 The room: lobby, game, finale
│  │  ├─ privacy/  terms/        Required before any public launch (ADR-0009)
│  │  ├─ api/health/route.ts     Smoke check for releases: app up, database reachable
│  │  ├─ manifest.ts             PWA manifest
│  │  └─ global-error.tsx        14 System error state
│  ├─ features/                  One folder per area, each with components/, hooks/ and actions.ts
│  │  ├─ entry/                  Home, join, player setup, Brawler picker
│  │  ├─ host/                   Host setup
│  │  ├─ lobby/                  Lobby (host and player views), QR, remove player
│  │  ├─ game/                   Intro, question, locked, reveal, time's up, leaderboard
│  │  └─ finale/                 Podium, awards, final results, rematch, share card
│  ├─ components/
│  │  ├─ ui/                     shadcn/ui primitives, restyled with BrainBrawl tokens
│  │  └─ brand/                  Logo, Brawler avatar, answer tile, timer ring, arena backdrop
│  ├─ room/                      Client room runtime: snapshot store, realtime channel, clock offset, reconnect
│  ├─ server/                    Server-only code (each file imports 'server-only')
│  │  ├─ supabase.ts             Per-request client (user session) and the admin client (secret key)
│  │  ├─ commands/               One file per command: validate → authorize → engine → persist
│  │  └─ log.ts                  Structured logs with room and round ids
│  ├─ copy/en.ts                 Every UI string, keyed by the design guide's copy keys
│  ├─ styles/
│  │  ├─ tokens.css              Generated from docs/design/tokens.json; never edited by hand
│  │  └─ globals.css             Tailwind entry; maps tokens into the Tailwind theme
│  ├─ lib/                       Small framework-free helpers (format, a11y, wake lock)
│  ├─ env.ts                     Zod-validated environment (server and client parts)
│  └─ proxy.ts                   Refreshes the Supabase session cookie
├─ public/
│  ├─ avatars/                   Generated Brawler SVGs (from docs/design)
│  └─ icons/                     PWA icons
├─ e2e/                          Playwright tests and fixtures
└─ scripts/sync-design.mjs       Regenerates styles/tokens.css and public/avatars
```

### Why one room route (P2)

Everything from the lobby to the final results lives at `/r/[code]`. The page renders whatever screen the authoritative snapshot says: `lobby`, `intro`, `question`, `reveal`, `leaderboard`, `podium`, `awards` or `results`.

- **No navigation races.** Twelve phones never have to change URL at the same moment, so a slow phone can't land on the wrong page.
- **Reconnect is the normal path.** Refreshing, reopening the tab or joining late all mean "load the snapshot and render it".
- **Shareable and resumable.** The URL is the room. The back button leaves the room rather than replaying screens.

Screen transitions are animations inside one page, as specified in the design guide's motion rules.

### Server actions are thin

Each action in `features/*/actions.ts` does one thing: call a command in `server/commands/`. A command always runs the same four steps:

1. **Validate** the input with its `contracts` schema.
2. **Authorize**: read the user from the session; check room membership or host rights.
3. **Decide**: load state, call the engine with the database time.
4. **Persist** through one RPC, which writes, appends to `game_events` and broadcasts in one transaction ([ADR-0004](../adr/0004-game-authority-boundary.md)).

React components never contain game rules. A component may format a score; it never computes one.

## Supabase folder

| Path | Contents |
|---|---|
| `migrations/` | `YYYYMMDDHHMMSS_name.sql` from `supabase migration new`. Tables, RLS, RPCs and grants in the same migration as the feature that needs them |
| `seed/questions/*.json` | The curated bank, one file per category, validated by a `contracts` schema before loading |
| `seed/seed.sql` | Generated from the JSON by a script; `supabase db reset` runs it |
| `tests/*.test.sql` | pgTAP tests (step 3 lists them) |

Generated database types go to `apps/web/src/server/database.types.ts`. They are server-side only and regenerated after every migration; the engine never sees them ([ADR-0002](../adr/0002-monorepo-lean-packages.md) allows either place; the app is the only user).

## Naming

| Thing | Convention | Example |
|---|---|---|
| Files | kebab-case | `timer-ring.tsx` |
| React components | PascalCase | `TimerRing` |
| SQL | snake_case; plural tables; RPCs as verbs | `room_players`, `submit_answer` |
| Events and actions | `area.verb` in the past tense for events | `round.closed`, `player.joined` |
| Copy keys | Dotted, from the design guide | `join.error.full` |
| Branches | `type/short-name` | `feat/lobby-presence` |
