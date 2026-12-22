-- Phase B · the Daily (ADR-0024): the schedule, attempts, answers and streaks.
-- Design: docs/tech/04-data-model.md#the-daily. Rules: daily@v1 in packages/game-engine.
--
-- As for rooms, the database stores state, accepts answers on its own clock and enforces locking
-- and uniqueness; the server scores with the engine and stores the result (ADR-0004). Every
-- function here is server only: called with the secret key and the user id from the verified
-- session (p_user_id). Errors carry the copy key or code the server maps.

-- ── Content ──────────────────────────────────────────────────────────────────
-- Go deeper: the longer fact behind a question (ADR-0024, ADR-0026). Optional for room questions;
-- the Daily's are written with one.
alter table public.questions add column deeper text
  check (deeper is null or char_length(deeper) between 40 and 600);

-- One row: Daily #1's date. Null until the owner sets the launch date.
create table public.daily_settings (
  id           boolean primary key default true check (id),
  launch_date  date
);
insert into public.daily_settings default values;

-- One Daily per calendar date, the same for everyone on Earth on their own day. Written ahead and
-- reviewed (source 'written'), or assembled from the pool when none is written ('mix').
-- The timer and grace are copied from the rulesets when the Daily is made: the database enforces
-- them but never decides them, as for games.
create table public.daily_puzzles (
  date             date primary key,
  ruleset_version  smallint not null default 1 check (ruleset_version >= 1),
  source           text not null check (source in ('written', 'mix')),
  theme            text check (char_length(theme) between 3 and 60),
  time_limit_ms    integer not null default 20000 check (time_limit_ms between 5000 and 60000),
  answer_grace_ms  integer not null default 500 check (answer_grace_ms between 0 and 5000),
  created_at       timestamptz not null default now(),
  check (source = 'mix' or theme is not null)
);

-- Its 7 questions in play order, each with the option order everyone sees that day.
create table public.daily_questions (
  date          date not null references public.daily_puzzles on delete cascade,
  position      smallint not null check (position between 1 and 7),
  question_id   uuid not null references public.questions,
  option_order  smallint[] not null check (
    cardinality(option_order) = 4 and option_order @> '{0,1,2,3}' and option_order <@ '{0,1,2,3}'),
  primary key (date, position),
  unique (date, question_id)
);
create index daily_questions_question on public.daily_questions (question_id);

-- A player's Daily state, against their anonymous id (ADR-0024, ADR-0006): the zone their day
-- comes from, and their streak. Deleted with the anonymous user.
create table public.daily_players (
  user_id          uuid primary key references auth.users on delete cascade,
  zone             text not null check (char_length(zone) between 1 and 64),
  zone_date        date not null,
  streak_current   integer not null default 0 check (streak_current >= 0),
  streak_best      integer not null default 0 check (streak_best >= streak_current),
  streak_last_date date,
  freeze_weeks     text[] not null default '{}' check (cardinality(freeze_weeks) <= 16),
  last_seen_at     timestamptz not null default now()
);

-- One attempt per Daily per player (ADR-0024): today's, which counts for the streak, standing and
-- world stats; or a catch-up of a recent Daily, which teaches but counts for none of them.
create table public.daily_attempts (
  id             uuid primary key default gen_random_uuid(),
  date           date not null references public.daily_puzzles,
  user_id        uuid not null references auth.users on delete cascade,
  kind           text not null check (kind in ('today', 'catchup')),
  status         text not null default 'playing' check (status in ('playing', 'finished')),
  started_at     timestamptz not null default now(),
  finished_at    timestamptz,
  correct_count  smallint check (correct_count between 0 and 7),
  points         integer check (points >= 0),
  unique (user_id, date),
  check ((status = 'finished') = (finished_at is not null)),
  check ((status = 'finished') = (points is not null and correct_count is not null))
);
create index daily_attempts_standing on public.daily_attempts (date, points)
  where kind = 'today' and status = 'finished';
create index daily_attempts_started on public.daily_attempts (started_at);

