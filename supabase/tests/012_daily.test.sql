-- The Daily (ADR-0024): server-only access, no answer key before lock-in, one attempt per Daily,
-- the time-zone bounds, the server clock, catch-up, the streak, upcoming Daily questions held out
-- of rooms, the classic mix, and 30-day retention.
begin;
create extension if not exists pgtap with schema extensions;
select plan(59);

\ir fixtures/game.psql

-- Start from no Dailies: playing locally leaves today's classic mix behind (rolled back below).
delete from public.daily_attempts;
delete from public.daily_puzzles;

-- ── Fixtures ─────────────────────────────────────────────────────────────────
-- Today at UTC is always today somewhere. Another live date: yesterday at UTC−12 or tomorrow at
-- UTC+14 (never both today at UTC).
create temp table d as select
  (now() at time zone 'UTC')::date as today,
  case when (now() at time zone 'Etc/GMT+12')::date <> (now() at time zone 'UTC')::date
       then (now() at time zone 'Etc/GMT+12')::date
       else (now() at time zone 'Etc/GMT-14')::date end as other;
create temp table qs as
  select row_number() over (order by ref) as n, id, correct_index
  from public.questions where status = 'approved' and age_rating = 'all' and category_id = 'general'
  order by ref limit 21;

-- A written Daily: questions 1–7 today, 8–14 yesterday, 15–21 five days ago. Options reversed, so
-- the right slot is 3 − correct_index.
create function pg_temp.daily(p_date date, p_first int) returns void language sql as $$
  insert into public.daily_puzzles (date, source, theme) values (p_date, 'written', 'The deep ocean');
  insert into public.daily_questions (date, position, question_id, option_order)
  select p_date, (n - p_first + 1)::smallint, id, '{3,2,1,0}' from qs where n between p_first and p_first + 6;
$$;
select pg_temp.daily((select today from d), 1);
select pg_temp.daily((select today from d) - 1, 8);
select pg_temp.daily((select today from d) - 5, 15);

create temp table u as select pg_temp.new_user() as me, pg_temp.new_user() as other;
create function pg_temp.slot(p_date date, p_pos int) returns int language sql as $$
  select 3 - q.correct_index from public.daily_questions dq join qs q on q.id = dq.question_id
  where dq.date = p_date and dq.position = p_pos
$$;
-- Answers one question (right or wrong) and stores a score shaped like the engine's.
create function pg_temp.play(p_attempt uuid, p_date date, p_pos int, p_right boolean) returns jsonb
language plpgsql as $$
declare v_choice int := pg_temp.slot(p_date, p_pos);
begin
  if not p_right then v_choice := (v_choice + 1) % 4; end if;
  perform public.daily_open_question((select me from u), p_attempt, p_pos);
  perform public.daily_submit_answer((select me from u), p_attempt, p_pos, v_choice);
  return public.daily_apply_answer((select me from u), p_attempt, p_pos, case when p_right
    then '{"outcome":"correct","tMs":3000,"speedPoints":425,"streakPoints":0,"points":1425,"streak":1}'::jsonb
    else '{"outcome":"wrong","tMs":3000,"speedPoints":0,"streakPoints":0,"points":0,"streak":0}'::jsonb end);
end $$;

-- ── Nobody but the server ────────────────────────────────────────────────────
select ok(not has_table_privilege('authenticated', 'public.daily_questions', 'select'),
  'Players cannot read the Daily schedule');
select ok(not has_table_privilege('authenticated', 'public.daily_answers', 'select'),
  'Players cannot read Daily answers');
select ok(not has_table_privilege('anon', 'public.daily_players', 'select'),
  'Nobody without the server reads streaks');
select ok(not has_function_privilege('authenticated', 'public.daily_start(uuid, date, text, text, date)', 'execute'),
  'Starting a Daily goes through the server');
select ok(not has_function_privilege('authenticated', 'public.daily_apply_answer(uuid, uuid, int, jsonb)', 'execute'),
  'Scores are stored by the server only');
select is((select count(*)::int from pg_class
           where relname in ('daily_settings', 'daily_puzzles', 'daily_questions', 'daily_players',
                             'daily_attempts', 'daily_answers') and relrowsecurity), 6,
  'Row-level security is on for every Daily table');

-- ── Time-zone bounds ─────────────────────────────────────────────────────────
select throws_ok(format($$ select public.daily_start(%L, %L, 'today', 'UTC', %L) $$,
  (select me from u), (select today from d) + 2, (select today from d) + 2),
  'P0001', 'daily.notToday', 'A date that is not today anywhere is refused');
select throws_ok(format($$ select public.daily_start(%L, %L, 'today', 'UTC', %L) $$,
  (select me from u), (select today from d) - 2, (select today from d) - 2),
  'P0001', 'daily.notToday', 'and so is one that has ended everywhere');
