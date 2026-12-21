# 2. Tooling and CI

Implements [ADR-0003](../adr/0003-technology-stack.md) (stack) and [ADR-0013](../adr/0013-quality-gates-and-observability.md) (quality gates). Versions are the current stable releases at scaffold time, pinned by the lockfile; this plan names major versions only where the choice matters.

## Toolchain

| Tool | Choice | Notes |
|---|---|---|
| Node | 26 (Active LTS) | Pinned in `package.json` `devEngines.runtime`: pnpm downloads Node 26 for this repo's scripts, whatever Node the machine has. `.nvmrc` says the same for CI and editors |
| Package manager | pnpm 12 | Pinned with the `packageManager` field. Dependency install scripts are blocked unless listed in `allowBuilds`, and `minimumReleaseAge: 1440` holds back versions published in the last day, a guard against hijacked packages. Both live in `pnpm-workspace.yaml` |
| Monorepo tasks | Turborepo | Local cache only. Remote caching stays off: it needs a Vercel token in CI and isn't needed at this size |
| Language | TypeScript 6.0, `strict` | Plus `noUncheckedIndexedAccess`, `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `verbatimModuleSyntax`. Held at 6.0 because `typescript-eslint` doesn't support TypeScript 7 yet; Dependabot ignores TypeScript majors until it does |
| Framework | Next.js App Router, React | `transpilePackages` for the two internal packages |
| Styling | Tailwind CSS 4, shadcn/ui | Tokens arrive as CSS variables; see [Design tokens](#design-tokens-in-the-app) |
| Fonts | Unbounded and Inter through `next/font` | Downloaded at build time and served from our own domain, so players' browsers never call Google |
| Lint | ESLint 10 (flat config) with `typescript-eslint` (strict, type-aware), `import-x`, `@eslint-react`, React hooks, Next and `jsx-a11y` | One run over the whole repo from the root, cached. `eslint-plugin-react` doesn't support ESLint 10, so `@eslint-react` replaces it; `jsx-a11y` runs through `@eslint/compat` |
| Format | Prettier | `endOfLine: "lf"`, matching `.gitattributes` |
| Unit tests | Vitest | One config per package, run through Turborepo so unchanged packages are cached |
| Property tests | fast-check (dev only) | Scoring invariants; see [Tests](#tests) |
| Database tests | pgTAP via `supabase test db` | |
| End-to-end | Playwright | Chromium with phone-sized contexts |
| Local backend | Supabase CLI 3 (dev dependency; config in `supabase/config.jsonc`) | Needs Docker Desktop (approved, [Q2](README.md#owner-questions)) |

## TypeScript layout

```
tsconfig.base.json                       strict settings shared by all; lib ES2023; types: []
packages/*/tsconfig.src.json             src only                     ← no DOM, no Node: the purity check
packages/*/tsconfig.json                 src + tests + config         ← editor and ESLint
apps/web/tsconfig.json                   extends base; Next plugin; DOM; path alias @/* → src/*
```

Each package's `typecheck` runs both: `tsc -p tsconfig.src.json && tsc -p tsconfig.json`. Two files because Vitest's types bring in Node's globals; if tests and source shared one program, `process` and `setTimeout` would type-check in the engine. Turborepo caches unchanged packages.

## Enforcing the architecture

Rules in CLAUDE.md that a machine can check are checked by a machine, so they survive tired evenings and AI-written code.

| Rule | Enforced by |
|---|---|
| The engine has no I/O, clock or randomness | 1. Its `tsconfig` has `types: []` and no DOM lib, so `window`, `fetch`, `process` and `setTimeout` don't type-check. 2. ESLint bans `Date.now()`, `new Date()`, `Math.random()`, `crypto`, `performance` and `console` in `packages/game-engine/src`. 3. Its `package.json` lists only `@quizcrown/contracts`, and ESLint's `import-x/no-extraneous-dependencies` rejects anything else |
| `contracts` depends only on Zod | Same `package.json` and lint rule |
| Packages never import from apps | `no-restricted-imports` on `@quizcrown/web` and relative paths that climb out of a package |
| Server code never reaches the browser | Every file in `apps/web/src/server/` imports `server-only`, so a client import fails the build. The secret key is read only in `server/supabase.ts` |
| Environment variables are read in one place | ESLint bans `process.env` outside `src/env.ts`; `env.ts` validates with Zod at startup |
| Components contain no game rules | `features/**/components` and `components/**` may not import `@quizcrown/game-engine` (lint rule). Commands import it; components render snapshots |
| No hard-coded UI strings | `react/jsx-no-literals` in `features/` and `components/`, with an allow-list for punctuation and numbers. Strings come from `copy/en.ts` |
| Colours only through tokens | Tailwind config exposes only token-based colours; raw hex in `className` is flagged by a lint rule |

## Tests

The layers and priorities come from [ADR-0013](../adr/0013-quality-gates-and-observability.md); step 3 lists the actual test cases.

| Layer | Tool | Lives in | Runs against |
|---|---|---|---|
| Engine | Vitest + fast-check | `packages/game-engine/test` | Pure functions; no setup |
| Contracts | Vitest | `packages/contracts/test` | Schema accept/reject tables |
| Web units | Vitest + Testing Library | next to the code, `*.test.ts(x)` | Small helpers and hooks (clock offset, snapshot reducer) |
| Database | pgTAP | `supabase/tests` | Local Supabase: RPCs, constraints, RLS as different users |
| End-to-end | Playwright | `apps/web/e2e` | Production build (`next build && next start`) on local Supabase |

- **Engine first.** Scoring, streaks, ties, timing edges and transitions are tested before any UI calls them. Table-driven cases pin exact numbers from ADR-0005 (for example `t = 5.84 s, T = 20 s, 4th correct in a row → 1000 + 354 + 300 = 1,654`, the reveal in the design guide). Property tests check what must always hold: a score never drops when an answer is faster, speed points stay within 0–500, and the streak bonus never exceeds 500.
- **Coverage gate on the engine only:** 95% of lines and branches, enforced in CI. Coverage targets elsewhere tend to produce tests written for the number.
- **End-to-end time.** The Playwright test plays the shortest game a host can set up. Every player answers at once, so rounds close early through the all-answered path, and the intro, reveal and leaderboard beats run at their real lengths. Target: under 3 minutes.

## Design tokens in the app

`docs/design/tokens.json` stays the single design source (P5); it is the approved artifact from the design gate ([ADR-0010](../adr/0010-visual-identity-and-assets.md)).

```
docs/design/tokens.json ──► mockups/tokens.css ──► apps/web/scripts/sync-design.mjs ──► apps/web/src/styles/tokens.css   (CSS variables)
docs/design/assets/avatars ─┘                                 ├─► apps/web/public/avatars/*.svg
                                                               └─► packages/contracts/src/avatars.ts (the 24 ids)
```

- `globals.css` maps the variables into Tailwind 4's `@theme`, so `bg-bg-surface` or `text-text-muted` resolve to tokens, and switches Tailwind's default palette off so no other colour exists. Each typography token becomes a `type-*` class.
- The web app turns off `noPropertyAccessFromIndexSignature`, which doesn't suit CSS modules; the packages keep it.
- Generated files are committed so a fresh clone builds without running the script. CI runs the script and fails if anything changed (`git diff --exit-code`).
- The contrast check (`check-contrast.mjs`) runs in CI; a token change that breaks WCAG AA fails the PR.

## Scripts

Root `package.json`, so every command is `pnpm <name>` from the repo root.

| Script | Does |
|---|---|
| `dev` | Start the web app (Supabase must be running) |
| `build` · `typecheck` · `test` | Through Turborepo, across the workspace |
| `lint` · `lint:fix` | ESLint once over the whole repo |
| `format` · `format:check` | Prettier |
| `check` | `format:check` + `lint` + `typecheck` + `test`: the pre-PR command |
| `db:start` · `db:stop` | Local Supabase up and down |
| `db:reset` | Recreate the local database from migrations and seed |
| `db:new <name>` | New migration file |
| `db:types` | Regenerate `database.types.ts` from the local database |
| `db:test` | pgTAP tests |
| `seed:build` | Validate the question JSON and regenerate `seed.sql` |
| `design:build` · `design:check` | Regenerate the design guide's generated files; run the contrast check |
| `design:sync` | Copy tokens (typography converted to `rem`), avatars, the avatar id list and brand assets into the app |
| `size` | After `build`: the gzipped JavaScript each page loads on arrival, against its budget in `apps/web/bundle-budget.json` (see [JavaScript budget](#javascript-budget)) |
| `e2e` | Playwright against local Supabase: starts the dev server on port 3005 (or reuses one) locally; CI runs the production build |

`CLAUDE.md`'s Commands section gets this table when Phase 0 lands.

## CI

One workflow, `.github/workflows/ci.yml`, on every pull request and every push to `main`.

```
            ┌────────────── static (≈ 3 min) ──────────────┐
PR / push ─►│ install · format · lint · typecheck · unit    │
            │ design:sync drift · build · size · contrast  │
            │ secret scan                                  │
            └───────────────┬──────────────────────────────┘
                            ▼
            ┌──────── database (≈ 8 min) ──────────┐
            │ supabase start · db reset            │
            │ pgTAP · integration · commands       │
            │ types drift · build · Playwright     │
            └──────────────────────────────────────┘
```

- **database** proves migrations apply cleanly to an empty database (ADR-0013), runs pgTAP and fails if `database.types.ts` is out of date. It runs on every PR for now (no docs-only path filter yet), since only `static` is a required check.
- **Scripts in TypeScript** (the seed builder) run directly on Node 26 with type stripping, so `contracts` imports carry `.ts` extensions and every package sets `erasableSyntaxOnly`.
- **End-to-end** runs as the last steps of the database job, against the stack it already started, which saves a second `supabase start` (about 3 minutes). It uploads the Playwright report, trace and video only when a test fails.
- **Docs-only changes** (only `docs/**` or `*.md`) skip the database job through path filters, so a typo fix costs about 3 minutes.
- **JavaScript budget:** `static` runs `pnpm size` after the build and fails if any page is over its budget.
- **Concurrency:** a new push cancels the running workflow for the same branch.
- **Secret scan:** gitleaks (MIT licence, run as a plain binary) checks the diff. The `gitleaks-action` wrapper needs a licence for organisation repos, so it isn't used.
- **Action pinning:** third-party actions are pinned to a commit SHA, not a tag, so a moved tag can't change what runs.

The release workflow is described in [Environments and secrets](03-environments-and-secrets.md#release-flow).

## JavaScript budget

Cheap phones on slow 4G are the target (CLAUDE.md), so every page has a budget for the JavaScript it loads on arrival, gzipped, as a modern browser sees it. `pnpm size` reads it from the build (`apps/web/scripts/bundle-budget.ts`):

- **Shared:** what every page loads: React, Next's router and the root layout, about 134 KB. It changes only when Next, React or the layout do.
- **Per page:** what a page adds on top. The `noModule` polyfills are left out, since modern browsers never run them, and so are chunks loaded later with `import()`.

| Page | Budget (KB, gzipped) | Measured 2026-12-21 |
|---|---|---|
| Shared | 140 | 134.1 |
| `/` | 15 | 11.2 |
| `/how-to-play`, `/privacy` | 6 | 4.3 |
| `/news` | 28 | 24.1 |
| `/join` | 63 | 57.5 |
| `/host` | 66 | 60.6 |
| `/r/[code]` | 165 | 154.3 |

Keeping pages small:

- **Load what a tap needs when the tap comes.** Supabase (about 70 KB) is fetched with `import()` when the browser is idle (`preloadWhenIdle`) or on the first tap, never with the page. The home page loads the snapshot code only when the device remembers a room.
- **No Zod where a page doesn't validate.** A Zod schema runs when its file loads, so importing one value from such a file brings all of Zod (about 30 KB). Small, Zod-free entry points exist for those cases: `@quizcrown/contracts/room-code`, `/regions` and `/bank`.
- **Raising a budget** is a decision in the PR that needs it, with the reason and the new measurement in its description.

## Dependency hygiene

- Dependabot, weekly, grouped: one PR for npm minor and patch updates, one for GitHub Actions. Major updates come one at a time.
- `pnpm audit` runs in CI as a warning, not a failure, so an advisory with no fix doesn't block work; high-severity advisories are reviewed the same week.
- Every new dependency is justified in its PR description. Licences must allow commercial use (MIT, ISC, Apache-2.0, BSD, OFL for fonts).

## GitHub plan and repo visibility

The org is on GitHub Free. The repo is **public for now** ([ADR-0014](../adr/0014-public-repository-for-now.md)); the table shows what changes if it goes private later.

| | Public repo | Private repo (GitHub Free org) |
|---|---|---|
| Branch protection / rulesets on `main` | Free | **Not available** without a paid plan; "protected `main`" (ADR-0013) becomes a team rule plus CI, not an enforced setting |
| Secret scanning with push protection | Free | Paid add-on; gitleaks in CI covers it |
| GitHub Actions minutes | Unlimited on standard runners | 2,000 per month. At ≈ 16 minutes per full run that is ≈ 120 code PR runs a month; path filters and cancellation keep it within budget |
| Who can read strategy, ADRs and design | Anyone | Only collaborators |
| Vercel Hobby deploy from the repo | Works | To verify at Phase 0; the CLI-based release flow works either way |

While it is public, Phase 0 turns on a ruleset for `main` (PR required, CI green, no force-push or deletion) and push protection. The plan holds no secrets either way, so it is safe in both states.
