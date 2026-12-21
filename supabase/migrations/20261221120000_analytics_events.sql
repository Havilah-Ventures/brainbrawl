-- Phase A · analytics events (ADR-0025, ADR-0028): the six room and game events, with the
-- anonymous user, language, country, mode and referral source; anonymous daily totals that
-- outlive the 30-day deletion; and dashboard views.
--
-- The events are written by triggers on the tables the write functions already change, so each
-- event lands in the same transaction as what it records, and the game functions stay as they
-- are. Language, country and referral come from request headers that only the server sets
-- (apps/web/src/server/analytics.ts). An analytics failure must never break a game: the writer
-- logs a warning instead of raising.

-- ── Event columns ────────────────────────────────────────────────────────────
alter table public.game_events
  add column user_id  uuid references auth.users on delete cascade,
  add column lang     text check (lang ~ '^[a-z]{2,3}(-([A-Z]{2}|[A-Z][a-z]{3}|[0-9]{3}))?$'),
  add column country  text check (country ~ '^[A-Z]{2}$'),
  add column mode     text check (mode in ('room', 'daily', 'challenge')),
  add column referral text check (referral in ('link', 'qr', 'share'));

-- The internal game log keeps its dotted names; analytics events use exactly ADR-0025's names.
alter table public.game_events drop constraint game_events_type_check;
alter table public.game_events add constraint game_events_type_check check (
  type ~ '^[a-z]+\.[a-z_]+$'
  or type in (
    'room_created', 'room_joined', 'game_started', 'question_answered', 'game_finished', 'rematch_voted',
    'daily_started', 'daily_finished', 'daily_shared',
    'challenge_created', 'challenge_opened', 'challenge_finished',
    'fact_saved', 'go_deeper_opened', 'reminder_opted_in',
    'account_created', 'pro_checkout_started', 'pro_subscribed'
  )
);
create index game_events_user on public.game_events (user_id, created_at) where user_id is not null;
create index game_events_analytics on public.game_events (created_at) where mode is not null;

-- ── First games ──────────────────────────────────────────────────────────────
-- When each anonymous player first played, so return rates and new players are exact after the
-- raw events are gone. Deleted with the anonymous user (30 days unseen, ADR-0009); never shown.
create table public.player_firsts (
  user_id   uuid primary key references auth.users on delete cascade,
  first_at  timestamptz not null default now(),
  room_id   uuid references public.rooms on delete set null,
  referral  text check (referral in ('link', 'qr', 'share'))
);
create index player_firsts_day on public.player_firsts (first_at);
alter table public.player_firsts enable row level security;
revoke all on public.player_firsts from anon, authenticated, service_role;

-- ── Writing events ───────────────────────────────────────────────────────────
-- A request header set by our server, or null when it is missing or not in the expected shape.
create function internal.header(p_name text, p_pattern text) returns text
language plpgsql stable set search_path = ''
as $$
declare
  v text;
begin
  v := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb ->> p_name;
  return case when v ~ p_pattern then v end;
exception when invalid_text_representation then
  return null;
end
$$;

-- Appends one analytics event. From a request (creating or joining), language, country and
-- referral come from the headers; otherwise the player's own language and country are taken from
-- when they created or joined this room, so a round closed by someone else's phone is still
-- attributed correctly.
create function internal.track(
  p_type text, p_room_id uuid, p_user_id uuid, p_payload jsonb, p_from_request boolean,
  p_game_id uuid default null, p_round_id uuid default null, p_player_id uuid default null
) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_lang text;
  v_country text;
  v_referral text;
