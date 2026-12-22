-- World answer stats (ADR-0025): first answers only, no ids in the totals, nothing served under
-- 50 answers, catch-ups not counted, totals for calibrated difficulty, and the dashboard view.
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

\ir fixtures/game.psql

-- Start from no Dailies: playing locally leaves today's classic mix behind (rolled back below).
delete from public.daily_attempts;
delete from public.daily_puzzles;

-- ── Nobody but the database ──────────────────────────────────────────────────
select ok(not has_table_privilege('authenticated', 'public.question_stats', 'select'),
  'Players cannot read the totals directly');
select ok(not has_table_privilege('service_role', 'public.question_firsts', 'select'),
  'Not even the server reads who has seen what');
select is((select count(*)::int from pg_class
           where relname in ('question_stats', 'question_firsts') and relrowsecurity), 2,
  'Row-level security is on');
select is((select array_agg(column_name::text order by column_name) from information_schema.columns
           where table_schema = 'public' and table_name = 'question_stats' and data_type = 'uuid'),
  array['question_id'], 'The totals hold no user, player or room id');

-- ── Rooms: counted when a round closes ───────────────────────────────────────
create temp table u as select pg_temp.new_user() as host, pg_temp.new_user() as p1, pg_temp.new_user() as p2;
create temp table room as select pg_temp.new_room('WXY234', (select host from u)) as id;
create temp table pl as select
  (select id from public.room_players where room_id = (select id from room)) as host,
  pg_temp.add_player((select id from room), (select p1 from u), 'Ama', 'hoot') as p1,
  pg_temp.add_player((select id from room), (select p2 from u), 'Kofi', 'ember') as p2;
create temp table g as select pg_temp.start_game((select id from room)) as id;
create temp table r1 as select pg_temp.schedule((select id from g), 1, interval '-5 seconds') as id;
create temp table q as select question_id as id from public.rounds where id = (select id from r1);

-- Options are shown reversed: slot 3 is authored option 0, slot 0 is authored option 3.
insert into public.answers (round_id, player_id, choice, t_ms) values
  ((select id from r1), (select host from pl), 3, 2400),
  ((select id from r1), (select p1 from pl), 0, 12100);
update public.rounds set status = 'closed', closed_at = now(), correct_choice = 3,
  summary = jsonb_build_object('counts', '[1,0,0,1]'::jsonb, 'gotIt', 1, 'moment', null, 'players', jsonb_build_array(
    jsonb_build_object('playerId', (select host from pl), 'correct', true),
    jsonb_build_object('playerId', (select p1 from pl), 'correct', false),
    jsonb_build_object('playerId', (select p2 from pl), 'correct', false)))
where id = (select id from r1);

select is((select array[shown, answered, correct] from public.question_stats
           where question_id = (select id from q) and mode = 'room'),
  array[3, 2, 1], 'A closed round counts everyone in it: shown, answered, right');
select is((select picks from public.question_stats where question_id = (select id from q) and mode = 'room'),
  array[1, 0, 0, 1], 'Picks count authored options, whatever the display order');
select is((select array[time_buckets[3], time_buckets[13]] from public.question_stats
           where question_id = (select id from q) and mode = 'room'),
  array[1, 1], 'Answer times fall in whole-second buckets');
select is((select count(*)::int from public.question_firsts where question_id = (select id from q)), 3,
  'Each player is marked as having seen it');

-- Seeing it again (a rematch, another room, a Daily) doesn't count.
select internal.count_round((select r from public.rounds r where r.id = (select id from r1)));
select internal.count_first((select p2 from u), (select id from q), 'daily', 1, false, 3000);
select is((select sum(shown)::int from public.question_stats where question_id = (select id from q)), 3,
  'Only a player''s first answer to a question counts');

-- ── The Daily ────────────────────────────────────────────────────────────────
create temp table d as select (now() at time zone 'UTC')::date as today;
create temp table dq as
  select row_number() over (order by ref) as n, id, correct_index from public.questions
  where status = 'approved' and age_rating = 'all' and category_id = 'science' order by ref limit 14;
create function pg_temp.daily(p_date date, p_first int) returns void language sql as $$
  insert into public.daily_puzzles (date, source, theme) values (p_date, 'written', 'The deep ocean');
  insert into public.daily_questions (date, position, question_id, option_order)
  select p_date, (n - p_first + 1)::smallint, id, '{3,2,1,0}' from dq where n between p_first and p_first + 6;
$$;
select pg_temp.daily((select today from d), 1);
select pg_temp.daily((select today from d) - 1, 8);

