# Quiz Crown — Claude Code instructions

**Quiz Crown** is the daily trivia game the whole world plays, and the party game your friends join in ten seconds. Every day everyone on Earth plays the same 7-question Daily; any time, a host opens a room and up to 30 people join from their phones with a six-character code. **Tagline:** Know more. Win the crown.

## The standard

This is not an ordinary project. Quiz Crown is built to become a world-class game: the kind people return to every day, that big companies want to buy and brands want to be in.
- **Benchmark every feature** against the best game that does something similar (Wordle, Duolingo, Kahoot, Jackbox, Trivia Crack, GeoGuessr) and say how ours beats it on the moment it's built for.
- **Build for the loop:** question → world stat surprise → go deeper → share → a friend plays → tomorrow's tease → back tomorrow.
- **Measure it:** every feature fires its analytics events (ADR-0025) so retention and growth are proven, not claimed.
- **No corners cut** on correctness, accessibility, speed on cheap phones, content quality, tests or security. Excellence never justifies drifting from an ADR: propose a new one.

### Pillars and non-goals (ADR-0023)
Every feature serves at least one pillar: **Daily habit**, **Instant party**, **Curiosity**, **Fair for the world**, **Crown-worthy polish**.
Never build: cash prizes or wagering; pay-to-win (money never buys points, answers, time or rank); mandatory player accounts; collection of players' personal data.

### A global audience
Quiz Crown is for anyone, of any age, in any country, and in more languages over time. **Never design, write or pick content for one country by default.**
- The question bank is being rebalanced: Nigeria and Africa are over-represented today (ADR-0026).
- No country above about 2% of a category; at most 1 in 10 questions from one region in any mixed set or Daily.
- Single-country trivia goes into opt-in regional packs.

### Brand (ADR-0022)
- Write **Quiz Crown**: two words, both capitalised. Never "QuizCrown", "Quizcrown" or "QUIZ CROWN" in running text.
- Voice: warm, quick, a little playful, never mocking. A wrong answer is "Not this time", never "Wrong!". Plain words that translate.
- Colours and type come from `docs/design/tokens.json` and the design guide, not from colour values in notes. No emoji in the interface; icons are our own inline SVG.
- **The crown room (ADR-0043)** is the look: the crown on its stand with the holder's name on the plaque, jewels for right answers, Bodoni Moda and Inter, one gold button per screen, purple only for correct, no cards. The redesign lands step by step on `redesign/crown-room`; its brief and references stay local in `new-design/` (gitignored).
- Quiz Crown everywhere (ADR-0029): the live UI, the address `quizcrown.vercel.app`, the repo `Havilah-Ventures/quizcrown`, the folder `C:\dev\quizcrown`, the `@quizcrown/*` packages, design tokens `--qc-*` and phone storage keys `qc.*`. The avatars are "avatars" in copy and code. Only dated records (accepted ADRs, `docs/product/source/`, the Playtest 1 findings) and applied migrations keep the old name.

## What's live, and what to protect