-- Each question of an attempt: opened on the server clock, answered or run out, then scored.
-- choice is the display slot (A–D), as in rooms.
create table public.daily_answers (
  attempt_id     uuid not null references public.daily_attempts on delete cascade,
  position       smallint not null check (position between 1 and 7),
  opened_at      timestamptz not null default now(),
  ends_at        timestamptz not null,
  choice         smallint check (choice between 0 and 3),
  received_at    timestamptz,
  outcome        text check (outcome in ('correct', 'wrong', 'missed')),
  t_ms           integer check (t_ms >= 0),
  speed_points   smallint check (speed_points >= 0),
  streak_points  smallint check (streak_points >= 0),
  points         smallint check (points >= 0),
  streak         smallint check (streak >= 0),
  primary key (attempt_id, position),
  check ((choice is null) = (received_at is null)),
  check ((outcome is null) = (points is null)),
  check (outcome is null or (outcome = 'missed') = (choice is null))
);

-- RLS on, no policies, no privileges for players: only the server and these functions.
alter table public.daily_settings  enable row level security;
alter table public.daily_puzzles   enable row level security;
alter table public.daily_questions enable row level security;
alter table public.daily_players   enable row level security;
alter table public.daily_attempts  enable row level security;
alter table public.daily_answers   enable row level security;
revoke all on public.daily_settings, public.daily_puzzles, public.daily_questions,
  public.daily_players, public.daily_attempts, public.daily_answers from anon, authenticated;

-- ── Helpers ──────────────────────────────────────────────────────────────────
-- True when a date is today somewhere on Earth, from UTC−12 to UTC+14 (ADR-0024). POSIX zone
-- names count the other way: Etc/GMT+12 is UTC−12.
create function internal.daily_live(p_date date) returns boolean
language sql stable set search_path = ''
as $$
  select p_date between (now() at time zone 'Etc/GMT+12')::date and (now() at time zone 'Etc/GMT-14')::date
$$;

-- True once a Daily's date has ended everywhere, even at UTC−12. Until then its questions stay out
-- of rooms, so a room can't spoil anyone's Daily (ADR-0024).
create function internal.daily_over(p_date date) returns boolean
language sql stable set search_path = ''
as $$ select (now() at time zone 'Etc/GMT+12')::date > p_date $$;

-- An attempt that belongs to the caller, locked for the change.
create function internal.daily_own_attempt(p_user_id uuid, p_attempt_id uuid) returns public.daily_attempts
language plpgsql volatile set search_path = ''
as $$
declare v public.daily_attempts;
begin
  select * into v from public.daily_attempts where id = p_attempt_id and user_id = p_user_id for update;
  if not found then
    raise exception 'not_your_attempt' using errcode = '42501';
  end if;
  return v;
end
$$;

-- An answer row may be scored once it's answered, or its time and grace have run out.
create function internal.daily_closable(a public.daily_answers, p public.daily_puzzles) returns boolean
language sql stable set search_path = ''
as $$
  select a.received_at is not null
      or now() > a.ends_at + make_interval(secs => p.answer_grace_ms / 1000.0)
$$;

-- The display slot of the right answer for one Daily question.
create function internal.daily_correct_slot(p_date date, p_position smallint) returns smallint
language sql stable set search_path = ''
as $$
  select (array_position(dq.option_order, q.correct_index) - 1)::smallint
  from public.daily_questions dq join public.questions q on q.id = dq.question_id
  where dq.date = p_date and dq.position = p_position
$$;

-- What the engine's scoreAnswer needs for one answer, from the database clock.
create function internal.daily_score_input(a public.daily_answers, v public.daily_attempts) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'position', a.position,
    'revealedAt', internal.ms(a.opened_at),
    'endsAt', internal.ms(a.ends_at),
    'receivedAt', internal.ms(a.received_at),
    'correct', a.choice is not distinct from internal.daily_correct_slot(v.date, a.position)
               and a.choice is not null,
    'streakBefore', coalesce((
      select prev.streak from public.daily_answers prev
      where prev.attempt_id = a.attempt_id and prev.position = a.position - 1), 0))
$$;

