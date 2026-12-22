-- The /daily screen's reads and events: a day's Daily and attempt, the review only after the
-- finish, and Go deeper and saved facts only for the player's own scored questions.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

\ir fixtures/game.psql

-- Start from no Dailies: playing locally leaves today's classic mix behind (rolled back below).
delete from public.daily_attempts;
delete from public.daily_puzzles;

create temp table d as select (now() at time zone 'UTC')::date as today;
create temp table qs as
  select row_number() over (order by ref) as n, id, correct_index, options
  from public.questions where status = 'approved' and age_rating = 'all' and category_id = 'general'
  order by ref limit 7;
insert into public.daily_puzzles (date, source, theme) values ((select today from d), 'written', 'The deep ocean');
insert into public.daily_questions (date, position, question_id, option_order)
select (select today from d), n::smallint, id, '{3,2,1,0}' from qs;
create temp table u as select pg_temp.new_user() as me, pg_temp.new_user() as other;

-- ── Server only ──────────────────────────────────────────────────────────────
select ok(not has_function_privilege('authenticated', 'public.daily_load_day(uuid, date)', 'execute'),
  'Players cannot load a Daily directly');
select ok(not has_function_privilege('anon', 'public.daily_review(uuid, uuid)', 'execute'),
  'nor review one');
select ok(not has_function_privilege('authenticated', 'public.daily_note(uuid, uuid, text, int)', 'execute'),
  'nor record events');

-- The API runs stable functions read-only; anything that locks a row must not be stable.
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('daily_load_attempt', 'daily_review')
             and p.provolatile <> 'v'), 0,
  'The reads that lock the attempt are not marked read-only');

-- ── A day ────────────────────────────────────────────────────────────────────
select is(public.daily_load_day((select me from u), (select today from d)),
  jsonb_build_object('puzzle', jsonb_build_object('theme', 'The deep ocean', 'source', 'written', 'questions', 7),
                     'attempt', null),
  'A day shows its Daily and no attempt before the start');
select is(public.daily_load_day((select me from u), (select today from d) + 9),
  '{"puzzle": null, "attempt": null}'::jsonb, 'A date with no Daily shows nothing');

create temp table a as select (public.daily_start((select me from u), (select today from d), 'today', 'UTC',
  (select today from d)) ->> 'attemptId')::uuid as id;
select is(public.daily_load_day((select me from u), (select today from d)) -> 'attempt' ->> 'attemptId',
  (select id::text from a), 'After the start, the day carries the attempt');
select is(public.daily_load_day((select other from u), (select today from d)) -> 'attempt', 'null'::jsonb,
  'Nobody else''s attempt shows');
select is(public.daily_load_attempt((select me from u), (select id from a)) ->> 'kind', 'today',
  'A player loads their own attempt');
select throws_ok(format($$ select public.daily_load_attempt(%L, %L) $$, (select other from u), (select id from a)),
  '42501', 'not_your_attempt', 'and nobody else''s');

-- ── Events ───────────────────────────────────────────────────────────────────
select public.daily_open_question((select me from u), (select id from a), 1);
select throws_ok(format($$ select public.daily_note(%L, %L, 'go_deeper_opened', 1) $$,
  (select me from u), (select id from a)), 'P0001', 'daily.notOpen',
  'Go deeper is noted only once the answer is known');
select public.daily_submit_answer((select me from u), (select id from a), 1,
  3 - (select correct_index from qs where n = 1));
select public.daily_apply_answer((select me from u), (select id from a), 1,
  '{"outcome":"correct","tMs":3000,"speedPoints":425,"streakPoints":0,"points":1425,"streak":1}');
select lives_ok(format($$ select public.daily_note(%L, %L, 'go_deeper_opened', 1) $$,
  (select me from u), (select id from a)), 'Go deeper on a scored question is noted');
select is((select mode from public.game_events where type = 'go_deeper_opened' and user_id = (select me from u)),
  'daily', 'as a Daily event with no room');
select throws_ok(format($$ select public.daily_note(%L, %L, 'daily_finished', 1) $$,
  (select me from u), (select id from a)), '22023', 'daily.invalidNote',
  'Only the two phone events can be noted');
select throws_ok(format($$ select public.daily_note(%L, %L, 'fact_saved', 1) $$,
  (select other from u), (select id from a)), '42501', 'not_your_attempt',
  'Nobody notes on someone else''s attempt');

-- ── Review ───────────────────────────────────────────────────────────────────
select throws_ok(format($$ select public.daily_review(%L, %L) $$, (select me from u), (select id from a)),
  'P0001', 'daily.notFinished', 'No review before the finish: answers stay hidden');

-- Finish the rest: missed, by running the clock out.
update public.daily_answers set ends_at = now() - interval '1 minute' where attempt_id = (select id from a);
do $$
declare i int;
begin
  for i in 2..7 loop
    perform public.daily_open_question((select me from u), (select id from a), i);
    update public.daily_answers set ends_at = now() - interval '1 minute'
    where attempt_id = (select id from a) and position = i;
    perform public.daily_apply_answer((select me from u), (select id from a), i,
      '{"outcome":"missed","tMs":null,"speedPoints":0,"streakPoints":0,"points":0,"streak":0}');
  end loop;
end $$;
select public.daily_finish((select me from u), (select id from a),
  jsonb_build_object('current', 1, 'best', 1, 'lastDate', (select today from d), 'freezeWeeks', '[]'::jsonb));

create temp table r as select public.daily_review((select me from u), (select id from a)) as j;
select is((select jsonb_array_length(j) from r), 7, 'The review has all seven questions');
select is((select j -> 0 ->> 'answer' from r),
  (select options[correct_index + 1] from qs where n = 1), 'each with its right answer');

select * from finish();
rollback;
