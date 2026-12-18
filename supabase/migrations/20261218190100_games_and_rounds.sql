-- Phase 1 · milestone 1.2a: games, their players, rounds, answers and rematch votes (docs/tech/04#games).
-- Every score, rank and award column is engine output, written by the result functions (ADR-0004).

create table public.games (
  id               uuid primary key default gen_random_uuid(),
  room_id          uuid not null references public.rooms on delete cascade,
  seq              smallint not null check (seq >= 1),    -- 1 = first game, 2 = first rematch…
  ruleset_id       text not null,
  ruleset_version  smallint not null,
  settings         jsonb not null,                        -- frozen copy of rooms.settings at start
  -- the ruleset's pacing, copied at start so snapshots can carry it and phones move together
  pacing           jsonb not null,
  seed             bigint not null,                       -- question order and shuffles; replays exactly
  question_count   smallint not null check (question_count >= 1),
  status           text not null default 'playing' check (status in ('playing', 'finished', 'abandoned')),
  started_at       timestamptz not null default now(),
  finished_at      timestamptz,
  awards           jsonb,                                 -- engine output when the game finishes
  unique (room_id, seq),
  check ((status = 'finished') = (finished_at is not null and awards is not null))
);
alter table public.rooms
  add constraint rooms_current_game_fk foreign key (current_game_id) references public.games;

-- The live leaderboard: every column except the keys is engine output.
create table public.game_players (
  game_id         uuid not null references public.games on delete cascade,
  player_id       uuid not null references public.room_players on delete cascade,
  first_round_no  smallint not null default 1 check (first_round_no >= 1),
  score           integer not null default 0,
  correct_count   smallint not null default 0,
  streak          smallint not null default 0,
  best_streak     smallint not null default 0,
  correct_t_ms    integer not null default 0,
  rank            smallint not null default 1,
  prev_rank       smallint,
  halftime_rank   smallint,
  primary key (game_id, player_id)
);
create index game_players_player on public.game_players (player_id);

create table public.rounds (
  id              uuid primary key default gen_random_uuid(),
  game_id         uuid not null references public.games on delete cascade,
  round_no        smallint not null check (round_no >= 1),
  question_id     uuid not null references public.questions,
  -- display slot → authored option, a permutation of 0–3
  option_order    smallint[] not null check (
                    cardinality(option_order) = 4
                    and option_order @> array[0, 1, 2, 3]::smallint[]
                  ),
  time_limit_ms   integer not null check (time_limit_ms > 0),
  status          text not null default 'pending' check (status in ('pending', 'scheduled', 'closed')),
  intro_at        timestamptz,
  revealed_at     timestamptz,
  ends_at         timestamptz,
  closed_at       timestamptz,
  -- display slot of the right answer: null until the round closes, which keeps the key off phones
  correct_choice  smallint check (correct_choice between 0 and 3),
  -- engine output: { counts, gotIt, moment, players: [{ playerId, correct, points, speedPoints, streakPoints, streak }] }
  summary         jsonb,
  unique (game_id, round_no),
  check (status = 'pending' or (intro_at is not null and revealed_at > intro_at and ends_at > revealed_at)),
  check ((status = 'closed') = (closed_at is not null and correct_choice is not null and summary is not null))
);
create index rounds_question on public.rounds (question_id);

create table public.answers (
  id             uuid primary key default gen_random_uuid(),
  round_id       uuid not null references public.rounds on delete cascade,
  player_id      uuid not null references public.room_players on delete cascade,
  choice         smallint not null check (choice between 0 and 3),   -- display slot
  received_at    timestamptz not null default now(),
  -- written when the round closes (engine output)
  correct        boolean,
  t_ms           integer,
  speed_points   smallint,
  streak_points  smallint,
  points         smallint,
  -- one answer per player per round: a second tap is refused, never overwritten (ADR-0004)
  unique (round_id, player_id)
);
create index answers_player on public.answers (player_id);

create table public.rematch_votes (
  game_id    uuid not null references public.games on delete cascade,
  player_id  uuid not null references public.room_players on delete cascade,
  voted_at   timestamptz not null default now(),
  primary key (game_id, player_id)
);
create index rematch_votes_player on public.rematch_votes (player_id);

alter table public.games         enable row level security;
alter table public.game_players  enable row level security;
alter table public.rounds        enable row level security;
alter table public.answers       enable row level security;
alter table public.rematch_votes enable row level security;
revoke all on public.games, public.game_players, public.rounds, public.answers, public.rematch_votes
  from anon, authenticated;
grant all on public.games, public.game_players, public.rounds, public.answers, public.rematch_votes
  to service_role;
