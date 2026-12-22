-- Phase B · world answer stats (ADR-0025): how the world answers each question, from each
-- player's first answer only, with no ids; and calibrated difficulty from those rates.
-- Design: docs/tech/04-data-model.md#world-answer-stats.

-- ── Tables ───────────────────────────────────────────────────────────────────
-- Anonymous totals per question and mode. No ids and no per-person rows, so they are kept for
-- good, like the other aggregates (ADR-0025). picks counts the authored options (not display
-- slots), so rooms and Dailies with different option orders add up.
create table public.question_stats (
  question_id   uuid not null references public.questions on delete cascade,
  mode          text not null check (mode in ('room', 'daily', 'challenge')),
  shown         integer not null default 0 check (shown >= 0),
  answered      integer not null default 0 check (answered between 0 and shown),
  correct       integer not null default 0 check (correct between 0 and answered),
  picks         integer[] not null default '{0,0,0,0}' check (cardinality(picks) = 4),
  -- answer times of first answers, in whole seconds: bucket 1 is 0–0.99 s, bucket 31 is 30 s and over
  time_buckets  integer[] not null default array_fill(0, array[31]) check (cardinality(time_buckets) = 31),
  updated_at    timestamptz not null default now(),
  primary key (question_id, mode)
);

-- Which questions each anonymous player has already been shown, so only a first answer counts:
-- seeing a question again in a rematch or a later Daily doesn't skew it. Tied to the anonymous
-- id and deleted with it (ADR-0009); never shown, never read by players.
create table public.question_firsts (
  user_id      uuid not null references auth.users on delete cascade,
  question_id  uuid not null references public.questions on delete cascade,
  primary key (user_id, question_id)
);
create index question_firsts_question on public.question_firsts (question_id);

alter table public.question_stats  enable row level security;
alter table public.question_firsts enable row level security;
revoke all on public.question_stats, public.question_firsts from anon, authenticated, service_role;

-- ── Counting ─────────────────────────────────────────────────────────────────
-- Counts one player's answer to a question, if it is their first. p_option is the authored
-- option picked, or null for no answer (missed).
create function internal.count_first(
  p_user_id uuid, p_question_id uuid, p_mode text, p_option int, p_correct boolean, p_t_ms int
) returns void
language plpgsql volatile set search_path = ''
as $$
declare
  v_picks int[] := '{0,0,0,0}';
  v_times int[] := array_fill(0, array[31]);
begin
  insert into public.question_firsts (user_id, question_id) values (p_user_id, p_question_id)
  on conflict do nothing;
  if not found then return; end if;

  if p_option is not null then v_picks[p_option + 1] := 1; end if;
  if p_option is not null and p_t_ms is not null then
    v_times[least(p_t_ms / 1000, 30) + 1] := 1;
  end if;
  insert into public.question_stats as s (question_id, mode, shown, answered, correct, picks, time_buckets)
  values (p_question_id, p_mode, 1, (p_option is not null)::int, (p_option is not null and p_correct)::int,
          v_picks, v_times)
  on conflict (question_id, mode) do update set
    shown = s.shown + 1,
    answered = s.answered + excluded.answered,
    correct = s.correct + excluded.correct,
    picks = array(select a + b from unnest(s.picks, excluded.picks) as t(a, b)),
    time_buckets = array(select a + b from unnest(s.time_buckets, excluded.time_buckets) as t(a, b)),
    updated_at = now();
end
$$;

-- Rooms: when a round closes, every player in it, answered or not, in the same transaction that
-- stores the engine's result.
create function internal.count_round(r public.rounds) returns void
language plpgsql volatile set search_path = ''
as $$
declare
  p jsonb;
  v_answer public.answers;
begin
  for p in select * from jsonb_array_elements(coalesce(r.summary -> 'players', '[]'::jsonb)) loop
    select * into v_answer from public.answers a
    where a.round_id = r.id and a.player_id = (p ->> 'playerId')::uuid;
    perform internal.count_first(
      (select rp.user_id from public.room_players rp where rp.id = (p ->> 'playerId')::uuid),
      r.question_id, 'room',
      r.option_order[v_answer.choice + 1],  -- null when the player didn't answer
      (p ->> 'correct')::boolean, v_answer.t_ms);
  end loop;
end
$$;

create function internal.on_round_closed() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform internal.count_round(new);
  return null;
exception when others then
  raise warning 'answer stats for round % not counted: %', new.id, sqlerrm;
  return null;
end
$$;
create trigger count_round_closed after update of status on public.rounds
for each row when (old.status <> 'closed' and new.status = 'closed')
execute function internal.on_round_closed();

