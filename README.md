<p align="center">
  <img src="docs/design/assets/logo/mark.svg" width="96" height="96" alt="Quiz Crown logo: a gold crown with a purple gem">
</p>

<h1 align="center">Quiz Crown</h1>

<p align="center"><strong>Know more. Win the crown.</strong></p>

Quiz Crown is the daily trivia game the whole world plays, and the party game your friends join in ten seconds. One person opens a room and shares a six-character code; up to 30 people join from their own phones, with no install and no account, and play a fast, timed, game-show-style match. Next comes the Daily: the same seven questions for everyone on Earth, every day.

Quiz Crown was called BrainBrawl until December 2026 ([ADR-0022](docs/adr/0022-rename-to-quiz-crown.md)). The repository and the internal package names keep the old name.

## Status

**Phase A of the Daily-first roadmap** ([ADR-0023](docs/adr/0023-daily-first-strategy.md)). The party game is live for Playtest 1.

| Stage | State |
|---|---|
| Strategy, architecture, design guide, technical plan | Approved |
| Phase 0: foundation (repo, CI, design system, scoring engine, database) | Done |
| The party game (formerly "Classic Brawl"): rooms of 2–30, 36 avatars, 11 categories, 1,303 questions | Live, Playtest 1 |
| Phase A: playtest fixes, rename to Quiz Crown, mailing list, analytics | In progress |
| Phase B: the Daily and world answer stats | Next |

## How a game works

1. **Host** picks categories, difficulty, number of questions and time per question, then opens a room.
2. **Players** join with the code or a QR scan, choose a nickname and one of 36 avatars, and wait in the lobby.
3. **Each question** gives everyone the same countdown. Answers lock in and the server scores them: points for being right, a bonus for speed and a bonus for streaks.
4. **After each question** comes the reveal and a live leaderboard.
5. **At the end** there is a podium, awards (Brainiac, Speed Demon, Comeback King, Unlucky Genius), a shareable result card and a vote for a rematch.

## Documentation

| Read this | For |
|---|---|
| [Strategy](docs/strategy.md) | What we are building, principles, phased roadmap, scope, success metrics |
| [Architecture decisions (ADRs)](docs/adr/README.md) | Binding decisions: stack, game authority, scoring, identity, safety, cost |
| [Design guide](docs/design/design-guide.md) | Brand, tokens, components and a spec for every screen |
| [Mockups](docs/design/mockups/index.html) | Clickable reference screens. Clone the repo and open the file in a browser; GitHub shows only the source |
| [Technical plan](docs/tech/README.md) | Repo structure, tooling, environments, data model, game flow, security |
| [CLAUDE.md](CLAUDE.md) | Working rules for Claude Code on this repo |

## Planned stack

| Layer | Choice |
|---|---|
| App | Next.js (App Router), React, TypeScript (strict), installable as a PWA |
| UI | Tailwind CSS and shadcn/ui, styled from the Quiz Crown design tokens |
| Backend | Supabase: Postgres with row-level security, Realtime, anonymous sign-in |
| Game rules | A pure TypeScript engine package with its own tests |
| Validation | Zod schemas shared by browser and server |
| Hosting | Vercel |
| Testing | Vitest, pgTAP and Playwright |
| Monorepo | pnpm workspaces and Turborepo |

Details and reasons are in [ADR-0003](docs/adr/0003-technology-stack.md) and the [technical plan](docs/tech/README.md).

## Principles

- **The server decides.** Phones never decide timing, correctness or scores. The database clock is the only clock.
- **Rules live in one place.** Scoring, streaks and awards exist only in the game engine.
- **Safe for families.** Guests only, filtered nicknames, minimal data, no chat, no uploads, no public profiles.
- **No AI during play.** Questions are prepared and reviewed by a human in advance.
- **Original art only.** Every logo, avatar and illustration is made for Quiz Crown.

## Repository layout

```
docs/          Strategy, ADRs, design guide and mockups, technical plan
```

The planned layout, created in Phase 0:

```
apps/web/              Next.js app: UI and server actions
packages/game-engine/  Pure game rules and their tests
packages/contracts/    Shared Zod schemas and types
supabase/              Migrations, seed questions, database tests
```

## Getting started

You need pnpm 12 (`npm i -g pnpm@12`) and Docker Desktop for the local Supabase stack. pnpm downloads the right Node.js version for the repo by itself.

```sh
pnpm install
pnpm check      # format, lint, typecheck, tests
pnpm db:start   # local Supabase in Docker
pnpm db:test    # database and integration tests
```

To run the web app, copy `apps/web/.env.example` to `apps/web/.env.local` and fill it in from `pnpm exec supabase status`, then run `pnpm dev`. Never commit a file with values. With the app configured, `pnpm e2e` runs the Playwright tests (install Chromium once with `pnpm --filter @brainbrawl/web exec playwright install chromium`).

## Contributing

- Work on a feature branch and open a pull request; nothing goes straight to `main`.
- Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:` …).
- Decisions that change an ADR need a new ADR first.

## Licence

No licence has been chosen yet, so all rights are reserved. The code and the Quiz Crown name, logo and artwork may not be reused without permission.