-- The attempt as the phone may see it: progress and scored results, never a key ahead of time.
create function internal.daily_attempt_json(v public.daily_attempts) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'attemptId', v.id, 'date', v.date, 'kind', v.kind, 'status', v.status,
    'correctCount', v.correct_count, 'points', v.points,
    'theme', p.theme, 'source', p.source, 'timeLimitMs', p.time_limit_ms,
    'answers', coalesce((
      select jsonb_agg(jsonb_build_object(
               'position', a.position, 'outcome', a.outcome, 'tMs', a.t_ms, 'points', a.points,
               'endsAt', internal.ms(a.ends_at), 'answered', a.received_at is not null)
             order by a.position)
      from public.daily_answers a where a.attempt_id = v.id), '[]'::jsonb))
  from public.daily_puzzles p where p.date = v.date
$$;

-- ── Analytics (ADR-0025) ─────────────────────────────────────────────────────
-- Daily events belong to no room. Referral adds 'challenge' (a friend's challenge link).
alter table public.game_events alter column room_id drop not null;
alter table public.game_events add constraint game_events_room_or_daily
  check (room_id is not null or mode in ('daily', 'challenge'));
alter table public.game_events drop constraint game_events_referral_check;
alter table public.game_events add constraint game_events_referral_check
  check (referral in ('link', 'qr', 'share', 'room', 'challenge'));
alter table public.player_firsts drop constraint player_firsts_referral_check;
alter table public.player_firsts add constraint player_firsts_referral_check
  check (referral in ('link', 'qr', 'share', 'room', 'challenge'));

-- Appends one Daily event, with language, country and referral from the server's headers. A first
-- Daily is a first game, so return rates count Daily-only players too. Never breaks the Daily.
create function internal.track_daily(p_type text, p_user_id uuid, p_payload jsonb) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_referral text := internal.header('x-qc-referral', '^(link|qr|share|room|challenge)$');
  v_mode text := 'daily';
begin
  if v_referral = 'challenge' then v_mode := 'challenge'; end if;
  insert into public.game_events (type, payload, state_version, user_id, lang, country, mode, referral)
  values (p_type, p_payload, 0, p_user_id,
    internal.header('x-qc-lang', '^[a-z]{2,3}(-([A-Z]{2}|[A-Z][a-z]{3}|[0-9]{3}))?$'),
    internal.header('x-qc-country', '^[A-Z]{2}$'),
    v_mode, v_referral);
  if p_type = 'daily_started' then
    insert into public.player_firsts (user_id, referral) values (p_user_id, v_referral)
    on conflict (user_id) do nothing;
  end if;
exception when others then
  raise warning 'analytics event % not recorded: %', p_type, sqlerrm;
end
$$;

-- ── Reading ──────────────────────────────────────────────────────────────────
-- What the engine needs to place a player on a date: the recorded zone, the streak, the launch.
create function public.daily_load_player(p_user_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'launchDate', (select s.launch_date from public.daily_settings s),
    'zone', (select jsonb_build_object('timeZone', dp.zone, 'date', dp.zone_date)
             from public.daily_players dp where dp.user_id = p_user_id),
    'streak', coalesce((
      select jsonb_build_object('current', dp.streak_current, 'best', dp.streak_best,
                                'lastDate', dp.streak_last_date, 'freezeWeeks', to_jsonb(dp.freeze_weeks))
      from public.daily_players dp where dp.user_id = p_user_id),
      '{"current":0,"best":0,"lastDate":null,"freezeWeeks":[]}'::jsonb))
$$;

-- Pool questions for a classic mix: approved, family-safe, never in a Daily. Measured rates join
-- with the answer stats (ADR-0025); until then every question carries its author's label.
create function public.daily_mix_candidates() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', q.id, 'categoryId', q.category_id, 'difficulty', q.difficulty_declared,
           'ageRating', q.age_rating, 'regions', to_jsonb(q.regions), 'answered', 0, 'correct', 0)
         order by q.ref), '[]'::jsonb)
  from public.questions q
  where q.status = 'approved' and q.age_rating = 'all'
    and not exists (select 1 from public.daily_questions dq where dq.question_id = q.id)
$$;

