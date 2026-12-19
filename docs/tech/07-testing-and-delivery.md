# 7. Testing and delivery

What gets tested at each layer, how problems are seen in production, what it all costs, and the order of work for Phase 0 and Phase 1. It implements [ADR-0011](../adr/0011-cost-policy.md), [ADR-0013](../adr/0013-quality-gates-and-observability.md) and the CLAUDE.md workflow.

## Engine tests

Written **before** any UI uses the engine (ADR-0005, ADR-0013). Table-driven cases pin exact numbers; property tests check what must always hold. Coverage gate: 95% of lines and branches.

| Area | Cases |
|---|---|
| Response time | Answer at `revealed_at` (t = 0); exactly at `g` (t = 0); between `g` and T; exactly at `ends_at` (t = T − g, so speed > 0); within the 500 ms acceptance grace (t clamps to T, speed 0); a received time before `revealed_at` (clamps to 0) |
| Points | 1000 + speed + streak for the design guide's example: 4th correct in a row, t = 5.84 s, T = 20 s → 1,654. Maximum 2,000. Wrong and missed → 0 |
| Streaks | 1st to 6th correct (+0 … +500), staying at +500 after that; reset by a wrong answer, by a miss and by a late join's missed rounds |
| Ranking | Points first; tie-break by total `t` on correct answers; fast wrong answers give no advantage; shared ranks when still tied; rank movement |
| Rounds | All correct, all wrong, nobody answered, one player, 12 players, late joiner from round 4 |
| Awards | Each award's rule and threshold: Speed Demon with 2 vs 3 correct; Comeback King with a gain of 1 vs 2; Unlucky Genius with 3 vs 4 players and its tie-break; ties; one player winning several; awards left out when no one qualifies |
| Moments | The priority order, the ≥ 2 and ≥ 3 thresholds, ties going to the better rank, no moment |
| Question plan | Same seed → same questions and shuffles; unseen before least recently seen; category and difficulty filters; family-friendly filter; shuffles put the right answer in each slot about equally often over many seeds |
| Late join | `firstEligibleRound` before, during and after an intro; none left once the last intro has started |
| Display helpers | `beatAt` at every boundary of the [timeline](05-game-flow.md#timeline), for a normal round, an early close and the last round |
| **Properties** (fast-check) | Score never drops when an answer is faster; speed always 0–500; streak bonus always 0–500; total = sum of round points; ranks are a valid ordering; `closeRound` is deterministic for the same input |

## Contract tests

Each schema accepts its valid examples and rejects a table of invalid ones: room codes with look-alike characters, nicknames of 1 and 17 characters, a fifth option, unknown fields, wrong `v`. The same examples feed the server-action tests, so the browser and server can't disagree.

## Database tests (pgTAP)

Run by `supabase test db` against a freshly reset local database, as several users: an outsider, a player, the host, and the server role.

| Group | Asserts |
|---|---|
| **Grants and RLS** | `anon` and `authenticated` can't select, insert, update or delete any table; can't execute any server-only function; can execute exactly the three read functions and `is_room_member`. New tables in `public` get no player privileges by default |
| **Answer key** | Every row of the [answer-key table](06-security-model.md#answer-key-protection): no `questions` access; `get_round_question` refuses before `revealed_at` and never returns the key; the snapshot hides `correct_choice` until close; `round.answered` carries no choice |
| **Membership** | An outsider gets nothing from the snapshot, question or heartbeat functions for a room they're not in; Realtime policies refuse a non-member and refuse broadcast inserts from anyone |
| **Joining** | The 13th player is refused, also when two join at the same moment; duplicate nickname (case and spacing ignored) refused; duplicate Brawler refused; rejoining returns the same player; a removed player can't rejoin until a later game |
| **Answers** | A second answer refused; an answer before `revealed_at` refused; at `ends_at + 499 ms` accepted; at `+ 501 ms` refused; an answer from a non-eligible late joiner refused |
| **Closing** | Closing twice is a no-op; a stale answer set returns `stale`; closing before the deadline without all answers returns `too_early`; a close writes results, the next round's times, one event and one broadcast in one transaction |
| **Host** | `transfer_host_if_absent` does nothing while the host's heartbeat is fresh, and transfers to the earliest connected player once it is 45 s old. A command test does it mid-game: the two players left then close the round between them |
| **Retention** | Idle rooms close and their games are abandoned; 30-day deletion removes rooms and anonymous users and cascades; the metrics roll-up counts correctly and contains no user ids |
| **Events** | Nobody can update or delete `game_events` |

Time-dependent tests use timestamps set relative to `now()` in the test transaction, so they don't need to sleep.

`pnpm db:test` also runs integration tests in `supabase/integration` (Vitest, against the same database):

- **Snapshot contract:** real `get_room_snapshot` output at each stage of a game parses with contracts `RoomSnapshot`.
- **Full game:** create, join, plan, start, answer, close early and at the deadline, finish, vote and rematch, through the real write functions and the real engine. The stored scores equal the engine's, every `round.closed` message parses with contracts, and the rematch gets fresh questions.
- **Simultaneous joins:** two connections take the 12th place at once; the second waits on the room lock and is refused.
- **Commands** (`apps/web/src/server/commands/*.db.test.ts`): the web app's commands as the server actions run them, covering input validation, rate limits, the nickname filter, error mapping and late joins.

## End-to-end test

One Playwright test, as ADR-0013 specifies, on the production build against local Supabase:

1. The host creates a room with 5 questions and 10 s per question.
2. Two players join in separate browser contexts (phone-sized), one through the code and one through the invite link.
3. Everyone answers every question; one player answers wrongly once. Rounds close early through "all answered".
4. Checks along the way: every phone shows the same question number, the reveal shows the right slot, the leaderboard order matches the expected scores, the podium and awards appear.
5. Both players vote for a rematch; the host starts it; round 1 of the new game appears with a different question.

All five steps run in `e2e/game.spec.ts` (milestones 1.4 and 1.5a): the host picks all eight categories, so the game mixes them; the right slot for each round is read from the local database; each phone shows "Locked" before the next one answers, since the last answer closes the round at once; the podium's winner, the Brainiac award and the final standings are checked against the scores the server stored; and the rematch's questions are checked against the first game's in the database.

A lobby test (`e2e/lobby.spec.ts`, milestone 1.3) covers the room: the host opens a room and sees the code card and QR code; one player joins through the invite link and one by typing the code; all three phones see each other live; the host removes one player behind a confirm, and that phone shows the removed screen; the other player leaves, and the host gets a toast and "Need 2 players" again. Each run first clears the local `rate_limits` table, so repeated runs from one machine don't trip the per-IP limits; it refuses any database that isn't local.

Failures keep a trace and a video. A second scenario, `resilience.spec.ts` (added in 1.6a), covers the rest: an answer that never reaches the server shows a toast and can be tapped again, a player's page closes mid-question and reopens into the same round with their score, and a late joiner waits for the next question, then plays to the final standings. A third, `states.spec.ts` (1.6b), closes an idle room under two phones and drops a phone's network as the room loads. Each scenario stays under the 3-minute target.

## Manual checks before each family test

Real devices, because emulators miss the things that ruin party games:

- iPhone (Safari) and Android (Chrome), on Wi-Fi and on mobile data.
- Lock a phone mid-question and unlock it; switch apps and come back.
- Screen reader pass over join, question and reveal (VoiceOver, TalkBack).
- 200% text size and reduced motion on.
- Join by QR from the host's screen.

## Observability

| What | How |
|---|---|
| Errors | Sentry (free tier) on browser and server, added before the first family test (ADR-0013). Tags: `room_id`, `round_id`, `release`. `sendDefaultPii: false`; nicknames and question text are never sent. The error screen's "Ref: {id}" is the Sentry event id |
| Logs | One JSON line per command on the server: command, room id, round id, duration, outcome. Visible in Vercel's logs; nothing personal |
| Health | `GET /api/health` checks the database and returns the release; used by the release workflow |
| Game metrics | SQL views over `game_events` and `metrics_daily`: completion rate, players per game, game length, 7-day return, rematch rate. Queried in the Supabase SQL editor; no analytics service until PostHog is approved (ADR-0013) |
| Quota watch | A weekly look at the Supabase and Vercel usage pages during family tests; Supabase usage emails on |

## Cost check

Everything in this plan runs on free tiers (ADR-0011). Limits as published at the time of writing; re-checked at Phase 0 and before any public launch.

| Service | Use | Free limit that matters | Headroom |
|---|---|---|---|
| Supabase Free | Database, auth, Realtime, `pg_cron` | 500 MB database; 50,000 monthly active users; Realtime: 200 concurrent connections, 2 million messages a month; pauses after a week idle | A 12-player, 10-question game sends about 2,000 Realtime messages (each answer count goes to every phone). That's about 1,000 full games a month, and 200 connections ≈ 16 full rooms at once. Fine for family and friends; a large public event needs the load test ADR-0013 calls for |
| Vercel Hobby | Web app and server actions | Generous function and bandwidth allowances; non-commercial use only | About 200 server-action calls per 12-player game |
| GitHub | Repo, Actions, Dependabot | Public repo: unlimited standard Actions minutes | No limit while public ([ADR-0014](../adr/0014-public-repository-for-now.md)) |
| Sentry | Errors | 5,000 errors a month | Ample if errors are fixed |
| Fonts, icons, Brawlers | Unbounded, Inter (OFL); Lucide (ISC); our own SVGs | — | Free, licences allow commercial use |
| Docker Desktop | Local Supabase | Free for personal use and small businesses | Already installed |
| Sound (polish milestone) | Original or licensed effects | — | Any paid pack needs approval first |

**New monthly cost from this plan: $0.** The domain (about $10–25 a year) is the first planned spend, when the link is shared beyond family and friends.

## Milestones

Each milestone is a few small PRs on feature branches. After each: run the app, type-check, lint, test, fix, and report what's done and what remains (CLAUDE.md).

### Phase 0: foundation

Exit: the app runs locally and in CI (strategy §3).

| # | Milestone | PRs |
|---|---|---|
| 0.1 | Workspace | pnpm workspace, Turborepo, TypeScript base, ESLint with the architecture rules, Prettier, `.nvmrc`, `.editorconfig`, `.env.example` |
| 0.2 | CI and repo protections | `ci.yml` (static job first), Dependabot, gitleaks; turn on the `main` ruleset and push protection (ADR-0014) |
| 0.3 | Engine and contracts skeleton | Both packages, `classic@v1`, `scoreAnswer` and `rankPlayers` with their full test tables; coverage gate on |
| 0.4 | Web shell | Next app, tokens synced from the design guide, fonts, Tailwind theme, shadcn base, brand components (logo, avatar, answer tile, timer ring, arena), copy module, Home screen |
| 0.5 | Local Supabase | `supabase init`, first migration (default privileges, categories, questions), seed pipeline with a starter set of questions, pgTAP harness, the database CI job |

### Phase 1: Classic Brawl

Exit: 4–8 real people finish a game on their own phones and ask for a rematch (strategy §3).

| # | Milestone | Delivers |
|---|---|---|
| 1.1 | Engine complete | Round close, awards, moments, question plan, late join, display helpers; every engine test above |
| 1.2 | Schema and functions | All tables, write and read functions, Realtime policies, retention jobs; every pgTAP group above |
| 1.3 | Rooms | Anonymous sign-in, create and join, player setup, nickname filter, rate limits, lobby with Presence and heartbeat, host settings and removal |
| 1.4 | The game loop | 1.4a: the start, answer and close commands and the clock estimate, with command and unit tests. 1.4b: intro, question, answer, reveal and leaderboard screens; broadcasts and snapshots; the e2e test's first half |
| 1.5 | Finale | 1.5a: podium, awards, final results, rematch vote and start; the e2e test complete. 1.5b: the share card (a PNG drawn in the browser; the e2e test checks the download) |
| 1.6 | Resilience | 1.6a: reconnect, late join, a failed answer, host transfer mid-game; the reconnect scenario. 1.6b: the room-closed and offline screens, with the removed and error screens, in one layout; phones see the idle-room job (from 1.2b) close their room; `states.spec.ts`. The error screen's reference id comes with Sentry in 1.7 |
| 1.6c | How to play | The How to play page linked from the home screen, its copy reviewed first |
| 1.7 | Production readiness | Sentry, security headers and CSP, health check, release workflow, Supabase and Vercel production projects, privacy and terms pages; host accounts with the email code, age rule and deletion ([ADR-0015](../adr/0015-host-accounts.md)), with the email provider chosen first |
| 1.8 | Question bank | About 200 sourced questions, about 60 in General Knowledge, reviewed in PRs. Brought forward after 1.4: 424 questions, at least 50 in every category (61 in General Knowledge), with every quote checked word for word against its source. Next: Maths and Words, about 50 each ([ADR-0016](../adr/0016-school-subject-categories.md)) |
| 1.9 | Family test and polish | Manual checks, sound, performance on older phones, fixes from the first real games |

Milestones 1.1 and 1.2 can run in parallel with 1.8: the question bank is writing, not code.