select throws_ok(format($$ select public.daily_start(%L, %L, 'today', 'UTC', %L) $$,
  (select me from u), (select today from d), (select today from d) - 1),
  'P0001', 'daily.notToday', 'The recorded zone date must be the date played');
-- Before noon UTC the other live date is yesterday, which has a Daily above: set it aside here.
savepoint no_daily;
delete from public.daily_questions where date = (select other from d);
select throws_ok(format($$ select public.daily_start(%L, %L, 'today', 'Pacific/Kiritimati', %L) $$,
  (select me from u), (select other from d), (select other from d)),
  'P0001', 'daily.notScheduled', 'A live date without a Daily asks for one to be made');
rollback to savepoint no_daily;

-- ── One attempt per Daily ────────────────────────────────────────────────────
create temp table a as select (public.daily_start((select me from u), (select today from d), 'today',
  'Africa/Lagos', (select today from d)) ->> 'attemptId')::uuid as id;
select is((public.daily_start((select me from u), (select today from d), 'today', 'Africa/Lagos',
  (select today from d)) ->> 'attemptId')::uuid, (select id from a),
  'Starting again returns the same attempt');
select is((select count(*)::int from public.daily_attempts where user_id = (select me from u)), 1,
  'One attempt per Daily per player');
select is((select array[zone, zone_date::text] from public.daily_players where user_id = (select me from u)),
  array['Africa/Lagos', (select today from d)::text], 'The zone and its date are recorded');
select is((select count(*)::int from public.game_events
           where type = 'daily_started' and user_id = (select me from u) and room_id is null and mode = 'daily'), 1,
  'daily_started is recorded once, with no room');
select ok(exists (select 1 from public.player_firsts where user_id = (select me from u)),
  'A first Daily is a first game for return rates');
select throws_ok(format($$ select public.daily_open_question(%L, %L, 1) $$, (select other from u), (select id from a)),
  '42501', 'not_your_attempt', 'Nobody else can open your attempt');

-- ── No answer key before lock-in ─────────────────────────────────────────────
select throws_ok(format($$ select public.daily_open_question(%L, %L, 2) $$, (select me from u), (select id from a)),
  'P0001', 'daily.outOfOrder', 'Questions open in order');
create temp table q1 as select public.daily_open_question((select me from u), (select id from a), 1) as j;
select ok(not ((select j from q1) ?| array['correct', 'correctChoice', 'correctIndex', 'explanation', 'deeper']),
  'An open question carries no answer, explanation or fact');
select is((select j -> 'options' from q1),
  (select to_jsonb(array[q.options[4], q.options[3], q.options[2], q.options[1]])
   from public.questions q where q.id = (select id from qs where n = 1)),
  'Options come in the day''s order');
select is((public.daily_open_question((select me from u), (select id from a), 1) ->> 'endsAt'),
  (select j ->> 'endsAt' from q1), 'Opening again keeps the same end time');
select is(((select j ->> 'endsAt' from q1)::bigint - (select j ->> 'openedAt' from q1)::bigint), 20000::bigint,
  'The timer is the Daily''s 20 seconds, on the database clock');
select throws_ok(format($$ select public.daily_open_question(%L, %L, 2) $$, (select me from u), (select id from a)),
  'P0001', 'daily.outOfOrder', 'The next question waits until this one is scored');
select is((public.daily_load_score((select me from u), (select id from a), 1) ->> 'closable')::boolean, false,
  'An unanswered question in time cannot be scored');
select throws_ok(format($$ select public.daily_apply_answer(%L, %L, 1, '{"outcome":"missed"}') $$,
  (select me from u), (select id from a)), 'P0001', 'too_early', 'nor stored');

-- ── Answering ────────────────────────────────────────────────────────────────
create temp table s1 as select public.daily_submit_answer((select me from u), (select id from a), 1,
  pg_temp.slot((select today from d), 1)) as j;
select is((select array[(j ->> 'correct'), (j ->> 'streakBefore')] from s1), array['true', '0'],
  'The submit returns the scoring input: right, no streak before');
select throws_ok(format($$ select public.daily_submit_answer(%L, %L, 1, 0) $$, (select me from u), (select id from a)),
  'P0001', 'already_answered', 'One tap locks: no second answer');
select throws_ok(format($$ select public.daily_apply_answer(%L, %L, 1,
  '{"outcome":"wrong","tMs":3000,"speedPoints":0,"streakPoints":0,"points":0,"streak":0}') $$,
  (select me from u), (select id from a)), '22023', 'daily.scoreMismatch',
  'A score that disagrees with the answer is refused');
