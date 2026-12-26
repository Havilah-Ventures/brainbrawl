# 4. Data model

The Postgres schema for Phase 1. It implements [ADR-0004](../adr/0004-game-authority-boundary.md) (Postgres stores state and enforces locking, never computes scores), [ADR-0005](../adr/0005-scoring-ruleset.md) (games record their ruleset), [ADR-0006](../adr/0006-guest-identity.md) (players are anonymous auth users), [ADR-0007](../adr/0007-ai-question-pipeline.md) (the question record) and [ADR-0008](../adr/0008-avatar-model.md) (the avatar model).

The SQL below is a **draft for review**, not a migration. Phase 0 and Phase 1 turn it into migration files, adding the RLS policies and functions from [step 3](README.md#documents) in the same migrations.

## Conventions

| Rule | Why |
|---|---|
| `uuid` primary keys from `gen_random_uuid()`, except lookup tables and the event log | No guessable ids in URLs or payloads |
| `timestamptz` everywhere, always set from `now()` inside a function | The database clock is the only clock (ADR-0004) |
| `text` with a `check` constraint instead of Postgres enums | Adding a value is a one-line migration, with no enum-alteration limits |
| Columns that only the engine decides are written only by result functions | A score is never computed in SQL or in the browser |
| Every table has RLS enabled in the migration that creates it | No table ever exists without policies (step 3) |
| Deleting a room deletes everything in it (`on delete cascade`) | Retention is one `delete` (ADR-0009) |

## Overview

```mermaid
erDiagram
    categories ||--o{ questions : contains
    rooms ||--o{ room_players : has
    rooms ||--o{ games : runs
    rooms ||--o{ game_events : logs
    games ||--o{ game_players : scores
    games ||--o{ rounds : has
    games ||--o{ rematch_votes : collects
    games ||--o{ game_feedback : rated_in
    room_players ||--o{ game_players : plays
    room_players ||--o{ answers : gives
    rounds ||--o{ answers : receives
    questions ||--o{ rounds : asked_in
    daily_puzzles ||--o{ daily_questions : has
    questions ||--o{ daily_questions : asked_in
    daily_puzzles ||--o{ daily_attempts : played_in
    daily_attempts ||--o{ daily_answers : has
```

| Table | One row per | Written by |
|---|---|---|
| `categories` | Launch category (8) | Seed |
| `questions` | Curated question | Seed (Phase 2: the review tool) |
| `rooms` | Room code | Room functions |
| `room_players` | Person in a room | Join, leave, remove, heartbeat |
| `games` | Game in a room (the first, then each rematch) | Start and result functions |
| `game_players` | Player in a game: score, streak, rank | Result functions only (engine output) |
| `game_teams` | Team in a game: name, score, rank (ADR-0037) | Start and result functions (engine output) |
| `rounds` | Question in a game | Start and result functions |
| `answers` | Answer to a round | `submit_answer`; result columns by the result function |
| `rematch_votes` | "I want a rematch" tap | Vote function |
| `game_feedback` | Player's rating of a finished game (Playtest 1) | `submit_feedback` |
| `game_events` | Something that happened | Every write function, append-only |
| `metrics_daily` | Day of anonymous totals | Nightly roll-up |
| `rate_limits` | Key and time window | `hit_rate_limit` ([security](06-security-model.md#rate-limits)) |
| `mailing_list` | Adult who asked for news (ADR-0019), not linked to any player | `join_mailing_list` |
| `daily_settings` | The one row: Daily #1's date | The owner, at launch |
| `daily_puzzles` | Daily, by calendar date: theme, source, timer | Seed (written Dailies), `daily_schedule_mix` |
| `daily_questions` | Question of a Daily, in play order, with the day's option order | Same |
| `daily_players` | Player's recorded zone and streak (ADR-0024) | `daily_start`, `daily_finish` (engine output) |
| `daily_attempts` | Player's one attempt at a Daily | `daily_start`, `daily_finish` |
| `daily_answers` | Question of an attempt: opened, answered, scored | `daily_open_question`, `daily_submit_answer`, `daily_apply_answer` |
| `question_stats` | Question and mode: anonymous first-answer totals (ADR-0025) | Triggers when a round closes or a Daily answer is scored |
| `question_firsts` | Player and question they've been shown, so only a first answer counts | Same |

## Content

### `categories`

```sql
create table categories (
  id    text primary key check (id ~ '^[a-z][a-z-]{1,23}$'),  -- 'general', 'movies-tv'
  sort  smallint not null unique
);
```

Display names are UI copy (`category.{id}`), not data, so they stay in the copy module with the rest of the text.

### `questions`

The full ADR-0007 record, so Phase 2's AI pipeline needs no migration.

```sql
create table questions (
  id                   uuid primary key default gen_random_uuid(),
  ref                  text not null unique check (ref ~ '^[a-z]+-[0-9]{4}$'),  -- 'gk-0001', stable in seed files
  category_id          text not null references categories,
  text                 text not null check (char_length(text) between 10 and 140),
  options              text[] not null,       -- 4, or 2 for true or false, or none for closest number
  correct_index        smallint,             -- null for closest number
  explanation          text not null check (char_length(explanation) <= 200),
  source_url           text not null check (source_url ~ '^https://'),
  source_quote         text not null,
  difficulty_declared  text not null check (difficulty_declared in ('easy', 'medium', 'hard')),
  difficulty_observed  real,                -- learned from play (share answered correctly)
  age_rating           text not null check (age_rating in ('all', 'adult')),
  locale               text not null default 'en',
  tags                 text[] not null default '{}',
  generation_model     text,                -- null for hand-written questions
  prompt_version       text,
  verifier_model       text,
  verification_status  text not null default 'manual'
                       check (verification_status in ('manual', 'verified', 'flagged', 'failed')),
  confidence           real,
  reviewer_id          uuid,
  reviewer_notes       text,
  status               text not null default 'draft' check (status in ('draft', 'approved', 'retired')),
  created_at           timestamptz not null default now(),
  approved_at          timestamptz,
  -- ADR-0037: the type, a closest-number answer, a picture or sound
  type                 text not null default 'choice'
                       check (type in ('choice', 'trueFalse', 'closest', 'picture', 'sound')),
  answer_value         numeric,              -- closest number: the answer
  unit                 text,                 -- closest number: 'm', 'km', 'years'
  decimals             smallint,             -- closest number: places a guess may have, 0–3
  alt_answer           text,                 -- closest number: '19,341 ft', shown at the reveal
  asset_path           text,                 -- 'pictures/<32 hex>.webp' or 'sounds/<32 hex>.mp3'
  asset_alt            text,                 -- alt text, or the sound described
  asset_licence        text,
  clip_ms              integer,              -- sound: 1–10 s, added to the clock
  check (status <> 'approved' or approved_at is not null)
  -- plus a check per type: options and key, the number answer, the file (migration 20270101090000)
);
create index questions_pick on questions (category_id, difficulty_declared) where status = 'approved';
```

- **Clients can never read this table** (ADR-0004). Players see a question only through the round functions, and only after `revealed_at`.
- **Family-friendly on** draws only `age_rating = 'all'`. Off draws both.
- The host's **Mixed** difficulty draws from all three levels; **Easy** draws easy; **Hard** draws hard, topped up with medium if needed.
- Options are stored in authored order with the right one at `correct_index`. Each round shuffles them ([`rounds.option_order`](#rounds)), so the right answer isn't always A.
- **Types** ([ADR-0037](../adr/0037-rounds-teams-and-reactions.md)): `choice` is four answers, every question until ADR-0037 and still the default. `trueFalse` has the options `{True,False}` in that order, never shuffled. `closest` has no options and no key: its answer is `answer_value`, in `unit`, which the question names, and like `correct_index` it never reaches a phone before the round closes. `picture` and `sound` are four answers under a file in the public `question-assets` Storage bucket, named at random so the name never gives the answer away, with alt text or a description that is read with the question. A check per type keeps each row whole.
- **The Daily stays four answers** (ADR-0024): `daily_mix_candidates` draws `choice` only, and a trigger on `daily_questions` refuses any other type. Rooms and solo draw `choice` only until the game plays the others ([ADR-0037](../adr/0037-rounds-teams-and-reactions.md), behind `ROUNDS`).

### Question bank files

Curated questions live in the repo as `supabase/seed/questions/{category}.json`, reviewed in PRs like code:

```json
{
  "ref": "gk-0001",
  "text": "Which planet has the most known moons?",
  "options": ["Saturn", "Jupiter", "Uranus", "Neptune"],
  "correct": 0,
  "explanation": "Saturn passed Jupiter in 2023 and has well over 100 confirmed moons.",
  "source": { "url": "https://…", "quote": "…" },
  "difficulty": "medium",
  "ageRating": "all",
  "regions": ["global"],
  "tags": ["space"]
}
```

`regions` ([ADR-0026](../adr/0026-content-standard.md)) is `["global"]`, or the ISO country codes (`["NG"]`, `["NG", "GH"]`) or world regions (`["africa"]`) a question needs knowledge of. A question is tagged with a country only when it needs knowledge specific to that country; things known around the world stay `global`, wherever they come from. The ten world regions and the country-to-region table are in `packages/contracts/src/regions.ts` (UN M49, with Iran in the Middle East and the Caribbean in Latin America). The `questions.regions` column checks the shape and defaults to `{global}`. Single-country questions over the cap go to an opt-in regional pack: `status: "retired"` with a `pack-<name>` tag (`pack-africa`, `pack-gb`, `pack-us`), kept in the bank until packs can be switched on.

A question without `type` is four answers. The other types replace `options` and `correct`:

```json
{ "type": "trueFalse", "text": "Mount Kilimanjaro is the highest mountain in Africa.", "answer": true }
{ "type": "closest", "text": "How tall is Mount Kilimanjaro, in metres?", "answer": 5895, "unit": "m",
  "decimals": 0, "altAnswer": "19,341 ft" }
{ "type": "picture", "options": [...], "correct": 2,
  "picture": { "file": "pictures/<32 hex>.webp", "alt": "…", "licence": "…" } }
{ "type": "sound", "options": [...], "correct": 0,
  "sound": { "file": "sounds/<32 hex>.mp3", "alt": "…", "licence": "…", "clipMs": 6000 } }
```

Each also carries the shared fields above (`ref`, `explanation`, `source`, `difficulty`, `ageRating`, `regions`, `tags`). Picture and sound files live in `supabase/seed/assets/`, at most 60 KB for a picture and 80 KB for a sound. A Daily's questions are four answers only.

`pnpm seed:build` validates every file against the `contracts` question schema (lengths, exactly four distinct options, an `https` source and a quote) and regenerates `seed.sql`, which upserts by `ref`. It also fails the build if any country is over about 2% of a category's live questions (rounded up), or if a category on its own can't fill a 20-question family-friendly game within the per-game region cap, or if the correct answer sits in any one slot (A–D) for fewer than 20% or more than 30% of a category's live questions (ADR-0026 rule 8), counted over four-answer, picture and sound questions; if a category's true-or-false questions (from 10) are true less than 40% or more than 60% of the time; or if a picture or sound file is missing or over its size. It prints each category's share by world region. A question is retired by setting `"status": "retired"`, never by deleting it, so past games can still be replayed.

## Rooms and players

### `rooms`

```sql
create table rooms (
  id                uuid primary key default gen_random_uuid(),
  code              text not null check (code ~ '^[2-9A-HJKMNPR-Z]{6}$'),  -- 30 symbols: no 0/O/Q, 1/I/L
  status            text not null default 'lobby'
                    check (status in ('lobby', 'playing', 'results', 'closed')),
  host_player_id    uuid,                -- fk to room_players, added below (deferrable)
  settings          jsonb not null,      -- RoomSettings from contracts; editable until a game starts
  current_game_id   uuid,                -- fk to games, added below
  state_version     bigint not null default 0,   -- +1 on every change; carried by snapshots and broadcasts
  created_by        uuid not null references auth.users on delete cascade,
  created_at        timestamptz not null default now(),
  last_activity_at  timestamptz not null default now(),
  closed_at         timestamptz,
  check ((status = 'closed') = (closed_at is not null))
);
create unique index rooms_code_live on rooms (code) where status <> 'closed';
create index rooms_idle on rooms (last_activity_at) where status <> 'closed';
```

- **Codes are unique only among open rooms,** so a closed room's code can come back later. 30⁶ ≈ 730 million codes keeps collisions rare; `create_room` retries on a clash.
- `settings` is JSON because it is validated as a whole by one `contracts` schema and copied whole into each game. Its shape is contracts `GameSettings`: `{ categories: string[1..8], difficulty: 'easy'|'mixed'|'hard', questionCount: 5|10|15|20, timeLimitMs: 10000|15000|20000|30000, familyFriendly: boolean }`, with a `check` on the keys as a second line of defence. Times are milliseconds everywhere, as in the engine.
- **Status:** `lobby` (before the first game) → `playing` → `results` (final screen, rematch vote) → `playing` again on a rematch. `closed` is final.
- **`team_names text[]`** (ADR-0037, design guide §22 R7): 2–4 names from our own list (`TeamName` in contracts), in slot order, while `settings.teams` is on; null otherwise and always in a solo room. The server draws them with the engine's `drawTeamNames` and `update_settings` or `set_team_names` stores the first, as many as there are teams, when the room has none, the count changed, or the host taps *New names*.

### `room_players`

```sql
create table room_players (
  id                uuid primary key default gen_random_uuid(),
  room_id           uuid not null references rooms on delete cascade,
  user_id           uuid not null references auth.users on delete cascade,
  nickname          text not null check (char_length(nickname) between 2 and 16),
  nickname_key      text not null,       -- normalised for uniqueness: NFKC, lower case, single spaces
  avatar            jsonb not null,      -- ADR-0008 Avatar; Phase 1 accepts only { kind: 'preset', presetId }
  avatar_preset_id  text generated always as (Avatar ->> 'presetId') stored,
  status            text not null default 'active' check (status in ('active', 'left', 'removed')),
  joined_at         timestamptz not null default now(),
  last_seen_at      timestamptz not null default now(),
  left_at           timestamptz,
  removed_at        timestamptz,
  unique (room_id, user_id)
);
create unique index room_players_name on room_players (room_id, nickname_key) where status = 'active';
create unique index room_players_avatar on room_players (room_id, avatar_preset_id) where status = 'active';

alter table rooms add foreign key (host_player_id) references room_players deferrable initially deferred;
```

- **One row per person per room.** `unique (room_id, user_id)` makes rejoining a reconnect, never a duplicate (ADR-0006). Coming back after leaving sets `status` back to `active` and keeps the score.
- **Names and avatars are unique among active players.** Two "Sam"s or two Hoots on one leaderboard would confuse everyone. The partial indexes make this race-free: two people tapping the same avatar at once can't both get it.
- **Nicknames:** 2–16 characters of letters (any language), digits, spaces and `.'_-`, checked against the filter on the server (ADR-0009, step 3). No emoji in Phase 1.
- `last_seen_at` is refreshed by a heartbeat every 15 s while the page is visible. It is the server's view of who is connected; Realtime Presence is the client's view and drives the UI only ([game flow](05-game-flow.md#presence-and-connection)).
- **Removed players** can't rejoin until the room starts a later game: `join_room` refuses while `removed_at` is newer than the current game's start.
- **`team_slot smallint`** (0–3, ADR-0037): the team this player picked, a slot in `rooms.team_names`, so new names keep every pick. Set by `pick_team` in pick mode only; cleared when Teams turns off, the server balances, or the room has fewer teams.

## Games

### `games`

```sql
create table games (
  id               uuid primary key default gen_random_uuid(),
  room_id          uuid not null references rooms on delete cascade,
  seq              smallint not null,           -- 1 = first game in the room, 2 = first rematch…
  ruleset_id       text not null,               -- 'classic'
  ruleset_version  smallint not null,           -- 1
  settings         jsonb not null,              -- frozen copy of rooms.settings at start
  pacing           jsonb not null,              -- the ruleset's pacing, copied so snapshots can carry it
  answer_grace_ms  integer not null,            -- the ruleset's acceptance grace, enforced by submit_answer
  seed             bigint not null,             -- question order and option shuffles; replays exactly
  question_count   smallint not null,
  status           text not null default 'playing' check (status in ('playing', 'finished', 'abandoned')),
  started_at       timestamptz not null default now(),
  finished_at      timestamptz,
  awards           jsonb,                       -- engine output when the game finishes
  unique (room_id, seq)
);
alter table rooms add foreign key (current_game_id) references games;
```

The seed comes from the server's cryptographic random generator and goes into the engine as a number, so the engine stays deterministic and an old game can be rebuilt exactly (ADR-0005).

### `game_players`

The live leaderboard. Every column except the keys is engine output.

```sql
create table game_players (
  game_id         uuid not null references games on delete cascade,
  player_id       uuid not null references room_players on delete cascade,
  first_round_no  smallint not null default 1,   -- later for late joiners
  score           integer  not null default 0,
  correct_count   smallint not null default 0,
  streak          smallint not null default 0,   -- current run of correct answers
  best_streak     smallint not null default 0,
  correct_t_ms    integer  not null default 0,   -- sum of t on correct answers: the tie-break
  rank            smallint,
  prev_rank       smallint,                      -- for the movement arrows
  halftime_rank   smallint,                      -- for Comeback
  -- classic@v3's new awards (ADR-0037); left at their defaults by older rulesets
  answered_count   smallint not null default 0,  -- Steady Hand
  halftime_score   integer,                      -- Late Bloomer
  fastest_t_ms     integer,                      -- Lightning
  fastest_round_no smallint,
  bold_count       smallint not null default 0,  -- Bold Guess
  team_slot        smallint,                     -- a team game (ADR-0037): fk (game_id, team_slot) to game_teams
  primary key (game_id, player_id)
);
```

### `game_teams`

A team game's teams (ADR-0037, design guide §22 R8). Every column except the keys and the name is engine output.

```sql
create table game_teams (
  game_id    uuid not null references games on delete cascade,
  slot       smallint not null check (slot between 0 and 3),   -- its slot in rooms.team_names
  name       text not null,
  score      integer not null default 0,   -- the sum of each round's average of its members' points
  rank       smallint not null default 1,
  prev_rank  smallint,
  primary key (game_id, slot)
);
```

- **`start_game`** stores the teams and each player's team from the plan, after checking them against the room: a team room only (never solo or a crown room), its names in order, every player on a team, every team with a player, and in pick mode every pick kept.
- **`apply_round_result`** stores the engine's `scoreTeams` output with the round; a team game's round must come with its teams.
- **Late joiners** join the smallest team (`teamForLateJoiner`), sent by the server to `add_late_player`.

### `rounds`

```sql
create table rounds (
  id              uuid primary key default gen_random_uuid(),
  game_id         uuid not null references games on delete cascade,
  round_no        smallint not null,
  question_id     uuid not null references questions,
  option_order    smallint[] not null,  -- display slot → authored option: 4 shuffled, {0,1} for true or false, {} for closest
  time_limit_ms   integer not null,     -- the room's, plus a sound's clip or a picture's extra (ADR-0037)
  type            text not null default 'choice',  -- the question's type (ADR-0037)
  multiplier      smallint not null default 1 check (multiplier in (1, 2)),  -- double points, the Crown Round
  answer_value    numeric,              -- closest number: the answer, copied at close
  status          text not null default 'pending' check (status in ('pending', 'scheduled', 'closed')),
  intro_at        timestamptz,     -- "Question 3 of 10" appears
  revealed_at     timestamptz,     -- question and answers appear; answer time starts
  ends_at         timestamptz,     -- revealed_at + time limit
  closed_at       timestamptz,
  correct_choice  smallint,        -- display slot of the right answer; null until closed, and for closest number
  summary         jsonb,           -- engine output: { counts, gotIt, moment, players: [{ playerId, correct, points, speedPoints, streakPoints, streak, distance?, exactPoints?, multiplier? }] }
  unique (game_id, round_no),
  check (status = 'pending' or (intro_at is not null and revealed_at > intro_at and ends_at > revealed_at)),
  check ((status = 'closed') = (closed_at is not null and summary is not null and <its key: correct_choice, or answer_value for closest>))
);
```

- **All rounds are created when the game starts,** with their question and shuffle, as `pending`. A round becomes `scheduled` when its times are set (at game start for round 1, at the close of the previous round for the rest), and `closed` when its results are written.
- **"Open" is not stored.** A scheduled round is open when `revealed_at ≤ now() ≤ ends_at + grace`. Nothing has to flip a flag at the right moment, so nothing can be late doing it ([game flow](05-game-flow.md#who-moves-the-game-forward)).
- `correct_choice` stays null until `apply_round_result` writes it in the same transaction that closes the round. That, plus no access to `questions`, is how the answer key stays off phones (ADR-0004). A closest number's `answer_value` follows the same rule.
- **The new rounds** ([ADR-0037](../adr/0037-rounds-teams-and-reactions.md), `classic@v3`, behind `ROUNDS`): `start_game` checks each planned round against its question and the room: the type is the question's and one the room allows, double points only with Surprises on and never in a crown match, and the clock is the room's plus a sound's clip (or up to 10 s for a picture). Snapshots add `type`, `multiplier` and the player's own `myValue` only when a round has them, so phones on an older release, whose schema is strict, never see a key they don't know.

### `answers`

```sql
create table answers (
  id             uuid primary key default gen_random_uuid(),
  round_id       uuid not null references rounds on delete cascade,
  player_id      uuid not null references room_players on delete cascade,
  choice         smallint check (choice between 0 and 3),   -- display slot: 0–1 for true or false
  value          numeric,         -- a closest number's guess; exactly one of choice and value
  received_at    timestamptz not null default now(),
  -- written when the round closes (engine output):
  correct        boolean,
  t_ms           integer,
  speed_points   smallint,
  streak_points  smallint,
  points         smallint,
  distance       numeric,         -- closest number: how far the guess was
  exact_points   smallint,        -- closest number: the bonus for an exact guess
  unique (round_id, player_id)
);
```

- `unique (round_id, player_id)`: one answer per player per round, enforced by the database (ADR-0004). A second tap is rejected, not overwritten.
- A player who doesn't answer has **no row**; the engine scores them as missed.
- Answers that arrive after `ends_at` + 500 ms are refused by `submit_answer` and never stored.
- `submit_answer` takes a slot the round has, or in a closest-number round a number below 10¹² with no more decimal places than the question allows.

### `rematch_votes`

```sql
create table rematch_votes (
  game_id    uuid not null references games on delete cascade,
  player_id  uuid not null references room_players on delete cascade,
  voted_at   timestamptz not null default now(),
  primary key (game_id, player_id)
);
```

Votes are the Phase 1 success metric (strategy §10). A rematch includes every connected player, voted or not.

### `game_feedback`

```sql
create table game_feedback (
  game_id     uuid not null references games on delete cascade,
  player_id   uuid not null references room_players on delete cascade,
  fun         smallint not null check (fun between 1 and 5),
  play_again  boolean not null,
  moment      text check (char_length(moment) between 1 and 280),
  sent_at     timestamptz not null default now(),
  primary key (game_id, player_id)
);
```

The three questions after every game ([Playtest 1](../playtest/playtest-1.md)): how fun it was, whether they'd play again with this group, and an optional moment. Only the team reads it; players never see each other's ratings. Sending again replaces the rating. It goes with the room after 30 days, like everything else in it.

### `mailing_list`

```sql
create table mailing_list (
  email             text primary key,       -- lowercased, at most 254 characters
  country           text,                   -- ISO code, optional
  consent_version   text not null,          -- the wording agreed to: v1, v2…
  source            text not null check (source in ('home', 'privacy', 'results')),
  signed_up_at      timestamptz not null default now(),
  consented_at      timestamptz not null default now(),
  confirmed_at      timestamptz,            -- set by the confirmation email (step 2)
  unsubscribe_token uuid not null unique default gen_random_uuid()
);
```

The opt-in mailing list ([ADR-0019](../adr/0019-tester-mailing-list.md)), kept apart from play: no user id, nickname, room or game is stored with an address, and nothing joins it to the game tables. Signing up again updates the consent and keeps the first source and date. The 30-day clean-up doesn't touch it; step 2 (sending, after a domain and a provider are approved) adds the confirmation email and deletes addresses not confirmed within 30 days. `metrics.mailing_list_signups` counts sign-ups per day and source, with no addresses. The owner exports the list as CSV from the SQL editor.

## Event log

### `game_events`

```sql
create table game_events (
  id             bigint generated always as identity primary key,
  room_id        uuid not null references rooms on delete cascade,
  game_id        uuid references games on delete cascade,
  round_id       uuid references rounds on delete cascade,
  player_id      uuid references room_players on delete cascade,
  type           text not null,
  payload        jsonb not null default '{}',
  state_version  bigint not null,
  created_at     timestamptz not null default now()
);
create index game_events_room on game_events (room_id, id);
```

Append-only: no role can `update` or `delete`; only the write functions insert, in the same transaction as the change they record. Retention deletes it with its room.

| Type | Payload |
|---|---|
| `room.created` | settings |
| `player.joined` · `player.rejoined` · `player.left` · `player.removed` | nickname, avatar (removed: by whom) |
| `host.changed` | from, to, reason (`left` or `absent`) |
| `settings.changed` | old and new settings |
| `game.started` | game seq, ruleset, settings, players, seed |
| `game.late_joined` | player, first round |
| `round.closed` | answers with engine results, standings, moment |
| `game.finished` | final standings, awards, duration |
| `game.abandoned` | last round reached |
| `rematch.voted` | player |
| `rematch.started` | votes, players |
| `room.closed` | reason (`idle` or `expired`) |

#### Analytics events ([ADR-0025](../adr/0025-answer-stats-and-analytics.md))

The same table holds the analytics events, under ADR-0025's exact names (the dotted names above are the internal game log). Triggers on `rooms`, `room_players`, `games`, `answers` and `rematch_votes` write them, so each lands in the same transaction as what it records and the game functions are untouched (`supabase/migrations/20261221120000_analytics_events.sql`). An analytics failure logs a warning and never breaks a game.

They add five columns: `user_id` (the anonymous user), `lang` (from the browser's `Accept-Language`), `country` (two letters, from Vercel's `x-vercel-ip-country`; the IP address is never stored), `mode` (`room` now; `daily` and `challenge` later) and `referral` (`link`, `qr` or `share`, from the invite link's `?via=`; `room` for a room opened from a game's end screen, ADR-0028). The server passes them as request headers (`x-qc-lang`, `x-qc-country`, `x-qc-referral`) on its own secret-key client (`apps/web/src/server/analytics.ts`); the database checks their shape again and drops anything else. Events written outside the player's own request (a round closed by another phone) take the player's language and country from their own `room_created` or `room_joined`.

| Event | When | Payload |
|---|---|---|
| `room_created` | a room opens | settings |
| `room_joined` | a player other than the host joins (not a rejoin) | `late`, `newPlayer` |
| `game_started` | at commit, once the game's players are in | seq, `rematch`, players, question count, categories, difficulty |
| `question_answered` | an answer is scored as the round closes | `correct`, `tMs`, round, question id, difficulty, category |
| `game_finished` | a game finishes | seq, players, question count, duration |
| `rematch_voted` | a vote | none |

`player_firsts` records each anonymous player's first game (when, which room, referral). It is deleted with the anonymous user, and is what makes the cohorts exact after the raw events are gone.

A nightly job (`roll-up-analytics`, 03:10, before the 03:30 deletion) rolls each day into anonymous totals with no ids: `metrics_cohorts` (new players per day and how many came back on days 1, 7 and 30), `metrics_referrals_daily` (joins, new players, rooms opened and new hosts, by referral), `metrics_reach_daily` (players by country and by language; groups under 5 folded into `other`) and `metrics_answers_daily` (correct rate and median time by declared difficulty). The dashboard views live in the `metrics` schema, which the public API does not serve: `return_rates`, `new_players_per_game`, `reach_last_30_days`, `correct_rate_by_difficulty` and `rooms_recruited` (rooms opened from end screens, and how many of those hosts were new).

### `metrics_daily`

Anonymous data is deleted after 30 days (ADR-0006, ADR-0009), but the success metrics need longer trends. A nightly `pg_cron` job (SQL-only, ADR-0004) rolls the previous day into totals with no personal data:

```sql
create table metrics_daily (
  day                 date primary key,
  rooms_created       integer not null,
  games_started       integer not null,
  games_finished      integer not null,
  players_total       integer not null,      -- player-games
  players_per_game    real,
  median_game_s       integer,
  rematch_votes       integer not null,
  rematches_started   integer not null,
  returning_players   integer not null       -- users seen again within 7 days of a previous game
);
```

These map to the strategy's targets: completion rate, players per room, game length, 7-day return and rematch rate.

### `rate_limits`

```sql
create table rate_limits (
  key           text not null,          -- 'join:user:{uuid}' or 'join:ip:{hmac}'; never a raw IP
  window_start  timestamptz not null,
  hits          integer not null default 1,
  primary key (key, window_start)
);
```

An unlogged table would be faster, but it empties after a crash, which is acceptable for limits; that choice is made at implementation.

## The Daily

The Daily ([ADR-0024](../adr/0024-daily-challenge.md), migration `20261222180000_daily.sql`). Its rules are `daily@v1` in the engine ([game flow](05-game-flow.md#dailyv1-the-dailys-rules)); as for rooms, the database stores state, takes answers on its own clock and enforces order and uniqueness, and the server scores with the engine. Players can't read any Daily table: everything goes through server-only functions (granted to `service_role`, taking the user id from the verified session).

```sql
create table daily_puzzles (
  date             date primary key,         -- the calendar date it is played on, everywhere
  ruleset_version  smallint not null default 1,
  source           text not null check (source in ('written', 'mix')),
  theme            text,                     -- required when written; a mix has none
  time_limit_ms    integer not null default 20000,   -- copied from daily@v1
  answer_grace_ms  integer not null default 500      -- copied from classic@v1
);
create table daily_questions (
  date date, position smallint check (position between 1 and 7),
  question_id uuid references questions,
  option_order smallint[],                   -- the same for everyone that day
  primary key (date, position), unique (date, question_id)
);
create table daily_players (
  user_id uuid primary key references auth.users on delete cascade,
  zone text, zone_date date,                 -- the first zone used on zone_date (resolveDay)
  streak_current int, streak_best int, streak_last_date date,
  freeze_weeks text[],                       -- one ISO week per freeze spent
  last_seen_at timestamptz                   -- playing the Daily counts as being seen
);
create table daily_attempts (
  id uuid primary key, date date references daily_puzzles, user_id uuid,
  kind text check (kind in ('today', 'catchup')),
  status text check (status in ('playing', 'finished')),
  correct_count smallint, points integer,
  unique (user_id, date)                     -- one attempt per Daily per player
);
create table daily_answers (
  attempt_id uuid, position smallint,
  opened_at timestamptz, ends_at timestamptz,          -- database clock
  choice smallint, received_at timestamptz,            -- display slot; null until answered
  outcome text check (outcome in ('correct', 'wrong', 'missed')),
  t_ms int, speed_points smallint, streak_points smallint, points smallint, streak smallint,
  primary key (attempt_id, position)
);
```

`questions` gains `deeper`, the longer fact behind Go deeper (40–600 characters, optional).

**Playing a Daily** (each step is one function, server only):
1. `daily_load_player`: the recorded zone, the streak and the launch date. The engine's `resolveDay` picks the player's date.
2. `daily_start(user, date, kind, zone, zoneDate)`:
   - `today` must be today somewhere on Earth (UTC−12 to UTC+14), checked by the database too;
   - `catchup` must be a Daily whose next day is today somewhere.

   A date with no Daily raises `daily.notScheduled`. The server then builds a classic mix (`daily_mix_candidates` → `planDailyMix` → `daily_schedule_mix`, which never replaces an existing Daily) and starts again. A second start returns the first attempt.
3. `daily_open_question(attempt, n)` opens questions strictly in order, starting the 20 seconds on the database clock. It returns the text and the options in the day's order, never the answer, explanation or fact. Opening again returns the same end time.
4. `daily_submit_answer` takes one answer until the end plus the grace, and returns what `scoreAnswer` needs: the times, right or wrong, and the streak before. `daily_load_score` gives the same for a question that ran out.
5. `daily_apply_answer` stores the engine's score. It refuses an outcome that disagrees with the answer, then returns the reveal: the right slot, the explanation and the longer fact. This is the first moment the answer reaches the phone.
6. `daily_finish` needs all 7 scored. For today's Daily it stores the engine's `playStreak` state; a catch-up never touches the streak. It returns the result with the standing counts (`above`, `below`, `players`) among finished first attempts at today's Daily.

**The screen** (`/daily`, migration `20261223090000_daily_screen.sql`; `apps/web/src/server/commands/daily.ts`):
- `daily_load_day(user, date)` gives Home a date's Daily (theme, source) and the player's attempt; `daily_load_attempt` loads one attempt of their own.
- `daily_home_extras(date)` (migration `20261224090000_daily_home_extras.sql`) gives Home two counts with no ids. `players` is how many finished that date's Daily as a first attempt; the server shows it only from 500 (`playerCount` in `daily@v1`). `stumper` is question 7 of the latest Daily from the two days before that has ended everywhere (`daily_over`, so its answer can't spoil a day still being played at UTC−12) and has 50 first answers: its text, options in that day's order, explanation, longer fact and the world's counts.
- `daily_review(user, attempt)` gives the result screen each question's text, right answer, explanation, longer fact and world counts, only once the attempt is finished.
- `daily_note(user, attempt, type, position)` records `go_deeper_opened` and `fact_saved`, only on the player's own scored questions.
- Every Daily server action is off unless `DAILY_ENABLED=on` ([environments](03-environments-and-secrets.md)); `/daily` is then a 404.
- A question left to run out is closed by the phone asking after its end plus the grace; the server scores it as missed. The phone's countdown uses the server's clock, for display only.

**Sharing and challenges** (migration `20261223120000_daily_share.sql`; `apps/web/src/server/challenge.ts`):
- A challenge is today's date and the sharer's score, signed by the server: `20261222-6-<signature>`, where the signature is the first 16 characters of the server's keyed hash (`RATE_LIMIT_SECRET`) of `qc.challenge.v1|20261222-6`. It's never stored and carries no name or id. The link is `/daily?c=<token>`.
- A token that's malformed, tampered with or for another date is dropped quietly, and the plain Daily opens.
- With a valid token, Home shows the challenge card, `daily_start` and `daily_finish` run with referral `challenge` (so their events have mode `challenge`), and the result shows both scores. Only today's Daily can be challenged; a catch-up result has no link.
- `daily_shared(user, attempt, method)` records `daily_shared` with method `grid` or `challenge`, only for the player's own finished attempt.
- `/og/challenge/<token>` draws the preview image: the day's theme (`daily_theme(date)`, server only) and the score, only for a token the server signed.

**Written Dailies** (`supabase/seed/dailies/<date>.json`, loaded by `pnpm seed:build`):
- One file per date: the theme and seven questions in play order. Each question is a bank question with its `category` and a `deeper` fact (40–600 characters); refs use the category's prefix, numbered from 5001.
- `seed:build` checks ADR-0024 and ADR-0026: the 2 easy, 3 medium, 2 hard curve, family-safe, never a faith question, at most one question leaning on any one country or region, refs unique across the bank and the Dailies. The Dailies' questions count in their categories' region and answer-position balance, since they join the room pool after their day.
- `seed.sql` schedules a written Daily only while its date hasn't begun anywhere on Earth (later than today at UTC+14). Reloading replaces a future written Daily; a date that has begun keeps what it has, so nobody's Daily changes under them.
- Options are shown in the order written (`option_order` `{0,1,2,3}`); authors spread the right answer across A–D.
- Every Daily is approved by the owner in the PR that adds it (ADR-0007), at least 14 days ahead (ADR-0024).
- pgTAP `016_written_dailies.test.sql` checks every scheduled written Daily is whole.
- **The classic mix leaves out faith.** A Daily the whole world plays never quizzes one religion; faith questions stay an opt-in category in rooms. The region caps alone let the first live mix (22 December 2026) draw two.

**Held out of rooms.** `load_game_start` leaves out every question of a Daily whose date hasn't ended everywhere (`internal.daily_over`: past at UTC−12). Afterwards they join the room pool.

**Analytics.** `daily_started`, `daily_finished` and `daily_shared` go into `game_events` with no room, mode `daily` (or `challenge` from a challenge link) and the server's language, country and referral headers. A first Daily is a first game in `player_firsts`, so return rates include Daily-only players.

**Retention.** Attempts with their answers, and Daily events, are deleted after 30 days. A streak lives in `daily_players` and goes with the anonymous user, who is never deleted while they keep playing.

The pgTAP file `012_daily.test.sql` covers: no answer key before lock-in, one attempt, the time-zone bounds, order and timing, score checks, the streak and catch-up, the exclusion from rooms, the classic mix, and retention.

## World answer stats

How the world answers each question ([ADR-0025](../adr/0025-answer-stats-and-analytics.md), migration `20261222210000_world_stats.sql`).

```sql
create table question_stats (
  question_id  uuid references questions on delete cascade,
  mode         text check (mode in ('room', 'daily', 'challenge')),
  shown        int,     -- first sightings
  answered     int,     -- of those, answered in time
  correct      int,
  picks        int[4],  -- per authored option, so different display orders add up
  time_buckets int[31], -- answer times in whole seconds, the last is 30 s and over
  primary key (question_id, mode)
);
create table question_firsts (
  user_id     uuid references auth.users on delete cascade,
  question_id uuid references questions on delete cascade,
  primary key (user_id, question_id)
);
```

- **Only a first answer counts.** A player's first sighting of a question, in any room or Daily, marks it in `question_firsts`. Seeing it again in a rematch or a later Daily counts for nothing, so regulars and rematches don't skew the rates.
- **Counted in the same transaction.** A trigger counts a room round when it closes (everyone in it, answered or not) and a Daily answer when it's scored. A catch-up Daily counts for nothing, since the answers can be looked up by then. A counting error logs a warning and never stops a game.
- **No ids in the totals.** `question_stats` holds counts only and is kept for good, like the other aggregates. `question_firsts` is tied to the anonymous id and goes with it when it's deleted after 30 days without play. Nobody reads either table: there is no player or server access.
- **Nothing from small samples.** `internal.world_counts(question, mode, optionOrder)` returns the picks in the display order, the misses and the right slot, or null under 50 first sightings. The Daily reveal carries it as `world`; the server rounds it with the engine's `worldSplit`. Each mode stands alone.
- **Calibrated difficulty.** Room setup and the classic mix get each question's totals across modes (`answered`, `correct`). The engine's `calibratedDifficulty` replaces the author's label after 200 answers (Easy from 70% right, Hard under 35%).
- **Dashboard.** `metrics.question_rates`: first answers, correct rate and median answer time per question.
- **Backfill.** The migration counts the rounds already played, in the order they closed.

The pgTAP file `013_world_stats.test.sql` covers these rules.

## Question reports

"Was any question wrong or unclear?" after a game or a Daily, and the review queue ([ADR-0025](../adr/0025-answer-stats-and-analytics.md), [ADR-0030](../adr/0030-reports-after-the-game.md), migration `20261223180000_question_reports.sql`).

```sql
create table question_reports (        -- raw, tied to the anonymous id, 30 days at most
  question_id uuid references questions on delete cascade,
  user_id     uuid references auth.users on delete cascade,
  reason      text check (reason in ('wrong', 'unclear', 'outdated', 'offensive')),
  mode        text check (mode in ('room', 'daily', 'challenge')),
  reported_at timestamptz,
  primary key (question_id, user_id)   -- one report per player per question
);
create table question_report_totals (  -- no ids, kept for good
  question_id uuid, reason text, reports int, primary key (question_id, reason)
);
create table question_reviews (        -- the review queue
  question_id uuid primary key, flagged_at timestamptz, held boolean,
  resolved_at timestamptz, note text
);
```

- **After the game.** No reveal shows a report link (ADR-0030). A finished game's snapshot lists, in `final.questions`, the rounds this player was shown (`roundId`, `no`, `text`), so a late joiner sees only the rounds they played; the Daily result lists its seven questions. The rating card and the Daily result offer them.
- **Only after the reveal.** `report_question(user, reason, round | attempt + position)` accepts a closed round of a game the player was in from that round, or a scored question of their own Daily. It names what was shown, never the question, so it can't probe an answer key. Anything else raises `report.notRevealed`, which the phone gets as `stale`. The server rate-limits it (10 an hour per player, 100 per address).
- **Flagged at 3, held when offensive.** Three reports since the last review put a question in `question_reviews`; it stays in play. One offensive report also sets `held`: the question leaves room setup and new classic mixes at once. A written Daily already scheduled keeps its seven questions; the queue shows its date in `in_daily` so the team can act first.
- **Reviewing.** `metrics.question_review` lists open reviews, held first, with their reports by reason, and any question that after 200 first sightings is under 5% or over 97% right, or has an option picked under 2% (a giveaway). The team fixes the question in the seed, or retires it, then runs `select internal.resolve_question_review('<ref>', '<note>')`, which puts it back in play. New reports reopen it.
- **Retention.** A daily job deletes reports after 30 days, and they go with the anonymous id anyway. The totals stay, with no ids.

The pgTAP file `017_question_reports.test.sql` covers these rules.

## Solo

A private room of one ([ADR-0031](../adr/0031-solo-play.md), migration `20261224120000_solo_rooms.sql`).

- **`rooms.solo`** (boolean, default false), set by `create_room(…, p_solo => true)`. A solo room still gets a code, which is never shown.
- **Nobody else gets in.** `join_room` and the join page's look-up answer `join.error.notFound` to anyone but the room's creator, as if there were no such room. The creator can come back to it.
- **One player starts it.** `start_game` needs exactly one player in a solo room, and still at least two in every other room.
- **Events:** a solo room records `solo_started` (with the request's language and country) and `solo_finished` (score, right answers, best streak, length, duration) with mode `solo`, in place of `room_created`, `game_started` and `game_finished`. Its `question_answered` events carry mode `solo`. The player's first game still goes into `player_firsts`, so return rates count solo players.
- **World stats:** first answers count in `question_stats` under mode `solo`.
- **Totals:** `metrics_daily` leaves solo rooms out of the room totals and counts `solo_games_started` and `solo_games_finished` on their own.
- **Retention:** a solo room is a room: deleted with everything in it 30 days after its last activity.
- **The snapshot** (migration `20261224150000_solo_snapshot.sql`): `room.solo`; on a solo reveal, `result.world`, the world's first answers over every mode in the order the options were shown, or null under 50 (`internal.world_counts_all`; the phone rounds it with the engine's `worldSplit`); and in a finished game's `final.questions`, each question's right answer, explanation and whether this player got it.
- **Starting:** one server call, `startSolo`, reuses the player's open solo room (lobby or results) with the new settings, or creates one, then starts the game. Best scores and the last settings stay on the phone (`qc.solo.best`, `qc.solo.settings`), never on the server.

## Accounts and moving phones

[ADR-0036](../adr/0036-host-sign-in-and-moving-phones.md), migration `20261226090000_accounts_and_moves.sql`.

### `accounts`

One row per user who linked Google: `display_name` (2–16 characters, checked like nicknames), `country` (two letters), `birth_year`, `created_at` and `last_seen_at`. The email stays in `auth.users`, never copied here. No direct access from phones: the owner reads their own row through the server (`account_load`, which also notes them as seen).

### `identity_moves`

A move code (ADR-0036's note): `code_hash` and `take_back_hash` (HMAC-SHA256s made by the server with `MOVE_CODE_KEY`), `token` (the old phone's refresh token, encrypted by the server with the same key; null once used or taken back), `expires_at` (15 minutes), `used_at` and `taken_back_at`. Nobody reads the table directly, not even the server's key: only the functions below.

### Functions (server only)

- `account_create(user, display name, country, birth year, purpose)`: only for a user who is no longer anonymous; logs `account_linked` with the purpose (`crew`, `quiz`, `pass` or `keep`).
- `account_load`, `account_rename`, `account_delete` (deletes the user and everything of theirs; logs `account_deleted` with no user id).
- `move_start`: at most 3 an hour per player; drops an earlier unused move; logs `move_started`.
- `move_redeem`: 10 tries an hour per phone; a wrong code returns null so the try still counts; hands over the user id and encrypted token once; logs `identity_moved`.
- `move_take_back` and `move_status` (`waiting`, `expired`, `used` or `gone`) for the old phone.
- `discard_guest`: replaces the new phone's own guest after a move; never deletes a signed-in user.

Account events use mode `account` and carry no room, email, name or code.

### Retention

- A used or taken-back move goes after 24 hours; one never used, after 30 days. A guest with a move started in the last 30 days is kept.
- An account goes after 24 months without being seen: sign-in, the account page, the Daily or a room.

## Crews and the traveling crown

Migration `20261227090000_crews_and_crowns.sql` ([ADR-0033](../adr/0033-crews-and-the-traveling-crown.md), design guide §20). The rules are the engine's `crown@v1`; the database stores them and settles each match once.

### Tables
- **`crews`:** name, owner (an account holder; deleting the account deletes their crews), an 8-symbol invite code, the deadline for the next reign (7 or 14 days), `crowns_on` (on for every crew, [ADR-0042](../adr/0042-crowns-on-for-every-crew.md); the team can turn it off for one crew), and when it last played.
- **`crew_members`:** a seat: nickname, avatar, status and the anonymous id holding it (null once that user is gone: "Former member"), plus the running record (games, wins, points, crowns, steals, defences, longest reign). Names unique among active seats; 200 at most.
- **`crowns`:** one per crew: holder, held since, defend by, defences, the reign's own deadline, and a version that moves on every change. "Up for grabs" is never stored.
- **`crown_history`:** one row per settled crown match, keyed by the game id without a reference, so old rooms can be deleted and the history stays.
- **`crown_shares`:** a steal link for 30 days, stored as a hash; names are copied only with *Show names*.
- **`crew_rejoins`:** a one-time seat link for 24 hours, stored as a hash.
- **`rooms.crew_id`, `rooms.crown_match`:** a crown room, one live per crew. **`games.crew_id`:** set when a game starts as a crown match.

### Settling a crown match
1. The server reads `crown_match_input(game)`: the crown, its version, the crew's deadline and every player with their seat (a member is eligible when their seat is older than the game and they played from question 1).
2. It runs `settleCrown` and writes the result with `crown_settle(game, version, ruleset, result)`, which locks the crown, writes history once (`settled` if it already was), refuses a result computed from an older crown (`crown.stale`, read again and rerun) or a winner who isn't eligible, and adds to the members' records.
3. `crown_unsettled(limit)` lists finished crown matches with no history, oldest first, for the sweep.
4. When it runs (`server/commands/crown.ts`): the server settles a crown match as soon as its last round closes, so the crown moment is ready after the podium. A match that ended unsettled (abandoned, or a failed write) settles when a member opens the crew's page or its history, or when a phone asks for its crown moment. There is no scheduled job (ADR-0011).
5. The room snapshot (`20261228090000_crown_rooms.sql`) carries `room.crown` only in a crew's crown room: the crew's name, the room players with a seat in the crew, the player holding the crown, and whether the game counts (before the first game, it does). Ordinary rooms never carry the key, since older phones refuse unknown keys.
6. Keep this group? (`20261229090000_crew_offers.sql`): `crew_create(…, p_room_id)` from a quick game's results tells every phone in the room, and the snapshot then carries `room.crew` (the crew's name, its owner's name, and whether this phone has joined) for `crew_join(…, p_room_id)`. Only a room with a crew carries the key.
7. A shared steal (`/s/[token]`): the server keeps the HMAC of a 32-character secret; the page shows the question without its answer, and the answer comes from the server after the pick. The preview image reads the share directly, so link previews don't count as openings.

### Functions (server only)
`crew_create`, `crew_preview`, `crew_join`, `crew_list`, `crew_load`, `crew_history`, `crew_leave`, the owner's `crew_rename`, `crew_set_deadline`, `crew_reset_code`, `crew_delete`, `crew_member_rename`, `crew_member_remove`, `crew_rejoin_create`, and `crew_rejoin_redeem`, `crown_match_counts`, `create_room(…, p_crew_id)`, `start_game` (`crownMatch` in the plan), `crown_match_input`, `crown_settle`, `crown_unsettled`, `crown_moment`, `crown_share_create`, `crown_share_load`, `crew_track`.

### Retention
A crew 12 months after its last game, or at once when its owner deletes it or their account. Expired shares and used or expired rejoin links go daily. The 30-day clean-up keeps guests with an active seat in a crew used in the last 12 months.

## TV and big screen

Migration `20261230090000_tv_screens.sql` ([ADR-0035](../adr/0035-tv-mode.md), design guide §21). A screen is a viewer: it holds no seat, never answers and is never counted as a player.

### Tables
- **`screen_codes`:** the 4-digit code a screen shows, one per screen, for 10 minutes. Expired codes are deleted whenever a screen asks for one.
- **`screen_links`:** a one-time pairing link the host's phone makes, stored as a hash, for 10 minutes.
- **`room_screens`:** which anonymous session watches which room, how it was paired (`code` or `link`) and when it was removed. A screen watches one room at a time; a room has at most 2. Rows stay after unpairing, so games played with a screen can be counted against the rooms' games.
- **`rooms.buttons_only`:** the host's *Buttons only*: the question shows only on the big screen.

### How a screen watches
1. The screen signs in anonymously, like a phone, and asks for its code (`screen_code`). That session is its viewer token: pairing ties it to one open room, and it ends when the room closes or the host disconnects it.
2. The host types the code (`screen_pair`, 10 tries in 10 minutes) or makes a one-time link (`screen_link_create`) that the screen opens (`screen_link_redeem`). Either way, the host decides. A phone that plays in the room can't be its screen.
3. The pairing screen asks `screen_status` until it has a room, then reads `get_screen_snapshot(code)`: the room's snapshot with no `me`, so no answer of its own and never a key before the round closes. The room's snapshot is built by one function, `internal.room_snapshot(room, me)`, for players and screens alike.
4. The Realtime read policy now asks `can_watch_room`: a member or a paired screen reads the room's channel. Only members send presence, so a screen never shows as connected.
5. The snapshot carries `room.screen` (the screens' ids and *Buttons only*) only while a screen is paired, since older phones refuse unknown keys.
6. Analytics: `screen_paired` (how, and how many screens), `screen_unpaired`, `buttons_only_set`. Scenes (ADR-0044) add `music_toggled` (on, who switched: host, player or screen, and whether a screen is paired), recorded by `public.music_toggled`.

### Functions (server only)
`screen_code`, `screen_pair`, `screen_link_create`, `screen_link_redeem`, `screen_status`, `screen_unpair`, `screen_leave`, `screen_buttons_only`. Screens call `get_screen_snapshot` and `can_watch_room` themselves, as phones call `get_room_snapshot` and `is_room_member`.

### Retention
Screen rows go with their room, or with the anonymous user under the 30-day clean-up.


Rematches use questions nobody in the room has seen (design guide §13). The start command builds the candidate list in one query: approved questions matching the settings, each with the last time any current player saw it (through `rounds → game_players → room_players.user_id`, across all rooms that user played in). The engine then prefers unseen questions and falls back to the least recently seen. It never fails for lack of fresh questions; it only repeats sooner.

## Size

Tiny by database standards. A 12-player, 20-question game writes about 20 rounds, at most 240 answers, about 40 events and one row per player. A busy month of 1,000 games is well under 1 million rows, inside the Supabase Free database limit, and retention keeps it from growing.
