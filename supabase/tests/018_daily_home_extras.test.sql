-- Daily Home (design guide §16, D1): how many have played today, and yesterday's stumper, served
-- only once its day has ended everywhere and it has 50 first answers.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

\ir fixtures/game.psql

delete from public.daily_attempts;
delete from public.daily_puzzles;

-- "base" is today at UTC−12: the day before it has ended everywhere, it has not.
create temp table d as select (now() at time zone 'Etc/GMT+12')::date as base;
create temp table qs as
  select row_number() over (order by ref) as n, id, correct_index, options, text
  from public.questions where status = 'approved' and age_rating = 'all' and category_id = 'general'
  order by ref limit 14;
insert into public.daily_puzzles (date, source)
select (select base from d) - k, 'mix' from generate_series(0, 1) k;
-- Over everywhere: base − 1, questions 1–7. Still live somewhere: base, questions 8–14.
insert into public.daily_questions (date, position, question_id, option_order)
select (select base from d) - 1, n::smallint, id, '{3,2,1,0}' from qs where n <= 7;
insert into public.daily_questions (date, position, question_id, option_order)
select (select base from d), (n - 7)::smallint, id, '{0,1,2,3}' from qs where n > 7;
create temp table s7 as select id, correct_index, options, text from qs where n = 7;

-- ── Server only ──────────────────────────────────────────────────────────────
select ok(not has_function_privilege('anon', 'public.daily_home_extras(date)', 'execute'),
  'Players cannot read the Home extras directly');
select ok(not has_function_privilege('authenticated', 'public.daily_home_extras(date)', 'execute'),
  'signed in or not');

-- ── The player count ─────────────────────────────────────────────────────────
create temp table u as
  select pg_temp.new_user() as a, pg_temp.new_user() as b, pg_temp.new_user() as c, pg_temp.new_user() as e;
insert into public.daily_attempts (date, user_id, kind, status, finished_at, correct_count, points)
values ((select base from d), (select a from u), 'today', 'finished', now(), 5, 6000),
       ((select base from d), (select b from u), 'today', 'finished', now(), 2, 2500),
       ((select base from d), (select c from u), 'catchup', 'finished', now(), 7, 9000);
insert into public.daily_attempts (date, user_id, kind) values ((select base from d), (select e from u), 'today');
select is((public.daily_home_extras((select base from d)) ->> 'players')::int, 2,
  'Players counts finished first attempts that day, not catch-ups or unfinished ones');

-- ── Yesterday's stumper ──────────────────────────────────────────────────────
insert into public.question_stats (question_id, mode, shown, answered, correct, picks)
select id, 'daily', 49, 45, 4, '{4,30,6,5}' from s7;
select is(public.daily_home_extras((select base from d)) -> 'stumper', 'null'::jsonb,
  'No stumper under 50 first answers');

update public.question_stats set shown = 60, answered = 55 where question_id = (select id from s7);
select is(public.daily_home_extras((select base from d)) -> 'stumper' ->> 'date', ((select base from d) - 1)::text,
  'From 50 answers, yesterday''s question 7 is the stumper');
select is(public.daily_home_extras((select base from d)) -> 'stumper' ->> 'text', (select text from s7),
  'with its text');
select is(public.daily_home_extras((select base from d)) -> 'stumper' -> 'options',
  (select to_jsonb(array[options[4], options[3], options[2], options[1]]) from s7),
  'its options in the order everyone saw that day');
select is((public.daily_home_extras((select base from d)) -> 'stumper' -> 'world' ->> 'correct')::int,
  (select 3 - correct_index from s7), 'and the right answer''s place in that order');

-- A Daily still live somewhere never gives its answer away: the day before is shown instead.
insert into public.question_stats (question_id, mode, shown, answered, correct, picks)
select id, 'daily', 80, 80, 10, '{10,40,20,10}' from qs where n = 14;
select is(public.daily_home_extras((select base from d) + 1) -> 'stumper' ->> 'date', ((select base from d) - 1)::text,
  'A Daily not over everywhere is skipped for the one before');
select is(public.daily_home_extras((select base from d) + 3) -> 'stumper', 'null'::jsonb,
  'Nothing older than the day before yesterday');

select * from finish();
rollback;