create temp table r1 as select public.daily_apply_answer((select me from u), (select id from a), 1,
  '{"outcome":"correct","tMs":2650,"speedPoints":434,"streakPoints":0,"points":1434,"streak":1}') as j;
select is((select (j ->> 'correctChoice')::int from r1), pg_temp.slot((select today from d), 1),
  'The reveal brings the right slot');
select ok((select j ? 'explanation' and j ? 'deeper' from r1), 'and the explanation and longer fact');
select is(public.daily_apply_answer((select me from u), (select id from a), 1, '{"outcome":"missed"}'),
  (select j from r1), 'Storing again changes nothing');

-- Question 2 runs out: too late to answer, then scored as missed.
select public.daily_open_question((select me from u), (select id from a), 2);
update public.daily_answers set opened_at = now() - interval '30 seconds', ends_at = now() - interval '10 seconds'
where attempt_id = (select id from a) and position = 2;
select throws_ok(format($$ select public.daily_submit_answer(%L, %L, 2, 0) $$, (select me from u), (select id from a)),
  'P0001', 'question.tooLate', 'No answer after the time and grace');
select is((public.daily_load_score((select me from u), (select id from a), 2) ->> 'streakBefore')::int, 1,
  'A run-out question can be scored, with the streak so far');
select is(public.daily_apply_answer((select me from u), (select id from a), 2,
  '{"outcome":"missed","tMs":null,"speedPoints":0,"streakPoints":0,"points":0,"streak":0}') ->> 'outcome',
  'missed', 'and is stored as missed');

-- ── Finishing and the streak ─────────────────────────────────────────────────
select throws_ok(format($$ select public.daily_finish(%L, %L, null) $$, (select me from u), (select id from a)),
  'P0001', 'daily.notFinished', 'A Daily finishes after all 7 questions');
select pg_temp.play((select id from a), (select today from d), n, n % 2 = 1) from generate_series(3, 7) n;
select throws_ok(format($$ select public.daily_finish(%L, %L, null) $$, (select me from u), (select id from a)),
  '22023', 'daily.streakMismatch', 'Today''s Daily needs the engine''s streak');
create temp table f as select public.daily_finish((select me from u), (select id from a),
  jsonb_build_object('current', 1, 'best', 1, 'lastDate', (select today from d), 'freezeWeeks', '[]'::jsonb)) as j;
select is((select array[j ->> 'status', j ->> 'correctCount', j ->> 'points'] from f),
  array['finished', '4', (1434 + 3 * 1425)::text], 'The result counts right answers and points');
select is((select j -> 'standing' from f), '{"above":0,"below":0,"players":1}'::jsonb,
  'The standing counts finished first attempts');
select is((select array[streak_current, streak_best] from public.daily_players where user_id = (select me from u)),
  array[1, 1], 'The streak is stored on the server');
select is((public.daily_finish((select me from u), (select id from a), null) ->> 'points'),
  (select j ->> 'points' from f), 'Finishing again changes nothing');
select is((public.daily_start((select me from u), (select today from d), 'today', 'Africa/Lagos',
  (select today from d)) ->> 'status'), 'finished', 'Coming back shows the result, never a second attempt');
select is((select count(*)::int from public.game_events where type = 'daily_finished' and user_id = (select me from u)), 1,
  'daily_finished is recorded once');

-- ── Catch-up ─────────────────────────────────────────────────────────────────
select throws_ok(format($$ select public.daily_start(%L, %L, 'catchup', 'UTC', null) $$,
  (select me from u), (select today from d) - 5), 'P0001', 'daily.notCatchUp',
  'Only a recent Daily can be caught up');
create temp table c as select (public.daily_start((select me from u), (select today from d) - 1, 'catchup', 'UTC', null)
  ->> 'attemptId')::uuid as id;
select pg_temp.play((select id from c), (select today from d) - 1, n, true) from generate_series(1, 7) n;
select throws_ok(format($$ select public.daily_finish(%L, %L, '{"current":2,"best":2,"lastDate":null,"freezeWeeks":[]}') $$,
  (select me from u), (select id from c)), '22023', 'daily.streakMismatch', 'A catch-up never touches the streak');
select is((public.daily_finish((select me from u), (select id from c), null) -> 'standing'), 'null'::jsonb,
  'and has no standing');
select is((select streak_current from public.daily_players where user_id = (select me from u)), 1,
  'The streak is unchanged by a catch-up');

-- ── Upcoming Daily questions stay out of rooms ───────────────────────────────
create temp table room as select pg_temp.new_room('DXY234', (select other from u)) as id;
create temp table cands as select public.load_game_start((select other from u), (select id from room)) -> 'candidates' as j;
select ok(not exists (select 1 from jsonb_array_elements((select j from cands)) e
                      where (e ->> 'id')::uuid in (select id from qs where n <= 7)),
  'Today''s Daily questions are held out of rooms');
