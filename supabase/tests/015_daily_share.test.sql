-- Sharing the Daily, and the classic mix leaving out faith.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

\ir fixtures/game.psql

-- Start from no Dailies: playing locally leaves today's classic mix behind (rolled back below).
delete from public.daily_attempts;
delete from public.daily_puzzles;

-- ── The mix ──────────────────────────────────────────────────────────────────
select ok(exists (select 1 from public.questions where status = 'approved' and category_id = 'faith'),
  'The bank has faith questions');
select ok(not exists (select 1 from jsonb_array_elements(public.daily_mix_candidates()) e
                      where e ->> 'categoryId' = 'faith'),
  'A Daily the whole world plays never draws them');

-- ── Sharing ──────────────────────────────────────────────────────────────────
create temp table d as select (now() at time zone 'UTC')::date as today;
create temp table qs as
  select row_number() over (order by ref) as n, id from public.questions
  where status = 'approved' and age_rating = 'all' and category_id = 'science' order by ref limit 7;
insert into public.daily_puzzles (date, source, theme) values ((select today from d), 'written', 'Light');
insert into public.daily_questions (date, position, question_id, option_order)
select (select today from d), n::smallint, id, '{0,1,2,3}' from qs;
create temp table u as select pg_temp.new_user() as me, pg_temp.new_user() as other;
create temp table a as select (public.daily_start((select me from u), (select today from d), 'today', 'UTC',
  (select today from d)) ->> 'attemptId')::uuid as id;

select ok(not has_function_privilege('authenticated', 'public.daily_shared(uuid, uuid, text)', 'execute'),
  'Shares are recorded by the server only');
select throws_ok(format($$ select public.daily_shared(%L, %L, 'grid') $$, (select me from u), (select id from a)),
  'P0001', 'daily.notFinished', 'Only a finished Daily can be shared');

update public.daily_attempts set status = 'finished', finished_at = now(), correct_count = 5, points = 6000
where id = (select id from a);
select public.daily_shared((select me from u), (select id from a), 'challenge');
select is((select payload ->> 'method' from public.game_events
           where type = 'daily_shared' and user_id = (select me from u)),
  'challenge', 'A share is recorded with its method');
select throws_ok(format($$ select public.daily_shared(%L, %L, 'email') $$, (select me from u), (select id from a)),
  '22023', 'daily.invalidNote', 'Only grid and challenge are methods');
select throws_ok(format($$ select public.daily_shared(%L, %L, 'grid') $$, (select other from u), (select id from a)),
  '42501', 'not_your_attempt', 'Nobody shares someone else''s Daily');

select * from finish();
rollback;