begin
  if p_from_request then
    v_lang := internal.header('x-qc-lang', '^[a-z]{2,3}(-([A-Z]{2}|[A-Z][a-z]{3}|[0-9]{3}))?$');
    v_country := internal.header('x-qc-country', '^[A-Z]{2}$');
    v_referral := internal.header('x-qc-referral', '^(link|qr|share)$');
  elsif p_user_id is not null then
    select e.lang, e.country into v_lang, v_country from public.game_events e
    where e.room_id = p_room_id and e.user_id = p_user_id and e.type in ('room_created', 'room_joined')
    order by e.id desc limit 1;
  end if;
  insert into public.game_events
    (room_id, game_id, round_id, player_id, type, payload, state_version, user_id, lang, country, mode, referral)
  values (p_room_id, p_game_id, p_round_id, p_player_id, p_type, p_payload,
    coalesce((select r.state_version from public.rooms r where r.id = p_room_id), 0),
    p_user_id, v_lang, v_country, 'room', v_referral);
  if p_type in ('room_created', 'room_joined') and p_user_id is not null then
    insert into public.player_firsts (user_id, room_id, referral)
    values (p_user_id, p_room_id, v_referral)
    on conflict (user_id) do nothing;
  end if;
exception when others then
  raise warning 'analytics event % not recorded: %', p_type, sqlerrm;
end
$$;

-- The host's user id, for events about the whole game.
create function internal.host_user(p_room_id uuid) returns uuid
language sql stable set search_path = ''
as $$
  select rp.user_id from public.rooms r join public.room_players rp on rp.id = r.host_player_id
  where r.id = p_room_id
$$;

-- room_created
create function internal.on_room_created() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform internal.track('room_created', new.id, new.created_by, jsonb_build_object(
    'categories', new.settings -> 'categories', 'difficulty', new.settings -> 'difficulty',
    'questionCount', new.settings -> 'questionCount', 'timeLimitMs', new.settings -> 'timeLimitMs',
    'familyFriendly', new.settings -> 'familyFriendly'), true);
  return null;
end
$$;
create trigger track_room_created after insert on public.rooms
for each row execute function internal.on_room_created();

-- room_joined: every player but the host, whose arrival is room_created. A player coming back
-- (rejoining) is not a new join. newPlayer marks a first-ever game.
create function internal.on_room_joined() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_room public.rooms;
  v_new boolean;
begin
  select * into v_room from public.rooms where id = new.room_id;
  if v_room.host_player_id is null and new.user_id = v_room.created_by then return null; end if;
  v_new := not exists (select 1 from public.player_firsts f where f.user_id = new.user_id);
  perform internal.track('room_joined', new.room_id, new.user_id,
    jsonb_build_object('late', v_room.status = 'playing', 'newPlayer', v_new), true,
    p_player_id => new.id);
  return null;
end
$$;
create trigger track_room_joined after insert on public.room_players
for each row execute function internal.on_room_joined();

-- game_started: deferred to the end of the transaction, once the game's players are in.
create function internal.on_game_started() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform internal.track('game_started', new.room_id, internal.host_user(new.room_id), jsonb_build_object(
    'seq', new.seq, 'rematch', new.seq > 1, 'questionCount', new.question_count,
    'players', (select count(*) from public.game_players gp where gp.game_id = new.id),
    'categories', new.settings -> 'categories', 'difficulty', new.settings -> 'difficulty'), false,
    p_game_id => new.id);
  return null;
end
$$;
create constraint trigger track_game_started after insert on public.games
deferrable initially deferred
for each row execute function internal.on_game_started();

-- game_finished
create function internal.on_game_finished() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform internal.track('game_finished', new.room_id, internal.host_user(new.room_id), jsonb_build_object(
    'seq', new.seq, 'questionCount', new.question_count,
    'players', (select count(*) from public.game_players gp where gp.game_id = new.id),
    'durationS', extract(epoch from new.finished_at - new.started_at)::int), false,
    p_game_id => new.id);
  return null;
end
$$;
create trigger track_game_finished after update of status on public.games
for each row when (new.status = 'finished' and old.status <> 'finished')
execute function internal.on_game_finished();

-- question_answered: when the round closes and the answer is scored. Unanswered rounds are not
-- answers. The question id and its labels feed the world stats and calibration to come.
create function internal.on_question_answered() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_round public.rounds;
  v_question public.questions;
  v_player public.room_players;
begin
  select * into v_round from public.rounds where id = new.round_id;
  select * into v_question from public.questions where id = v_round.question_id;
  select * into v_player from public.room_players where id = new.player_id;
  perform internal.track('question_answered', v_player.room_id, v_player.user_id, jsonb_build_object(
    'correct', new.correct, 'tMs', new.t_ms, 'roundNo', v_round.round_no,
    'questionId', v_question.id, 'difficulty', v_question.difficulty_declared,
    'category', v_question.category_id), false,
    p_game_id => v_round.game_id, p_round_id => new.round_id, p_player_id => new.player_id);
  return null;