select ok(exists (select 1 from jsonb_array_elements((select j from cands)) e
                  where (e ->> 'id')::uuid = (select id from qs where n = 15)),
  'A Daily over everywhere returns its questions to rooms');

-- ── The classic mix ──────────────────────────────────────────────────────────
select ok(not exists (select 1 from jsonb_array_elements(public.daily_mix_candidates()) e
                      where (e ->> 'id')::uuid in (select id from qs)),
  'The mix never reuses a Daily question');
create temp table mix as
  select jsonb_agg(jsonb_build_object('position', n, 'questionId', e ->> 'id', 'optionOrder', '[0,1,2,3]'::jsonb)) as j
  from (select e, row_number() over () as n from jsonb_array_elements(public.daily_mix_candidates()) e limit 7) x;
select is(public.daily_schedule_mix((select today from d) + 1, (select j from mix), 1::smallint), true, 'A mix fills an empty date');
select is(public.daily_schedule_mix((select today from d) + 1, (select j from mix), 1::smallint), false,
  'and never replaces a Daily that exists');
-- Six family-safe questions and one rated adult.
create temp table adult as
  select jsonb_agg(jsonb_build_object('position', n, 'questionId', id, 'optionOrder', '[0,1,2,3]'::jsonb)) as j
  from (select row_number() over (order by ref) as n, id from public.questions
        where status = 'approved' and age_rating = 'all'
          and id not in (select id from qs) order by ref limit 7) x;
update public.questions set age_rating = 'adult'
where id = ((select j from adult) -> 6 ->> 'questionId')::uuid;
select throws_ok(format($$ select public.daily_schedule_mix(%L, %L, 1::smallint) $$, (select today from d) + 3,
  (select j from adult)), '22023', 'daily.mix.invalid', 'A mix is family-safe');
select throws_ok(format($$ select public.daily_schedule_mix(%L, null, 1::smallint) $$, (select today from d) + 3),
  '22023', 'daily.mix.invalid', 'A mix has exactly 7 questions');
select ok(not exists (select 1 from public.daily_puzzles where date = (select today from d) + 3),
  'A refused mix leaves no Daily behind');

-- daily@v2 (ADR-0034, ADR-0041): one question per category in a mix, and the version is kept.
create temp table samecat as
  select jsonb_agg(jsonb_build_object('position', n, 'questionId', id, 'optionOrder', '[0,1,2,3]'::jsonb)) as j
  from (select row_number() over (order by ref) as n, id from public.questions
        where status = 'approved' and age_rating = 'all' and category_id = 'science'
          and id not in (select id from qs)
          and not exists (select 1 from public.daily_questions dq where dq.question_id = questions.id)
        order by ref limit 7) x;
select throws_ok(format($$ select public.daily_schedule_mix(%L, %L, 2::smallint) $$, (select today from d) + 4,
  (select j from samecat)), '22023', 'daily.mix.invalid', 'A daily@v2 mix takes one question per category');
create temp table onecat as
  select jsonb_agg(jsonb_build_object('position', n, 'questionId', id, 'optionOrder', '[0,1,2,3]'::jsonb)) as j
  from (select row_number() over (order by category_id) as n, id from (
          select distinct on (category_id) category_id, id from public.questions
          where status = 'approved' and age_rating = 'all' and id not in (select id from qs)
            and not exists (select 1 from public.daily_questions dq where dq.question_id = questions.id)
          order by category_id, ref) c
        order by category_id limit 7) x;
select is(public.daily_schedule_mix((select today from d) + 4, (select j from onecat), 2::smallint), true,
  'A mix from seven categories is stored');
select is((select ruleset_version from public.daily_puzzles where date = (select today from d) + 4), 2::smallint,
  'with the ruleset version it was made with');

-- ── Retention ────────────────────────────────────────────────────────────────
update auth.users set created_at = now() - interval '40 days', last_sign_in_at = null
where id = (select me from u);
update public.daily_attempts set started_at = now() - interval '31 days' where id = (select id from c);
update public.game_events set created_at = now() - interval '31 days'
where user_id = (select me from u) and room_id is null;
select internal.delete_old_data();
select is((select count(*)::int from public.daily_attempts where id = (select id from c)), 0,
  'Daily attempts go after 30 days');
select is((select count(*)::int from public.game_events where user_id = (select me from u) and room_id is null), 0,
  'and so do Daily events');
select ok(exists (select 1 from auth.users where id = (select me from u)),
  'A player who plays the Daily is not deleted as inactive');

select * from finish();
rollback;