-- ── Writing ──────────────────────────────────────────────────────────────────
-- Stores the engine's classic mix (planDailyMix) for a date that has no Daily. Idempotent: if a
-- Daily already exists, nothing changes. Returns true when this call made it.
-- p_rounds: [{ position, questionId, optionOrder }] × 7.
create function public.daily_schedule_mix(p_date date, p_rounds jsonb) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if p_rounds is null or jsonb_typeof(p_rounds) <> 'array' or jsonb_array_length(p_rounds) <> 7 then
    raise exception 'daily.mix.invalid' using errcode = '22023';
  end if;
  insert into public.daily_puzzles (date, source) values (p_date, 'mix') on conflict (date) do nothing;
  if not found then return false; end if;

  insert into public.daily_questions (date, position, question_id, option_order)
  select p_date, (r ->> 'position')::smallint, (r ->> 'questionId')::uuid,
         array(select jsonb_array_elements_text(r -> 'optionOrder')::smallint)
  from jsonb_array_elements(p_rounds) r;
  if exists (select 1 from public.daily_questions dq join public.questions q on q.id = dq.question_id
             where dq.date = p_date and (q.status <> 'approved' or q.age_rating <> 'all')) then
    raise exception 'daily.mix.invalid' using errcode = '22023';
  end if;
  return true;
end
$$;

-- Starts (or returns) a player's attempt at a Daily.
-- - 'today': the player's own date, from the engine's resolveDay, which must be today somewhere on
--   Earth. The zone it came from is recorded for the day.
-- - 'catchup': a Daily whose next day is still today somewhere, never ahead.
-- One attempt per Daily per player: a second start returns the first attempt unchanged.
create function public.daily_start(
  p_user_id uuid, p_date date, p_kind text, p_zone text, p_zone_date date
) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v public.daily_attempts;
begin
  if p_kind = 'today' then
    if not internal.daily_live(p_date) or p_zone_date is distinct from p_date then
      raise exception 'daily.notToday' using errcode = 'P0001';
    end if;
  elsif p_kind = 'catchup' then
    if not internal.daily_live(p_date + 1) then
      raise exception 'daily.notCatchUp' using errcode = 'P0001';
    end if;
  else
    raise exception 'daily.invalidKind' using errcode = '22023';
  end if;
  if (select count(*) from public.daily_questions dq where dq.date = p_date) <> 7 then
    raise exception 'daily.notScheduled' using errcode = 'P0001';
  end if;

  if p_kind = 'today' then
    insert into public.daily_players (user_id, zone, zone_date) values (p_user_id, p_zone, p_zone_date)
    on conflict (user_id) do update set zone = excluded.zone, zone_date = excluded.zone_date,
      last_seen_at = now();
  else
    update public.daily_players set last_seen_at = now() where user_id = p_user_id;
  end if;

  insert into public.daily_attempts (date, user_id, kind) values (p_date, p_user_id, p_kind)
  on conflict (user_id, date) do nothing returning * into v;
  if v.id is not null then
    perform internal.track_daily('daily_started', p_user_id,
      jsonb_build_object('date', p_date, 'catchUp', p_kind = 'catchup'));
  else
    select * into v from public.daily_attempts where user_id = p_user_id and date = p_date;
  end if;
  return internal.daily_attempt_json(v);
end
$$;

-- Opens the next question of an attempt, starting its timer on the database clock. Idempotent for
-- an open question: a reload gets the same question and the same end time. Returns the question
-- with its options in the day's order, and never the answer.
create function public.daily_open_question(p_user_id uuid, p_attempt_id uuid, p_position int)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v public.daily_attempts;
  v_puzzle public.daily_puzzles;
  v_answer public.daily_answers;
  v_done int;