-- Plays question 1 of a Daily: right answer, 2.5 s.
create function pg_temp.play_first(p_user uuid, p_date date, p_kind text) returns jsonb language plpgsql as $$
declare v_attempt uuid; v_slot int;
begin
  v_attempt := (public.daily_start(p_user, p_date, p_kind, 'UTC', case when p_kind = 'today' then p_date end)
                ->> 'attemptId')::uuid;
  perform public.daily_open_question(p_user, v_attempt, 1);
  v_slot := 3 - (select correct_index from dq join public.daily_questions x on x.question_id = dq.id
                 where x.date = p_date and x.position = 1);
  perform public.daily_submit_answer(p_user, v_attempt, 1, v_slot);
  return public.daily_apply_answer(p_user, v_attempt, 1,
    '{"outcome":"correct","tMs":2500,"speedPoints":438,"streakPoints":0,"points":1438,"streak":1}');
end $$;

create temp table first_reveal as select pg_temp.play_first((select p1 from u), (select today from d), 'today') as j;
select is((select array[shown, answered, correct] from public.question_stats
           where question_id = (select id from dq where n = 1) and mode = 'daily'),
  array[1, 1, 1], 'A scored Daily answer counts for the Daily');
select is((select j -> 'world' from first_reveal), 'null'::jsonb,
  'Under 50 answers the reveal carries no world split');

select pg_temp.play_first((select p2 from u), (select today from d) - 1, 'catchup');
select is((select count(*)::int from public.question_stats
           where question_id = (select id from dq where n = 8)), 0,
  'A catch-up counts for nothing');

-- 60 more players answer question 1: 40 right (authored option = correct_index), 15 on the next
-- option, 5 no answer.
select internal.count_first(pg_temp.new_user(), (select id from dq where n = 1), 'daily',
  case when i <= 40 then (select correct_index from dq where n = 1)
       when i <= 55 then ((select correct_index from dq where n = 1) + 1) % 4 end,
  i <= 40, 4000)
from generate_series(1, 60) i;

create temp table w as select internal.world_counts((select id from dq where n = 1), 'daily', '{3,2,1,0}') as j;
select is((select (j ->> 'correct')::int from w), 3 - (select correct_index from dq where n = 1),
  'The split names the right display slot');
select is((select (j -> 'picks' ->> (3 - (select correct_index from dq where n = 1)))::int from w), 41,
  'and counts picks in the day''s display order');
select is((select (j ->> 'missed')::int from w), 5, 'Unanswered first sightings count as missed');
select is((select (j -> 'picks' -> 0)::int + (j -> 'picks' -> 1)::int + (j -> 'picks' -> 2)::int
                + (j -> 'picks' -> 3)::int + (j ->> 'missed')::int from w), 61,
  'Every first answer is in the split');
select is(internal.world_counts((select id from dq where n = 1), 'room', '{0,1,2,3}'), null,
  'Each mode stands alone: no room split from Daily answers');

-- The next player's reveal carries the world, from 50 answers.
select ok((select pg_temp.play_first(pg_temp.new_user(), (select today from d), 'today') -> 'world' ? 'picks'),
  'From 50 answers the reveal carries the world so far today');

-- ── Calibrated difficulty inputs ─────────────────────────────────────────────
update public.rooms set status = 'results' where id = (select id from room);
update public.rooms set settings = jsonb_set(settings, '{categories}',
  jsonb_build_array((select category_id from public.questions where id = (select id from q))))
where id = (select id from room);
create temp table cands as select public.load_game_start((select host from u), (select id from room)) -> 'candidates' as j;
select is((select array[(e ->> 'answered')::int, (e ->> 'correct')::int]
           from jsonb_array_elements((select j from cands)) e where (e ->> 'id')::uuid = (select id from q)),
  array[3, 1], 'Room setup gets each question''s first-answer totals');
select ok((select bool_and(e ? 'answered' and e ? 'correct') from jsonb_array_elements(public.daily_mix_candidates()) e),
  'and so does the classic mix');

-- ── Dashboard ────────────────────────────────────────────────────────────────
select is(internal.median_seconds(array[0, 2, 1, 1] || array_fill(0, array[27])), 1,
  'The median answer time comes from the buckets');
select is(internal.median_seconds(array_fill(0, array[31])), null, 'and is empty with no answers');
select is((select shown from metrics.question_rates
           where ref = (select ref from public.questions where id = (select id from dq where n = 1))), 62,
  'The question rates view adds up every mode');

-- ── Retention ────────────────────────────────────────────────────────────────
delete from auth.users where id = (select p1 from u);
select is((select count(*)::int from public.question_firsts where user_id = (select p1 from u)), 0,
  'A deleted player''s first-answer marks go with them');
select is((select shown from public.question_stats
           where question_id = (select id from dq where n = 1) and mode = 'daily'), 62,
  'The anonymous totals stay');

select * from finish();
rollback;