Routes:
- `/`: create or join;
- `/host`: host name and avatar, then settings;
- `/join`, `/join/[code]`: a player enters a 6-character code, name and avatar;
- `/r/[code]`: lobby, questions, reveal, standings, podium, awards, results;
- `/daily`: today's Daily (Phase B), off unless `DAILY_ENABLED=on`; production keeps it off until launch;
- `/solo`: play alone (ADR-0031): Quick game starts at once, `?choose=1` picks topics and length first; the game itself runs in a private room of one at `/r/[code]`;
- `/account`: your progress on this phone, and moving it to a new phone with a code (ADR-0036); `/move`: the new phone enters the code;
- `/account/sign-in`, `/account/name`, `/auth/callback`: optional Google sign-in (ADR-0036), off unless `GOOGLE_SIGN_IN=on`;
- `/c/new`, `/c/join/[code]`, `/c/[id]`, `/c/[id]/history`, `/c/rejoin`: crews (ADR-0033), off unless `CREWS=on`: start one (a signed-in adult), join one (no sign-up), the crew home, owner tools and crown history; a member plays for the crown from the crew page (`/host?crew=…`), the lobby marks guests and the holder, and the crown moment follows the podium; Home shows crew members their crown, and a quick game's host can keep the group as a crew;
- `/s/[token]`: a shared steal (ADR-0033), off unless `CREWS=on`: public for 30 days, not indexed, one question from the match to play at once;
- `/tv`, `/tv/pair/[code]`: TV and big screen (ADR-0035), off unless `TV_MODE=on`: a TV shows a 4-digit code, the host types it (or scans the TV's QR) under *Show on a big screen* in the lobby, and the TV follows the game with no seat; at most 2 screens a room;
- `/how-to-play`, `/privacy`, `/terms`; `/sitemap.xml` and `/robots.txt` list public pages only.

Rules today:
- 2–30 players, a room code plus QR, late joiners enter at the next question;
- 11 categories; Easy, Mixed or Hard; 5, 10, 15 or 20 questions; 10, 15, 20 or 30 seconds; the family-friendly filter;
- sound styles: classic, arcade, soft;
- `classic@v2` (ADR-0034): `classic@v1`'s points (1,000 for correct, up to 500 for speed, up to 500 for a streak; never lost), a Quick or Relaxed pace, a host Next button, and no standings after the last question;
- the reveal fires as soon as everyone has answered, with a points breakdown and an explanation;
- awards: Brainiac, Speed Demon, Comeback, Unlucky Genius; a rematch vote at the end;
- `classic@v3` (ADR-0037), off unless `ROUNDS=on`: true or false, closest number, picture and sound rounds, double points and the Crown Round, and five more awards; screens and teams come next.
- scenes (ADR-0044), off unless `SCENES=on`: the host's *Scene* setting after *Pace*, stored in the room's settings and on `room_created` and `game_started`; the Crown Room, the Library, the Observatory and the Night Garden; the room shows behind the lobby, round intro and podium (phones and TV), and the crown in that room at the crown moment; each scene has its own synthesised music, on the host's phone and a paired TV by default and off on players' phones until they turn it on (*Music*, `qc.music`, `music_toggled`).

**Strengths to protect; never regress them:**
- joining with no sign-up, and the fast pace;
- explanations and the points breakdown, awards, taken avatars locking;
- keys 1–4 answer A–D;
- answers lettered A–D, never told apart by colour alone (ADR-0043 retired the answer colours and shapes);
- no console errors; the home page's own JavaScript under 15 KB gzipped (145 KB on first load with React and Next), with every page in its budget (`pnpm size`).

**Visual references:**
- The design guide is the source for screens and tokens.
- The Daily screens (Home, Question, Reveal and Go deeper, Result, and a friend's challenge link) are in the design guide, §16, with `docs/design/mockups/daily.html`. They're the reference for Phase B.
- Their player counts, percentages and ranks are samples; real values come from ADR-0025.

## Current status

**Build the complete game, then prove it (ADR-0032).** Phases A and B are live: the party game, the Daily with world answer stats, share and challenge links, question reports and solo play (1,371 live questions).

Now, in order, each feature behind its own switch, on quizcrown.vercel.app:
1. **Basics (ADR-0034):** `classic@v2` pace with a host Next button, a spoiler-free ending, a QR code that fits every phone, one question per category in Daily mixes (ADR-0041), terms, sitemap and security headers.
2. **Sign-in (ADR-0036):** Google sign-in for crew owners, quiz makers and the pass; a move code to a new phone for anyone.
3. **Crews and the traveling crown (ADR-0033).**
4. **TV mode (ADR-0035).**
5. **New rounds, teams, reactions and awards (ADR-0037).**
6. **Scenes and their music (ADR-0044).**
7. **Host-made quizzes (ADR-0038).**
8. **The host pass (ADR-0039),** in Stripe test mode, switched off for real money.

Alongside: the question bank grows toward 10,000, every question approved by a person (ADR-0026).

Then:
- **Playtest 2** with the complete game, including a 10-crew crown pilot.
- **Gate:** at least 100 players a day who also played the Daily the day before, for 14 days in a row.
- **After the gate:** the owned domain, the Daily launch date, and then the AWS decision (ADR-0040).

The owner registers the domain and the trademark meanwhile. Update this section as steps complete.

## Read first

| Need | File |
|---|---|
| Quiz Crown direction, pillars, non-goals | `docs/adr/0023-daily-first-strategy.md` |
| Build order, Playtest 2 and the 100-returner gate | `docs/adr/0032-build-complete-then-prove.md` |
| Every feature, benchmark and phase | `docs/product/feature-specs.md` |
| Phase A bugs and polish (B1–B10) | `docs/product/phase-a.md` |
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
- **Scoring follows the `classic@v1` points** in ADR-0005, played as `classic@v2` (ADR-0034). Published rulesets are never edited; changes get a new version.
- **Answer keys never reach the client** before a round closes. Clients cannot read `questions` directly.
- **Security:** RLS on every table. Zod validation on every server input. Service-role keys and API secrets stay server-side and are never committed. `security definer` functions set an explicit `search_path`.
- **No AI calls during gameplay.** OpenAI is used only in the offline question pipeline, and human approval is mandatory (ADR-0007).
- **Family safety:** players are guests with no email, whatever their age (adults may opt in to the mailing list, kept apart from play, ADR-0019); only hosts have accounts, from 13 or the country's higher age of digital consent, and hosts under 18 can't turn off family-friendly (ADR-0009, ADR-0015). Nickname filtering; no uploads, profiles or chat in the MVP.
- **Answer stats are anonymous:** only rounded rates from 50 answers are shown; raw events are deleted after 30 days, aggregates hold no ids (ADR-0025). The Daily is one scored attempt per player, answer keys never reach the phone before lock-in, and the streak lives on the server (ADR-0024).
- **Content standard:** every public question passes the eight rules of ADR-0026 (correct and sourced, fair for the world, plausible distractors, one clear answer, explanation, family filter, care with sensitive topics, balanced answer positions).
- **Monetisation rules (ADR-0023, ADR-0028):**
  - money never buys points, answers, time or rank;
  - no ads during a question, a reveal or the podium; ads are contextual only, after legal review;
  - sponsored content is always labelled;
  - a paywall never blocks joining a friend's room;
  - invite rewards are streak freezes or cosmetics, never cash;
  - power-ups are earned, never sold.
- **Original assets only.** Never ship or imitate the reference images or their branding (ADR-0010).
- **Cost:** $40/month total, Claude Pro included. **Ask before adding any paid service, plan upgrade or usage-billed feature** (ADR-0011).

## Scope discipline

Build what ADR-0032 lists, in its order. Don't build anything outside it without approval. These still need their own ADR first: uploads, a public quiz library, power-ups that players spend, ads, chat, matchmaking with strangers, more languages, native apps, 3D, and a room server.
Planned packages (`ai`, `ui`, `mobile`, `room-server`) are created only when their phase starts.

## Definition of done (every feature)

1. Works on a 390 px phone and on desktop, fast on a mid-range Android over slow 4G.
2. Uses the design tokens and fonts; no new colours without reason.
3. Copy goes through `t()` (ADR-0027) and says Quiz Crown; a test fails on any copy that names the old brand.
4. Fires its analytics events (ADR-0025).
5. Accessible: real buttons and links, labels on icon buttons, contrast 4.5:1, never colour alone, keys 1–4 to answer, reduced motion, screen-reader announcements for timer warnings and results.
6. Tests added or updated (engine rules first), no console errors, `pnpm check` passes.
7. Content passes the standard (ADR-0026). `/privacy` is updated whenever data collection changes.

## Growth built into the product (ADR-0028)

- Every room recruits: the end screen shows Rematch first, then "Host your own game" and today's Daily for guests.
- Every Daily result is shareable, and every round can become a challenge link.
- Shared invites carry a per-room preview image.
- Referral source is recorded, so new players per game and per share are measured.
- Feature specs, their benchmarks and phases: `docs/product/feature-specs.md`. The Phase A bug list (B1–B10): `docs/product/phase-a.md`.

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
- **Confirm before assuming:** read the existing code for the stack, realtime layer and data store before proposing changes. Ask the owner before replacing any of them.
- Keep UI copy in centralized modules rather than scattered string literals; new copy goes through `t()` (ADR-0027).
- **Feature flags** for the Daily, TV mode, Pro and new languages, so they roll out gradually (a paid flag service is asked for first).
- **Measure bundle size on every PR,** against a budget per route; test on a mid-range Android over slow 4G.
- **Feedback forms remind people to leave out personal details.** Keep `/privacy` accurate whenever data collection changes; comply with GDPR and children's privacy law.
- **Tests:** unit tests for scoring, streaks, Daily scheduling and time-zone rollover; end-to-end tests for host → join → play → results, the Daily flow and share links.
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
| `pnpm --filter @quizcrown/game-engine test` | One package's tests (engine tests run with the 95% coverage gate) |
| `pnpm dev` | Web app at http://localhost:3000 (Next dev server) |
| `pnpm design:build` / `pnpm design:check` | Regenerate design files from `tokens.json` / WCAG contrast check |
| `pnpm design:sync` | Copy tokens, avatars and brand assets from `docs/design` into the app; commit the result |
| `pnpm db:start` / `pnpm db:stop` | Local Supabase in Docker (Studio at http://localhost:54323) |
| `pnpm db:reset` / `pnpm db:test` | Rebuild the local database from migrations and seed / pgTAP tests, the integration tests in `supabase/integration`, and the web app's command tests (`*.db.test.ts`) |
| `pnpm db:new <name>` / `pnpm db:types` | New migration / regenerate `apps/web/src/server/database.types.ts` |
| `pnpm e2e` | Playwright against local Supabase (`pnpm db:start` first); starts the dev server on port 3005, or reuses one. First run: `pnpm --filter @quizcrown/web exec playwright install chromium` |
| `pnpm size` | After `pnpm build`: each page's JavaScript against its budget in `apps/web/bundle-budget.json`; CI fails if one is over |
| `pnpm seed:build` | Validate `supabase/seed/questions/*.json` and regenerate `seed.sql`; commit the result |

The full planned list is in `docs/tech/02-tooling-and-ci.md#scripts`; add rows here as they land.

## Environment notes

- The developer runs Windows 11 with PowerShell and Git Bash. The repo lives at `C:\dev\quizcrown`, deliberately outside OneDrive, so sync doesn't fight `node_modules`. Don't move it back into a synced folder.
- Line endings are LF in the repo, enforced by `.gitattributes`. Don't commit CRLF changes.
- `change-of-plan/` (investor material and strategy drafts) is gitignored: never commit it. Its decisions live in ADR-0022 to ADR-0027.
- `docs/design/references/` is gitignored: it's a local-only mood board of third-party images (ADR-0010).
- Remote: `Havilah-Ventures/quizcrown` (public for now, ADR-0014), default branch `main`. Treat every commit as world-readable.