-- The Daily: when an answer of today's attempt is scored. A catch-up is played after the day,
-- when answers can be looked up, so it counts for nothing (ADR-0024).
create function internal.on_daily_scored() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v public.daily_attempts;
  v_dq public.daily_questions;
begin
  select * into v from public.daily_attempts where id = new.attempt_id;
  if v.kind <> 'today' then return null; end if;
  select * into v_dq from public.daily_questions where date = v.date and position = new.position;
  perform internal.count_first(v.user_id, v_dq.question_id, 'daily',
    v_dq.option_order[new.choice + 1],  -- null for a miss
    new.outcome = 'correct', new.t_ms);
  return null;
exception when others then
  raise warning 'answer stats for a Daily answer not counted: %', sqlerrm;
  return null;
end
$$;
create trigger count_daily_scored after update of outcome on public.daily_answers
for each row when (old.outcome is null and new.outcome is not null)
execute function internal.on_daily_scored();

-- ── Reading ──────────────────────────────────────────────────────────────────
-- All modes together, for calibrated difficulty (ADR-0025).
create view internal.question_totals as
  select question_id, sum(shown)::int as shown, sum(answered)::int as answered, sum(correct)::int as correct
  from public.question_stats group by question_id;

-- The world's split for one question and mode, in a given display order, or null under 50 first
-- answers: nothing is ever served from tiny samples (ADR-0025; statsMinAnswers in daily@v1).
-- Counts go to the server only, which rounds them with the engine's worldSplit.
create function internal.world_counts(p_question_id uuid, p_mode text, p_option_order smallint[])
returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'picks', to_jsonb(array(select s.picks[o + 1] from unnest(p_option_order) with ordinality t(o, n) order by n)),
    'missed', s.shown - s.answered,
    'correct', (array_position(p_option_order, q.correct_index::smallint) - 1))
  from public.question_stats s join public.questions q on q.id = s.question_id
  where s.question_id = p_question_id and s.mode = p_mode and s.shown >= 50
$$;

-- ── Serving ──────────────────────────────────────────────────────────────────
-- The Daily reveal adds the world so far today. Catch-up reveals show the Daily's world too.
create or replace function public.daily_apply_answer(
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
      'questionId', q.id,
      'world', internal.world_counts(q.id, 'daily', dq.option_order))
    from public.daily_questions dq join public.questions q on q.id = dq.question_id
    where dq.date = v.date and dq.position = p_position);
end
$$;

-- Room setup gets each question's first-answer totals, so the engine's calibrated difficulty
-- replaces the author's label after 200 answers (ADR-0025).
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
               'lastSeenAt', internal.ms(seen.last_seen_at),
               'answered', coalesce(st.shown, 0), 'correct', coalesce(st.correct, 0)) order by q.ref)
      from public.questions q
      left join internal.question_totals st on st.question_id = q.id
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

-- The classic mix prefers calibrated questions.
create or replace function public.daily_mix_candidates() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', q.id, 'categoryId', q.category_id, 'difficulty', q.difficulty_declared,
           'ageRating', q.age_rating, 'regions', to_jsonb(q.regions),
           'answered', coalesce(st.shown, 0), 'correct', coalesce(st.correct, 0))
         order by q.ref), '[]'::jsonb)
  from public.questions q
  left join internal.question_totals st on st.question_id = q.id
  where q.status = 'approved' and q.age_rating = 'all'
    and not exists (select 1 from public.daily_questions dq where dq.question_id = q.id)
$$;

-- ── Dashboard ────────────────────────────────────────────────────────────────
-- Per question: first answers, correct rate and median answer time, all modes together.
create function internal.median_seconds(p_buckets int[]) returns int
language sql immutable set search_path = ''
as $$
  select min(n - 1)::int from (
    select n, sum(c) over (order by n) as running, sum(c) over () as total
    from unnest(p_buckets) with ordinality t(c, n)) x
  where total > 0 and running * 2 >= total
$$;

create view metrics.question_rates with (security_invoker = true) as
  select q.ref, q.category_id, q.difficulty_declared,
    sum(s.shown)::int as shown,
    round(sum(s.correct)::numeric / nullif(sum(s.shown), 0), 3) as correct_rate,
    internal.median_seconds(array(
      select sum(b)::int from public.question_stats s2, unnest(s2.time_buckets) with ordinality t(b, n)
      where s2.question_id = q.id group by n order by n)) as median_s
  from public.question_stats s join public.questions q on q.id = s.question_id
  group by q.id, q.ref, q.category_id, q.difficulty_declared;

-- ── Backfill ─────────────────────────────────────────────────────────────────
-- Room rounds already played (the playtest), in the order they closed, so first answers are first.
do $$
declare r public.rounds;
begin
  for r in select * from public.rounds where status = 'closed' order by closed_at loop
    perform internal.count_round(r);
  end loop;
end
$$;