begin
  v := internal.daily_own_attempt(p_user_id, p_attempt_id);
  select * into v_puzzle from public.daily_puzzles where date = v.date;
  select * into v_answer from public.daily_answers where attempt_id = v.id and position = p_position;

  if v_answer.attempt_id is null then
    if v.status <> 'playing' then
      raise exception 'daily.finished' using errcode = 'P0001';
    end if;
    v_done := (select count(*) from public.daily_answers a where a.attempt_id = v.id and a.outcome is not null);
    if p_position <> v_done + 1
       or exists (select 1 from public.daily_answers a where a.attempt_id = v.id and a.outcome is null) then
      raise exception 'daily.outOfOrder' using errcode = 'P0001';
    end if;
    insert into public.daily_answers (attempt_id, position, ends_at)
    values (v.id, p_position, now() + make_interval(secs => v_puzzle.time_limit_ms / 1000.0))
    returning * into v_answer;
  end if;

  return (
    select jsonb_build_object(
      'position', v_answer.position,
      'openedAt', internal.ms(v_answer.opened_at),
      'endsAt', internal.ms(v_answer.ends_at),
      'answered', v_answer.received_at is not null,
      'categoryId', q.category_id,
      'difficulty', q.difficulty_declared,
      'text', q.text,
      'options', to_jsonb(array(select q.options[i + 1] from unnest(dq.option_order) with ordinality o(i, n)
                                order by n)))
    from public.daily_questions dq join public.questions q on q.id = dq.question_id
    where dq.date = v.date and dq.position = p_position);
end
$$;

-- Accepts one answer on the database clock. Returns what the engine's scoreAnswer needs; the
-- caller scores and stores it with daily_apply_answer.
create function public.daily_submit_answer(
  p_user_id uuid, p_attempt_id uuid, p_position int, p_choice int
) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v public.daily_attempts;
  v_puzzle public.daily_puzzles;
  v_answer public.daily_answers;
begin
  v := internal.daily_own_attempt(p_user_id, p_attempt_id);
  select * into v_puzzle from public.daily_puzzles where date = v.date;
  select * into v_answer from public.daily_answers
  where attempt_id = v.id and position = p_position for update;
  if v_answer.attempt_id is null then
    raise exception 'daily.notOpen' using errcode = 'P0001';
  end if;
  if p_choice is null or p_choice not between 0 and 3 then
    raise exception 'invalid_choice' using errcode = '22023';
  end if;
  if v_answer.received_at is not null or v_answer.outcome is not null then
    raise exception 'already_answered' using errcode = 'P0001';
  end if;
  if now() > v_answer.ends_at + make_interval(secs => v_puzzle.answer_grace_ms / 1000.0) then
    raise exception 'question.tooLate' using errcode = 'P0001';
  end if;

  update public.daily_answers set choice = p_choice, received_at = now()
  where attempt_id = v.id and position = p_position returning * into v_answer;
  update public.daily_players set last_seen_at = now() where user_id = p_user_id;
  return internal.daily_score_input(v_answer, v) || jsonb_build_object('closable', true);
end
$$;

-- The scoring input for a question once it can be scored: answered, or run out (a miss).
create function public.daily_load_score(p_user_id uuid, p_attempt_id uuid, p_position int) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v public.daily_attempts;
  v_puzzle public.daily_puzzles;
  v_answer public.daily_answers;
begin
  v := internal.daily_own_attempt(p_user_id, p_attempt_id);
  select * into v_puzzle from public.daily_puzzles where date = v.date;
  select * into v_answer from public.daily_answers where attempt_id = v.id and position = p_position;
  if v_answer.attempt_id is null then
    raise exception 'daily.notOpen' using errcode = 'P0001';
  end if;
  if not internal.daily_closable(v_answer, v_puzzle) then
    return jsonb_build_object('closable', false, 'endsAt', internal.ms(v_answer.ends_at));
  end if;
  return internal.daily_score_input(v_answer, v)
    || jsonb_build_object('closable', true, 'scored', v_answer.outcome is not null);
end
$$;

-- Stores the engine's score for one answer and returns the reveal: the right slot, the
-- explanation and the longer fact. Only now does the answer reach the phone (ADR-0004).
-- Idempotent: a scored question returns its reveal unchanged. The outcome must match what the
-- database knows (answered or not, right or wrong); the points are the engine's.
-- p_scored: engine ScoredAnswer { outcome, tMs, speedPoints, streakPoints, points, streak }.
create function public.daily_apply_answer(
  p_user_id uuid, p_attempt_id uuid, p_position int, p_scored jsonb
) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v public.daily_attempts;
  v_puzzle public.daily_puzzles;
  v_answer public.daily_answers;
  v_slot smallint;
  v_outcome text := p_scored ->> 'outcome';
  v_expected text;
