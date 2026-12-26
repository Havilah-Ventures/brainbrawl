# 5. Game flow

How a game moves from the lobby to the rematch with no game server: who triggers each step, what the engine decides, what the database guards, and what every phone receives. It implements [ADR-0004](../adr/0004-game-authority-boundary.md), [ADR-0005](../adr/0005-scoring-ruleset.md) and [ADR-0012](../adr/0012-defer-dedicated-room-server.md), and the screens and pacing in [design guide §13](../design/design-guide.md#13-screen-specs).

## The idea in one paragraph

Every timed beat is a **timestamp in the database, not an event someone has to fire.** When a round closes, the same transaction schedules the next round: when its intro starts, when the question appears and when it ends, all from the database clock. Phones read those times and render the right screen. So the whole game needs only **two kinds of server decision**: *start a game* and *close a round*. Closing is idempotent and any phone in the room can trigger it, which is the pattern ADR-0004 already sets for rounds, extended to the whole game.

## Timeline

One round, as every phone sees it. Times come from `rounds` and the ruleset's pacing; `now` is the database clock as estimated by the phone ([Clock](#clock)).

```
intro_at        revealed_at                      ends_at  +500 ms          closed_at          next intro_at
   │── intro 3 s ──│──────── question: T ────────────│─ grace ─│…close…│── reveal 5 s ──│── board 5 s ──│
   │  Round intro  │  Question (answer, lock in)     │ Time's up        │  Reveal         │  Leaderboard  │
```

| Beat | Starts at | Lasts | Screen |
|---|---|---|---|
| Intro | `intro_at` | `pacing.introMs` (3 s) | 6 Round intro |
| Question | `revealed_at` | the time limit | 7 Question; 8 Locked in after answering |
| Time's up | `ends_at` | until the round closes | 8 Time's up, "Checking answers…" after 600 ms |
| Reveal | `closed_at` | `pacing.revealMs` (5 s) | 9 Reveal (correct, wrong or missed) |
| Leaderboard | `closed_at + revealMs` | `pacing.boardMs` (5 s) | 10 Leaderboard |
| Next intro | `closed_at + revealMs + boardMs` | | set by the close transaction |

The times above are `classic@v1`'s. `classic@v2` (ADR-0034) stores the pace the host picked in `games.pacing`: Quick (intro 1.5 s, reveal 3.5 s, leaderboard 2 s) or Relaxed (as above). Closing a round schedules the next one from that stored pace.

**Next (ADR-0034).** `advance_round`, for the host only, moves the next round's `intro_at`, `revealed_at` and `ends_at` earlier by the same amount, once the screen has shown for `pacing.nextMinMs` (1 s). From the reveal, the new `intro_at` is now + `boardMs`, so the leaderboard shows in full; from the leaderboard, or in solo, it is now. Phones derive `closed_at` from the next `intro_at`, so they follow with no new field. It logs `round.advanced` and broadcasts `round.advanced`, which makes every phone fetch a snapshot.

After the last round there is no leaderboard (ADR-0034): the reveal reads "The podium in {seconds}…" and is followed by the podium (`pacing.podiumMs`, 6 s), the awards (`pacing.awardMs` × the number of awards, 1.5 s each) and the final results, which stay until a rematch or the room closes.

**Early close.** If every eligible player has answered, the round closes at once instead of waiting for `ends_at`, and the reveal starts sooner. A 10-question, 20 s game takes about 6 minutes at full length, matching the design guide's estimate.

## Who moves the game forward

| Transition | Trigger | Command | Server guard | What the transaction does |
|---|---|---|---|---|
| Lobby → game | Host taps *Start game* | `startGame` | Caller is host; room in `lobby` or `results`; ≥ 2 connected players | Creates the game, its players and all rounds (questions and shuffles from the engine); schedules round 1: `intro_at = now()` |
| Intro → question | **Time** (`revealed_at`) | none | Question text is served only when `now() ≥ revealed_at` | — |
| Question → closed | All eligible answered, **or** time (`ends_at` + grace) has passed and a phone asks | `closeRound` | Round `scheduled`; `now() > ends_at + grace` or all eligible answered; answer set unchanged since the engine read it | Writes results, standings and the moment; closes the round; schedules the next round, or finishes the game |
| Reveal → board → next intro | **Time** (`closed_at` + pacing) | none | — | — |
| Last round closed → finale | Same close | `closeRound` | | Also writes awards and final ranks; game `finished`, room `results` |
| Results → rematch | Host taps *Start rematch* | `startGame` | Same as the first start | New game in the same room, fresh questions |

### Who calls `closeRound`

Every phone runs the same rule, so the room survives anyone leaving, including the host:

1. **Last answer:** the command that accepts the final eligible answer closes the round straight away, in the same request.
2. **Deadline:** at `ends_at` + grace, the **host's phone** calls `closeRound`.
3. **Fallback:** if a phone hasn't seen the close 1.5 s after that (`pacing.closeFallbackMs`), it calls `closeRound` itself, after a random 0–500 ms delay so twelve phones don't arrive together.

Calls after the first are harmless no-ops: `apply_round_result` updates the round only `where status = 'scheduled'` (ADR-0004). If every phone is gone, nothing happens and the game simply waits. The first phone back finds an overdue round, closes it, and the next round is scheduled from that moment.

### Why the close is safe

- The engine reads the accepted answers, then `apply_round_result` writes the result. Between the two, a late answer could in theory slip in during an early close. So the command passes the **number and latest `received_at`** of the answers it scored. The function locks the round, rechecks both and, if they changed, returns `stale`, and the command scores again. Answers can't arrive after a deadline close, since `submit_answer` stops accepting at `ends_at` + grace.
- `submit_answer` reads the round with `for share`; `apply_round_result` takes it `for update`. An answer and a close therefore never interleave.
- Everything a close changes is in **one transaction** with its `game_events` row and its broadcast (`realtime.send`), so no phone ever hears about a close that was rolled back.

## Who plays a round

| Rule | Definition |
|---|---|
| **Game players** | Everyone `active` and connected when the game starts, plus late joiners |
| **Connected** | `last_seen_at` within 45 s (heartbeat every 15 s while the page is visible) |
| **Eligible for round n** | Game player with `first_round_no ≤ n`, still `active` and connected |
| **All answered** | Every eligible player has an accepted answer. Disconnected players don't hold the room up; the timer is the limit |
| **Late join** | Joining while a game runs makes you a game player from the **first round whose intro hasn't started**. You never land inside a running timer. Rounds before it count as missed: 0 points, and they break no streak because you had none |
| **Too late to join** | Once the last round's intro has started, a new player joins the room and plays from the rematch. Their screen says so (`state.late.nextGame`, added to the design guide) |
| **Skipped at start** | A player offline at start becomes a late joiner when they come back |
| **Leaving** | `left` players keep their place in the standings, marked offline, and stop counting for "all answered". Coming back reactivates them with their score |

## Host

| Situation | Rule |
|---|---|
| Host taps *Leave* | Host passes at once to the active, connected player who joined earliest |
| Host disappears | When a phone's Presence shows the host gone for 30 s, it calls `checkHost`. The server transfers the host only if the host's `last_seen_at` is more than 45 s old, so Presence (which phones report themselves) can't be used to steal it |
| During a game | Nothing needs the host: rounds close and advance on their own. The host matters only in the lobby and the results (start, settings, remove) |
| Remove a player | Host only, never themselves. The player's status becomes `removed`, their phone gets the removed screen, and they can't rejoin until the room starts a later game |

## Clock

The database clock is the only clock (ADR-0004). Phones estimate their offset from it **to display countdowns only**.

1. Every snapshot and every command response carries `serverNow` (database `now()` in epoch ms).
2. The phone records the request's send and receive times and computes `offset = serverNow − (sent + received) / 2`.
3. It keeps the estimate from the **fastest round trip** of the last 5 samples, since a quick reply has the least error.
4. Countdowns and beat changes use `Date.now() + offset`. Answers carry no client time at all; the server stamps `received_at`.

When a tab comes back to the foreground (`visibilitychange`), the phone fetches a fresh snapshot, because browsers slow down background timers.

## Question delivery

A question is never sent before it appears.

- At `revealed_at`, by its own clock estimate, each phone calls `get_round_question(round_id)`.
- The function returns the text, the four options in display order, the category and the difficulty only if `now() ≥ revealed_at`. Otherwise it returns `retryAfterMs`, and the phone tries again then.
- The fetch takes a few hundred milliseconds at most. The ruleset's 250 ms speed grace (`g`) exists to absorb exactly this, so a slower phone isn't punished for its network (ADR-0005).
- The correct slot isn't in the response. It appears only in the close broadcast and in later snapshots.

## Commands

Commands are server actions that run the four steps in the [repository structure](01-repo-structure.md#server-actions-are-thin): validate, authorize, decide, persist. Every write function is executable only by the server; reads and the heartbeat are the only functions players call directly, with membership checked inside ([security model](06-security-model.md#functions)).

| Command | Caller | Engine | Persists through | Errors (copy keys) |
|---|---|---|---|---|
| `createRoom(settings, profile)` | Anyone signed in | — | `create_room` | `rateLimited` |
| `peekRoom(code)` | Anyone signed in | — | none: reads `rooms` and `room_players` with the admin client, returning only the taken avatars and, for a returning player, their own name; counts against the join limit | `join.error.notFound` · `.full` · `.ended` · `.rateLimited` · `state.removed.title` |
| `joinRoom(code, profile)` | Anyone signed in | `firstEligibleRound` when a game is running | `join_room`, then `add_late_player` if needed | `join.error.notFound` · `.full` · `.ended` · `.rateLimited` · `join.nickname.rejected` · `setup.player.nameTaken` · `setup.player.taken` |
| `updateSettings(settings)` | Host, in lobby or results | `drawTeamNames` when Teams is on | `update_settings` | — |
| `pickTeam(slot)` | Player, in lobby or results, Teams on in pick mode (ADR-0037) | — | `pick_team` | — |
| `newTeamNames()` | Host, in lobby or results, Teams on | `drawTeamNames` | `set_team_names` | — |
| `removePlayer(playerId)` | Host | — | `remove_player` | — |
| `leaveRoom()` | Player | — | `leave_room` (passes the host on) | — |
| `checkHost()` | Any member | — | `transfer_host_if_absent` | — |
| `startGame()` | Host | `planGame`, with a seed from `node:crypto` stored on the game; in a team room, `balanceTeams` or the picks with `teamForLateJoiner` for the rest | `load_game_start`, then `start_game` | `lobby.needPlayers` · `setup.host.notEnough` (the categories can't fill the game) · `lobby.teamNeedsPlayer` |
| `submitAnswer(roundId, choice)` | Eligible player | `closeRound` if this was the last answer | `submit_answer`, then possibly `apply_round_result` | `question.tooLate` |
| `closeRound(roundId)` | Any member | `closeRound`, then `scoreTeams` in a team game | `load_round_for_close`, then `apply_round_result`; on `stale` it loads and scores again, up to 3 times | none: returns `applied`, `closed` (already closed) or `too_early` (the phone waits) |
| `voteRematch()` | Game player, in results | — | `vote_rematch` | — |
| `submitFeedback()` | Game player, after the game finished | — | `submit_feedback` | — |
| `get_room_snapshot(code)` | Member (direct call) | — | — | not a member |
| `get_round_question(roundId)` | Member (direct call) | — | — | `retryAfterMs` |
| `heartbeat(roomId)` | Member (direct call, every 15 s) | — | `heartbeat` | — |

All write functions are called with the server's secret key and the user id from the verified session; players can't execute them at all ([environments](03-environments-and-secrets.md#why-the-server-needs-the-secret-key-at-all-p7)).

Functions raise errors as their message. A dotted message is a copy key the phone shows (`join.error.full`, `state.removed.title`). A snake_case message means the request doesn't fit the room's state, which a phone with a current snapshot never sends: `not_a_member`, `not_host`, `already_running`, `already_answered`, `not_in_results`, `cannot_remove_self`, `not_found`, `settings_locked`, `invalid_choice`, `plan_mismatch`. The phone fetches a snapshot and carries on, showing `state.error` only if that fails. `apply_round_result` returns `applied`, `closed` (already closed: a no-op), `too_early` or `stale` instead of raising.

## Engine API

The public surface of `@quizcrown/game-engine`. Times are epoch milliseconds passed in by the caller; the seed is a number. Every function is pure and deterministic.

```ts
// Rulesets: frozen data, looked up by id and version (ADR-0005)
export const classicV1: Ruleset;
export function getRuleset(ref: { id: string; version: number }): Ruleset;

// Start: choose and order questions, shuffle options, set up players
export function planGame(input: {
  ruleset: Ruleset;
  settings: GameSettings;            // contracts; values checked against ruleset.game
  seed: number;
  candidates: CandidateQuestion[];   // id, categoryId, difficulty, ageRating, lastSeenAt | null
  players: string[];                 // connected players, in join order
}): GamePlan;                        // { rounds: { roundNo, questionId, optionOrder }[], players: PlayerState[] }
// Throws NotEnoughQuestionsError { available, needed } when the categories can't fill the game,
// even after topping up from other difficulties. The host is asked to add categories.

// Close: score one round and decide what happens next
export function closeRound(input: {
  ruleset: Ruleset;
  questionCount: number;
  round: { roundNo: number; revealedAt: number; endsAt: number; timeLimitMs: number; correctChoice: number };
  players: PlayerState[];            // every game player, with firstRoundNo
  answers: { playerId: string; choice: number; receivedAt: number }[];
  eligible?: string[];               // in the round, active and connected; for "Everyone got it!"
}): RoundOutcome;
// RoundOutcome = {
//   results:   { playerId, outcome, tMs, speedPoints, streakPoints, points, streak }[]
//              one per player in the round; outcome 'missed' for no answer
//   players:   PlayerState[]        score, streak, bestStreak, correctCount, correctTMs,
//                                   rank, prevRank, halftimeRank (input order)
//   summary:   { counts: [n, n, n, n], gotIt: n, moment: Moment | null }
//   next:      { kind: 'round', roundNo } | { kind: 'finish', awards: Award[] }
//   schedule:  { introDelayMs, introMs, timeLimitMs } | null   offsets; the database adds them to now()
// }

// Late join
export function firstEligibleRound(rounds: { roundNo: number; introAt: number | null }[], now: number): number | null;
export function latePlayerState(players: PlayerState[], playerId: string, firstRoundNo: number): PlayerState;

// Building blocks, exported for tests and for replays
export function scoreAnswer(ruleset: Ruleset, a: ScoreInput): ScoredAnswer;
export function rankPlayers(players: RankInput[]): Standing[];
export function pickMoment(ruleset: Ruleset, input: { allCorrect: boolean; players: PlayerState[] }): Moment | null;
export function computeAwards(ruleset: Ruleset, players: PlayerState[]): Award[];
```

A second entry point, `@quizcrown/game-engine/display`, holds the few pure helpers the browser needs and nothing that scores: `beatAt(pacing, game, round, now)` (which screen to show and until when), `secondsLeft(endsAt, now)` and `estimateMinutes(pacing, settings)` for host setup. It is the only part of the engine client code may import, and a lint rule stops it importing the rest of the engine ([lint rules](02-tooling-and-ci.md#enforcing-the-architecture)).

**Rules the design left open, settled in milestone 1.1:**

- **Question order:** no repeats while anything is unseen. Questions none of the players has seen come first, taking the chosen categories in turn, at every level before any repeat: the host's level first, then the nearest (Easy tops up with medium then hard; Hard with medium then easy). Only when the chosen categories hold no unseen question do repeats come in, the host's level first and the least recently seen first. "Seen" follows each player's device across every room they've played in.
- **Fair for the world ([ADR-0026](../adr/0026-content-standard.md)):** at most 1 in 10 questions from any one country or world region (1 in games of 5 or 10, 2 in a game of 20); a country also counts against its region, and `global` questions count against nothing. A question that would break the cap is skipped, never squeezed in.
- **Award ties:** when an award's own measure ties, it goes to the better final rank, then the lower player id. Brainiac needs more than 0 points; Unlucky Genius needs at least one correct answer.
- **Moment ties:** the better rank after the round, then the lower player id. Round 1 has no climbs, since everyone starts tied first.

### `classic@v1` completed

ADR-0005 fixes the scoring. The design guide (§13 and §14) adds pacing and award thresholds, which belong in the same ruleset. `classic@v1` hasn't been published in code yet, so these values complete version 1 rather than change it. Once Phase 1 ships it, the ruleset is frozen.

| Group | Values |
|---|---|
| Game | 5 / 10 / 15 / 20 questions (default 10); time limit 10 / 15 / 20 / 30 s (default 20) |
| Scoring | As in ADR-0005: base 1000, speed up to 500, `g` 250 ms, acceptance grace 500 ms, streak +100 up to +500 |
| Pacing | intro 3,000 ms · reveal 5,000 · board 5,000 · podium 6,000 · each award 1,500 · close fallback 1,500 |
| Brainiac | Highest score (after the tie-break) |
| Speed Demon | Lowest mean `t` on correct answers; at least 3 correct |
| Comeback King | Biggest rank gain from halftime (after round ⌊n/2⌋) to the end; at least 2 places |
| Unlucky Genius | Most correct answers outside the top 3; at least 4 players; tie-break lower total `t` on correct answers |
| Moment | Everyone correct → biggest climb (≥ 2 places) → longest active streak (≥ 3) → none. Ties go to the better-ranked player |

### `daily@v1`: the Daily's rules

The Daily ([ADR-0024](../adr/0024-daily-challenge.md)) has its own frozen ruleset, `daily@v1`, in `packages/game-engine/src/rulesets/daily-v1.ts`, checked by the `DailyRuleset` contract. Each answer is scored by `classic@v1`'s `scoreAnswer`, so a Daily answer earns exactly what a room answer does. The screens it serves are in the design guide, §16.

| Group | Values |
|---|---|
| Round | 7 questions on a 2 easy / 3 medium / 2 hard curve, easiest first; question 7 is the world stumper; 20 s each |
| Result squares | Right, right and fast (locked within 5 s, after the grace `g`), not this time, missed (late answers too) |
| Streak | One free freeze per ISO week (Monday to Sunday), used automatically: each missed day needs a freeze from its own week, or the streak starts again at 1. Catch-up: yesterday's Daily, once, never extending the streak |
| World stats | Hidden under 50 first answers (or 50 players for the standing). "Only {n}% got this" at 35% or fewer. Player count shown from 500, rounded down to a hundred past 10,000 |
| Standing | "Top {n}%" in the top half (at least 1%); "Better than {n}%" below it; nothing rather than "better than 0%" |
| 3 things you learned | Wrong and missed answers first, then right ones; lowest world rate first (unrated last), then the later question |
| Classic mix | When no Daily is written for a date: family-safe, the curve, calibrated questions first, at most 1 from a country or region and 2 from a category, the lowest-rate hard question last, a short level borrowed from the nearest; seeded with the date |
| Schedule guard | Alerts when fewer than 14 consecutive days from today have a written Daily |

**Dates and time zones.** Every function takes the instant from the database clock and an IANA zone, and uses the runtime's own time-zone data through `Intl` (allowed in the engine: it reads no clock). `resolveDay` decides a player's Daily date:
- The first zone a player uses on a day is kept for that whole day, so changing the phone's zone can't unlock tomorrow early.
- Once that day ends there, the reported zone takes over, so travel works day to day.
- A player's date never goes back: no Daily is offered twice.
- `isLiveSomewhere` checks that a date is today somewhere from UTC−12 to UTC+14.
- `msUntilNextDay` finds the next local midnight, handling 23- and 25-hour days.

Property tests cover the date line, half- and quarter-hour zones, and daylight saving in both hemispheres.

**Calibrated difficulty ([ADR-0025](../adr/0025-answer-stats-and-analytics.md)).** `calibratedDifficulty` is the author's label until 200 first answers, then Easy at 70% right or more, Hard under 35%, Medium between (`calibrationV1`). Rooms switch to it with the answer-stats work.

```ts
export const dailyV1: DailyRuleset;
export function getDailyRuleset(version: number): DailyRuleset;
export function resolveDay(i: { atMs; timeZone; recorded: { timeZone; date } | null }): { date; zone };
export function isLiveSomewhere(date: LocalDate, atMs: number): boolean;
export function dailyNumber(date: LocalDate, launch: LocalDate): number | null;
export function msUntilNextDay(atMs: number, timeZone: string): number;
export function playStreak(rules, state: StreakState, date): { state; frozen; restarted; newBest };
export function viewStreak(rules, state: StreakState, today): { current; best; playedToday; atRisk; freezing };
export function canCatchUp(rules, i: { today; date; attempted }): boolean;
export function resultGrid(rules, answers: DailyAnswer[]): DailySquare[];
export function pickLearned(rules, answers: DailyAnswer[]): string[];      // question ids
export function worldStanding(rules, i: { above; below; players }): WorldStanding;
export function worldSplit(rules, i: { picks: number[]; missed; correct }): WorldSplit;
export function playerCount(rules, players: number): number | null;
export function planDailyMix(i: { rules; candidates: MixCandidate[]; seed }): DailyRound[];
export function dailyOptionOrders(seed: number, count: number): OptionOrder[];
export function scheduleCover(rules, today, scheduled: LocalDate[]): { daysAhead; alert };
export function calibratedDifficulty(i: { authored; answered; correct }): Difficulty;
```

## Contracts

The main shapes in `@quizcrown/contracts`. Each is a Zod schema; the types are inferred.

```ts
// The one thing every screen renders from
type RoomSnapshot = {
  v: 1;
  stateVersion: number;
  serverNow: number;
  room: { id; code; status: 'lobby' | 'playing' | 'results' | 'closed'; hostPlayerId; settings: RoomSettings };
  me: { playerId; isHost: boolean; inGame: boolean; firstRoundNo: number | null } | null;
  players: { id; nickname; avatar: Avatar; status: 'active' | 'left' | 'removed'; connected: boolean }[];
  game: null | {
    id; seq; questionCount; categories; pacing: Pacing; status: 'playing' | 'finished' | 'abandoned';
    round: null | {                   // the current or latest round
      id; no; introAt; revealedAt; endsAt; closedAt: number | null; timeLimitMs;
      question: null | { text; options: [string, string, string, string]; categoryId; difficulty };  // null before revealedAt
      answered: number; eligible: number;
      myChoice: number | null;
    };
    result: RoundResult | null;       // the latest closed round
    standings: Standing[];            // rank, prevRank, score, streak, rightAnswers, bestStreak
    final: null | { awards: Award[] };
    rematchVotes: PlayerId[];
  };
};

type RoundResult = {
  roundId; no; correctChoice; explanation;
  counts: [number, number, number, number]; gotIt: number;
  players: { playerId; correct: boolean; points; speedPoints; streakPoints; streak }[];  // no one else's choice
  moment: Moment | null;
  next: { introAt: number } | { finishedAt: number };
};
```

### Broadcast messages

One private channel per room, `room:{roomId}`, sent from inside the database functions with `realtime.send`. Every message except `round.answered` carries `stateVersion`. The schemas live in `packages/contracts/src/events.ts`; Realtime adds an `id` key to each payload, which the schemas drop.

| Event | Sent by | Payload | Phone does |
|---|---|---|---|
| `room.changed` | join, leave, remove, settings, host change | `{ stateVersion }` | Fetch a snapshot (lobby changes are rare and small) |
| `round.answered` | `submit_answer` | `{ roundId, answered, eligible }` | Update "X of Y answered". No choice is ever included |
| `round.closed` | `apply_round_result` | `{ stateVersion, closedAt, result: RoundResult, standings: StandingEntry[] }` | Show the reveal at `closedAt` |
| `game.started` | `start_game` | `{ stateVersion }` | Fetch a snapshot |
| `rematch.voted` | `vote_rematch` | `{ playerId, votes, stateVersion }` | Update the meter |
| `player.removed` | `remove_player` | `{ playerId, stateVersion }` | That player's phone shows the removed screen; the others fetch a snapshot |

Broadcasts are hints (ADR-0004). A phone applies a message only if its `stateVersion` is exactly one more than its own (or it's a `round.answered` count for the current round). On any gap, or after reconnecting, it fetches a snapshot.

### Presence and connection

| | Presence (Realtime) | Heartbeat (`last_seen_at`) |
|---|---|---|
| Reported by | Each phone, about itself | Each phone, through a database call |
| Trusted for | The lobby grid's "Reconnecting…" tags, and when to ask the server about an absent host | "Connected" in server rules: start, all answered, host transfer |
| Why both | Instant, but unverified | Slower, but the server checks the session |

The room runtime (`apps/web/src/room/`) puts these together:

- A player shows as online by Presence once their phone has appeared in it. Until then (just joined, or before the first sync) the snapshot's `connected`, from the heartbeat, decides, so a new arrival doesn't flash "Reconnecting…".
- Join, leave and host-change toasts come from comparing consecutive snapshots, not from Presence, so they follow what the server recorded.
- The phone subscribes, then fetches a snapshot on every (re)subscribe, so nothing sent in between is missed. While the channel is down the screen dims under a "Reconnecting…" banner, with Reload after 20 s.
- Every snapshot fetch, heartbeat and question fetch returns the database's time; the phone keeps the sample with the fastest round trip as its clock estimate (`clock.ts`). The screen re-reads it five times a second and picks the beat from the snapshot's times (`game-view.ts`), so phones agree on what to show without messages.
- `round.closed` is applied straight from the broadcast when it's exactly the next state, so every phone's reveal starts together; a snapshot fetch follows for the next round. `round.answered` updates "X of Y answered".
- The question is fetched at `revealedAt`, never before; a phone that's early is told when to ask again (`retryAfterMs`).
- The heartbeat runs every 15 s while the page is visible, and once more (with a snapshot) when it becomes visible again. The screen stays awake (Wake Lock) while in the room.

## Sequences

### Join and late join

```mermaid
sequenceDiagram
  participant P as Phone
  participant S as Server action
  participant D as Database
  P->>S: joinRoom(code, nickname, avatar)
  S->>S: validate (contracts), nickname filter, rate limit
  S->>D: join_room(verified user id, ...)  secret key
  D-->>S: player id, room status, rounds' intro times
  alt a game is running
    S->>S: engine.firstEligibleRound(rounds, now)
    S->>D: add_late_player(game, player, roundNo)  (rechecks the intro hasn't started)
  end
  D-->>P: broadcast room.changed
  P->>D: get_room_snapshot(code), subscribe to room:{id}
```

### Answer, then the last answer closes the round

```mermaid
sequenceDiagram
  participant P as Phone
  participant S as Server action
  participant E as Engine
  participant D as Database
  P->>S: submitAnswer(roundId, choice)
  S->>D: submit_answer  (secret key: member, eligible, within ends_at + grace, unique)
  D-->>P: broadcast round.answered {answered, eligible}
  D-->>S: received_at, allAnswered
  opt allAnswered
    S->>D: load_round_for_close  (round, answers, players, key)
    S->>E: closeRound(...)
    E-->>S: RoundOutcome
    S->>D: apply_round_result(outcome, answer count, latest received_at)
    D->>D: lock round, recheck, write, schedule next, log event
    D-->>P: broadcast round.closed (to everyone)
  end
```

### Deadline close and reconnect

```mermaid
sequenceDiagram
  participant H as Host phone
  participant O as Other phones
  participant S as Server action
  participant D as Database
  Note over H,O: ends_at + grace passes
  H->>S: closeRound(roundId)
  S->>D: engine result via apply_round_result
  D-->>H: broadcast round.closed
  D-->>O: broadcast round.closed
  Note over O: a phone that missed it falls back after 1.5 s
  O->>S: closeRound(roundId)
  S->>D: apply_round_result → no-op (already closed)
  O->>D: get_room_snapshot → renders the reveal
```

### Rematch

```mermaid
sequenceDiagram
  participant P as Players
  participant H as Host
  participant S as Server action
  participant D as Database
  P->>S: voteRematch()
  S->>D: vote_rematch  (logged: the success metric)
  D-->>H: broadcast rematch.voted {votes}
  H->>S: startGame()
  S->>D: candidates with the room's question history
  S->>S: engine.planGame(seed)  unseen questions first
  S->>D: start_game → new game, seq + 1, round 1 scheduled
  D-->>P: broadcast game.started
```

## Edge cases

| Case | Behaviour |
|---|---|
| Two phones close the same round | One wins; the other is a no-op |
| An answer races an early close | The close sees a changed answer set, returns `stale`, and rescores |
| Answer 300 ms after `ends_at` | Accepted (grace 500 ms): `t` clamps to T, so it scores 1000 + streak, no speed points |
| Answer 600 ms after `ends_at` | Refused; the phone shows "Too late" |
| Phone clock off by minutes | Display only uses the offset; scoring uses database times |
| Everyone's phone locks mid-round | The game waits; the first phone back closes the overdue round, and the next one is scheduled from then |
| Host's phone dies mid-game | The game carries on; host passes in the results if the host stays absent |
| A tab sleeps in the background | It fetches a snapshot when it wakes, and lands on the right screen |
| Not enough fresh questions | The engine repeats the least recently seen ones; the game always starts |
| A room nobody uses | `pg_cron` closes rooms idle for 2 hours and marks their running games `abandoned` (SQL-only cleanup, ADR-0004) |