end
$$;
create trigger track_question_answered after update of correct on public.answers
for each row when (old.correct is null and new.correct is not null)
execute function internal.on_question_answered();

-- rematch_voted
create function internal.on_rematch_voted() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_player public.room_players;
begin
  select * into v_player from public.room_players where id = new.player_id;
  perform internal.track('rematch_voted', v_player.room_id, v_player.user_id, '{}', false,
    p_game_id => new.game_id, p_player_id => new.player_id);
  return null;
end
$$;
create trigger track_rematch_voted after insert on public.rematch_votes
for each row execute function internal.on_rematch_voted();

-- ── Anonymous daily totals (kept; no ids) ────────────────────────────────────
-- Players who first played on cohort_day (day_n 0), and how many of them played again exactly
-- 1, 7 and 30 days later.
create table public.metrics_cohorts (
  cohort_day  date not null,
  day_n       smallint not null check (day_n in (0, 1, 7, 30)),
  players     integer not null,
  primary key (cohort_day, day_n)
);

-- Joins by how the player arrived ('none' when typed or unknown), and how many were first games.
create table public.metrics_referrals_daily (
  day          date not null,
  referral     text not null check (referral in ('link', 'qr', 'share', 'none')),
  joins        integer not null,
  new_players  integer not null,
  primary key (day, referral)
);

-- Players by country and by language. Groups under 5 players are folded into 'other'.
create table public.metrics_reach_daily (
  day        date not null,
  dimension  text not null check (dimension in ('country', 'lang')),
  value      text not null,
  players    integer not null,
  primary key (day, dimension, value)
);

-- Scored answers by the question's declared difficulty: the baseline for calibration (B7).
create table public.metrics_answers_daily (
  day        date not null,
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard')),
  answered   integer not null,
  correct    integer not null,
  median_ms  integer,
  primary key (day, difficulty)
);

alter table public.metrics_cohorts         enable row level security;
alter table public.metrics_referrals_daily enable row level security;
alter table public.metrics_reach_daily     enable row level security;
alter table public.metrics_answers_daily   enable row level security;
revoke all on public.metrics_cohorts, public.metrics_referrals_daily, public.metrics_reach_daily,
  public.metrics_answers_daily from anon, authenticated, service_role;

-- One day of analytics totals. Rerunnable: it replaces what it wrote before.
create function internal.roll_up_analytics(p_day date) returns void
language plpgsql volatile set search_path = ''
as $$
declare
  v_d0 timestamptz := p_day::timestamptz;
  v_d1 timestamptz := (p_day + 1)::timestamptz;
