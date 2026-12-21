-- Phase A · every room recruits (ADR-0028): a guest who taps "Host your own game" on a game's end
-- screen opens a room with referral 'room', so rooms recruited by rooms are measured (ADR-0025).

alter table public.game_events drop constraint game_events_referral_check;
alter table public.game_events add constraint game_events_referral_check
  check (referral in ('link', 'qr', 'share', 'room'));
alter table public.player_firsts drop constraint player_firsts_referral_check;
alter table public.player_firsts add constraint player_firsts_referral_check
  check (referral in ('link', 'qr', 'share', 'room'));

-- Rooms opened, by how their host arrived, next to the joins.
alter table public.metrics_referrals_daily drop constraint metrics_referrals_daily_referral_check;
alter table public.metrics_referrals_daily add constraint metrics_referrals_daily_referral_check
  check (referral in ('link', 'qr', 'share', 'room', 'none'));
alter table public.metrics_referrals_daily
  add column rooms_created integer not null default 0,
  add column new_hosts     integer not null default 0;

-- The referral header now accepts 'room'.
create or replace function internal.track(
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
    v_referral := internal.header('x-qc-referral', '^(link|qr|share|room)$');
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

create or replace function internal.roll_up_analytics(p_day date) returns void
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

  -- Referrals: joins and their new players; rooms opened and how many hosts were new players
  -- (their first game is the room they opened).
  delete from public.metrics_referrals_daily where day = p_day;
  insert into public.metrics_referrals_daily (day, referral, joins, new_players, rooms_created, new_hosts)
  select p_day, coalesce(e.referral, 'none'),
         count(*) filter (where e.type = 'room_joined')::int,
         count(*) filter (where e.type = 'room_joined' and (e.payload ->> 'newPlayer')::boolean)::int,
         count(*) filter (where e.type = 'room_created')::int,
         count(*) filter (where e.type = 'room_created' and exists (
           select 1 from public.player_firsts f where f.user_id = e.user_id and f.room_id = e.room_id))::int
  from public.game_events e
  where e.type in ('room_joined', 'room_created') and e.created_at >= v_d0 and e.created_at < v_d1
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

-- Every room recruits: rooms opened from a game's end screen, and how many of those hosts were new.
create view metrics.rooms_recruited with (security_invoker = true) as
select r.day, r.rooms_created as rooms_from_rooms, r.new_hosts,
       m.rooms_created as all_rooms,
       round(100.0 * r.rooms_created / nullif(m.rooms_created, 0)) as share_pct
from public.metrics_referrals_daily r
left join public.metrics_daily m on m.day = r.day
where r.referral = 'room';