begin
  v := internal.daily_own_attempt(p_user_id, p_attempt_id);
  select * into v_puzzle from public.daily_puzzles where date = v.date;
  select * into v_answer from public.daily_answers
  where attempt_id = v.id and position = p_position for update;
  if v_answer.attempt_id is null then
    raise exception 'daily.notOpen' using errcode = 'P0001';
  end if;
  v_slot := internal.daily_correct_slot(v.date, p_position::smallint);

  if v_answer.outcome is null then
    if not internal.daily_closable(v_answer, v_puzzle) then
      raise exception 'too_early' using errcode = 'P0001';
    end if;
    if v_answer.choice is null then
      v_expected := 'missed';
    elsif v_answer.choice = v_slot then
      v_expected := 'correct';
    else
      v_expected := 'wrong';
    end if;
    if v_outcome is distinct from v_expected then
      raise exception 'daily.scoreMismatch' using errcode = '22023';
    end if;
    update public.daily_answers set
      outcome = v_outcome,
      t_ms = (p_scored ->> 'tMs')::int,
      speed_points = (p_scored ->> 'speedPoints')::smallint,
      streak_points = (p_scored ->> 'streakPoints')::smallint,
      points = (p_scored ->> 'points')::smallint,
      streak = (p_scored ->> 'streak')::smallint
    where attempt_id = v.id and position = p_position returning * into v_answer;
  end if;

  return (
    select jsonb_build_object(
      'position', v_answer.position,
      'outcome', v_answer.outcome,
      'choice', v_answer.choice,
      'correctChoice', v_slot,
      'tMs', v_answer.t_ms,
      'speedPoints', v_answer.speed_points,
      'streakPoints', v_answer.streak_points,
      'points', v_answer.points,
      'streak', v_answer.streak,
      'explanation', q.explanation,
      'deeper', q.deeper,
      'questionId', q.id)
    from public.daily_questions dq join public.questions q on q.id = dq.question_id
    where dq.date = v.date and dq.position = p_position);
end
$$;

-- Finishes an attempt once all 7 questions are scored, and stores today's streak from the
-- engine's playStreak (null for a catch-up, which never touches the streak). Idempotent.
-- Returns the result with the counts the engine's worldStanding needs.
-- p_streak: engine StreakState { current, best, lastDate, freezeWeeks }, or null.
create function public.daily_finish(p_user_id uuid, p_attempt_id uuid, p_streak jsonb) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v public.daily_attempts;
  v_standing jsonb;
begin
  v := internal.daily_own_attempt(p_user_id, p_attempt_id);
  if v.status = 'playing' then
    if (select count(*) from public.daily_answers a where a.attempt_id = v.id and a.outcome is not null) <> 7 then
      raise exception 'daily.notFinished' using errcode = 'P0001';
    end if;
    if v.kind = 'today' then
      if p_streak is null or (p_streak ->> 'lastDate')::date is distinct from v.date then
        raise exception 'daily.streakMismatch' using errcode = '22023';
      end if;
      update public.daily_players set
        streak_current = (p_streak ->> 'current')::int,
        streak_best = (p_streak ->> 'best')::int,
        streak_last_date = v.date,
        freeze_weeks = array(select jsonb_array_elements_text(p_streak -> 'freezeWeeks')),
        last_seen_at = now()
      where user_id = p_user_id;
    elsif p_streak is not null then
      raise exception 'daily.streakMismatch' using errcode = '22023';
    end if;
    update public.daily_attempts set status = 'finished', finished_at = now(),
      correct_count = (select count(*) from public.daily_answers a where a.attempt_id = v.id and a.outcome = 'correct'),
      points = (select sum(a.points) from public.daily_answers a where a.attempt_id = v.id)
    where id = v.id returning * into v;
    perform internal.track_daily('daily_finished', p_user_id, jsonb_build_object(
      'date', v.date, 'score', v.correct_count, 'points', v.points, 'catchUp', v.kind = 'catchup'));
  end if;

  if v.kind = 'today' then
    select jsonb_build_object(
      'above', count(*) filter (where o.points > v.points),
      'below', count(*) filter (where o.points < v.points),
      'players', count(*))
    into v_standing
    from public.daily_attempts o
    where o.date = v.date and o.kind = 'today' and o.status = 'finished';
  end if;
  return internal.daily_attempt_json(v) || jsonb_build_object('standing', v_standing);