begin
  -- Cohorts: the day's new players, and returns to earlier cohorts.
  insert into public.metrics_cohorts as m (cohort_day, day_n, players)
  select p_day, 0, count(*)::int from public.player_firsts f where f.first_at >= v_d0 and f.first_at < v_d1
  on conflict (cohort_day, day_n) do update set players = excluded.players;

  insert into public.metrics_cohorts as m (cohort_day, day_n, players)
  select p_day - n, n, (
    select count(distinct e.user_id)::int
    from public.game_events e join public.player_firsts f on f.user_id = e.user_id
    where e.mode is not null and e.created_at >= v_d0 and e.created_at < v_d1
      and f.first_at >= (p_day - n)::timestamptz and f.first_at < (p_day - n + 1)::timestamptz)
  from unnest(array[1, 7, 30]) n
  on conflict (cohort_day, day_n) do update set players = excluded.players;

  -- Referrals
  delete from public.metrics_referrals_daily where day = p_day;
  insert into public.metrics_referrals_daily (day, referral, joins, new_players)
  select p_day, coalesce(e.referral, 'none'), count(*)::int,
         count(*) filter (where (e.payload ->> 'newPlayer')::boolean)::int
  from public.game_events e
  where e.type = 'room_joined' and e.created_at >= v_d0 and e.created_at < v_d1
  group by coalesce(e.referral, 'none');

  -- Reach: each player once a day, by their first event's country and language.
  delete from public.metrics_reach_daily where day = p_day;
  with firsts as (
    select distinct on (e.user_id) e.user_id, e.country, e.lang
    from public.game_events e
    where e.mode is not null and e.user_id is not null and e.created_at >= v_d0 and e.created_at < v_d1
    order by e.user_id, e.id
  ),
  dims as (
    select 'country' as dimension, coalesce(country, 'unknown') as value from firsts
    union all
    select 'lang', coalesce(lang, 'unknown') from firsts
  ),
  counted as (
    select dimension, value, count(*)::int as players from dims group by dimension, value
  )
  insert into public.metrics_reach_daily (day, dimension, value, players)
  select p_day, dimension, case when players < 5 then 'other' else value end, sum(players)::int
  from counted
  group by dimension, case when players < 5 then 'other' else value end;

  -- Answers
  delete from public.metrics_answers_daily where day = p_day;
  insert into public.metrics_answers_daily (day, difficulty, answered, correct, median_ms)
  select p_day, e.payload ->> 'difficulty', count(*)::int,
         count(*) filter (where (e.payload ->> 'correct')::boolean)::int,
         percentile_cont(0.5) within group (order by (e.payload ->> 'tMs')::int)::int
  from public.game_events e
  where e.type = 'question_answered' and e.created_at >= v_d0 and e.created_at < v_d1
    and e.payload ->> 'difficulty' in ('easy', 'medium', 'hard')
  group by e.payload ->> 'difficulty';
end
$$;

-- Before the 03:30 deletion, after the 03:00 game totals.
select cron.schedule('roll-up-analytics', '10 3 * * *', $$select internal.roll_up_analytics(current_date - 1)$$);

-- ── Dashboard views (ADR-0025) ───────────────────────────────────────────────
-- In their own schema, which the public API does not serve. Read them in the Supabase dashboard.
create schema metrics;
revoke all on schema metrics from public, anon, authenticated, service_role;

-- Return without reminders: share of each day's new players who played again 1, 7 and 30 days later.
create view metrics.return_rates with (security_invoker = true) as
select c0.cohort_day, c0.players as new_players,
       round(100.0 * c1.players / nullif(c0.players, 0)) as day_1_pct,
       round(100.0 * c7.players / nullif(c0.players, 0)) as day_7_pct,
       round(100.0 * c30.players / nullif(c0.players, 0)) as day_30_pct
from public.metrics_cohorts c0
left join public.metrics_cohorts c1 on c1.cohort_day = c0.cohort_day and c1.day_n = 1
left join public.metrics_cohorts c7 on c7.cohort_day = c0.cohort_day and c7.day_n = 7
left join public.metrics_cohorts c30 on c30.cohort_day = c0.cohort_day and c30.day_n = 30
where c0.day_n = 0;

-- Every room recruits (ADR-0028): new players per game started, and how they arrived.
create view metrics.new_players_per_game with (security_invoker = true) as
select r.day, sum(r.new_players)::int as new_players, m.games_started,
       round(sum(r.new_players)::numeric / nullif(m.games_started, 0), 2) as new_players_per_game,
       sum(r.new_players) filter (where r.referral = 'link')::int as via_link,
       sum(r.new_players) filter (where r.referral = 'qr')::int as via_qr,
       sum(r.new_players) filter (where r.referral = 'share')::int as via_share,
       sum(r.new_players) filter (where r.referral = 'none')::int as typed_code
from public.metrics_referrals_daily r
left join public.metrics_daily m on m.day = r.day
group by r.day, m.games_started;

-- Where players are, over the last 30 days (fair for the world).
create view metrics.reach_last_30_days with (security_invoker = true) as
select dimension, value, sum(players)::int as player_days
from public.metrics_reach_daily
where day >= current_date - 30
group by dimension, value;

-- Is Easy easy? Correct rate by declared difficulty (Phase A B7, ADR-0025 calibration).
create view metrics.correct_rate_by_difficulty with (security_invoker = true) as
select day, difficulty, answered, round(100.0 * correct / nullif(answered, 0)) as correct_pct, median_ms
from public.metrics_answers_daily;