end
$$;

grant execute on function
  public.daily_load_player(uuid),
  public.daily_mix_candidates(),
  public.daily_schedule_mix(date, jsonb),
  public.daily_start(uuid, date, text, text, date),
  public.daily_open_question(uuid, uuid, int),
  public.daily_submit_answer(uuid, uuid, int, int),
  public.daily_load_score(uuid, uuid, int),
  public.daily_apply_answer(uuid, uuid, int, jsonb),
  public.daily_finish(uuid, uuid, jsonb)
to service_role;

-- ── Rooms: hold upcoming Daily questions out (ADR-0024) ──────────────────────
create or replace function public.load_game_start(p_user_id uuid, p_room_id uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_room public.rooms;
  v_players uuid[];
begin
  select * into v_room from public.rooms where id = p_room_id;
  if (internal.host(p_room_id, p_user_id)).id is null then
    raise exception 'not_host' using errcode = '42501';
  end if;
  if v_room.status not in ('lobby', 'results') then
    raise exception 'already_running' using errcode = 'P0001';
  end if;
  v_players := array(select rp.id from public.room_players rp
                     where rp.room_id = p_room_id and internal.connected(rp) order by rp.joined_at);

  return jsonb_build_object(
    'settings', v_room.settings,
    'players', to_jsonb(v_players),
    'candidates', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', q.id, 'categoryId', q.category_id, 'difficulty', q.difficulty_declared,
               'ageRating', q.age_rating, 'regions', to_jsonb(q.regions),
               'lastSeenAt', internal.ms(seen.last_seen_at)) order by q.ref)
      from public.questions q
      left join lateral (
        select max(r.intro_at) as last_seen_at
        from public.rounds r
        join public.game_players gp on gp.game_id = r.game_id
        join public.room_players rp on rp.id = gp.player_id
        where r.question_id = q.id and r.status <> 'pending' and gp.first_round_no <= r.round_no
          and rp.user_id in (select me.user_id from public.room_players me where me.id = any(v_players))
      ) seen on true
      where q.status = 'approved'
        and q.category_id in (select jsonb_array_elements_text(v_room.settings -> 'categories'))
        and not exists (select 1 from public.daily_questions dq
                        where dq.question_id = q.id and not internal.daily_over(dq.date))
    ), '[]'::jsonb)
  );
end
$$;

-- ── Retention (ADR-0009, ADR-0025) ───────────────────────────────────────────
-- Daily attempts and Daily events go after 30 days, like rooms. Playing the Daily counts as being
-- seen, so a player on a long streak is never deleted as inactive.
create or replace function internal.delete_old_data() returns void
language sql volatile set search_path = ''
as $$
  delete from public.rooms where last_activity_at < now() - interval '30 days';
  delete from public.daily_attempts where started_at < now() - interval '30 days';
  delete from public.game_events where room_id is null and created_at < now() - interval '30 days';
  delete from auth.users u
  where u.is_anonymous
    and u.created_at < now() - interval '30 days'
    and coalesce(u.last_sign_in_at, u.created_at) < now() - interval '30 days'
    and not exists (select 1 from public.room_players rp
                    where rp.user_id = u.id and rp.last_seen_at >= now() - interval '30 days')
    and not exists (select 1 from public.rooms r
                    where r.created_by = u.id and r.last_activity_at >= now() - interval '30 days')
    and not exists (select 1 from public.daily_players dp
                    where dp.user_id = u.id and dp.last_seen_at >= now() - interval '30 days');
$$;
