-- Question reports (ADR-0025, ADR-0030): only after the reveal, once per player, flagged at 3, held
-- when offensive, out of play while held, raw reports gone after 30 days, and the finished game's
-- snapshot listing the questions each player saw.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

\ir fixtures/game.psql

delete from public.daily_attempts;
delete from public.daily_puzzles;

-- A game with a host, a player, a late joiner who came in at round 3, and someone outside it.
create temp table u as select pg_temp.new_user() as host, pg_temp.new_user() as amy,
  pg_temp.new_user() as late, pg_temp.new_user() as outsider, pg_temp.new_user() as bo,
  pg_temp.new_user() as cy;
create temp table rm as select pg_temp.new_room('RPT234', (select host from u)) as id;
select pg_temp.add_player((select id from rm), (select amy from u), 'Amy', 'fox');
select pg_temp.add_player((select id from rm), (select late from u), 'Lee', 'owl');
select pg_temp.add_player((select id from rm), (select bo from u), 'Bo', 'cat');
select pg_temp.add_player((select id from rm), (select cy from u), 'Cy', 'bee');
create temp table g as select pg_temp.start_game((select id from rm)) as id;
update public.game_players set first_round_no = 3
where game_id = (select id from g)
  and player_id = (select id from public.room_players where user_id = (select late from u));
create temp table r1 as select pg_temp.schedule((select id from g), 1, interval '-5 seconds') as id;
create temp table q1 as select question_id as id from public.rounds where id = (select id from r1);

select ok(not has_function_privilege('authenticated', 'public.report_question(uuid, text, uuid, uuid, int)', 'execute'),
  'Reports go through the server only');
select throws_ok(format($$ select public.report_question(%L, 'wrong', %L) $$, (select amy from u), (select id from r1)),
  'P0001', 'report.notRevealed', 'Nobody reports a question before its answer is out');

select pg_temp.close((select id from r1), 1);
select lives_ok(format($$ select public.report_question(%L, 'wrong', %L) $$, (select amy from u), (select id from r1)),
  'A player reports a revealed question');
select public.report_question((select amy from u), 'unclear', (select id from r1));
select is((select sum(reports)::int from public.question_report_totals where question_id = (select id from q1)), 1,
  'A second report from the same player is not counted');
select throws_ok(format($$ select public.report_question(%L, 'wrong', %L) $$, (select late from u), (select id from r1)),
  'P0001', 'report.notRevealed', 'A late joiner never saw that round');
select throws_ok(format($$ select public.report_question(%L, 'wrong', %L) $$, (select outsider from u), (select id from r1)),
  'P0001', 'report.notRevealed', 'Nobody outside the game reports its rounds');
select throws_ok(format($$ select public.report_question(%L, 'rude', %L) $$, (select amy from u), (select id from r1)),
  '22023', 'report.invalid', 'Only the four reasons are accepted');
select throws_ok(format($$ select public.report_question(%L, 'wrong') $$, (select amy from u)),
  '22023', 'report.invalid', 'A report names a round or a Daily question');

select ok(not exists (select 1 from public.question_reviews where question_id = (select id from q1)),
  'One report flags nothing');
select public.report_question((select bo from u), 'wrong', (select id from r1));
select public.report_question((select host from u), 'outdated', (select id from r1));
select is((select held from public.question_reviews where question_id = (select id from q1) and resolved_at is null),
  false, 'Three reports put it in the review queue, still in play');

-- The finished game lists the rounds each player saw, to report after the game (ADR-0030).
update public.games set status = 'finished', finished_at = now(), awards = '[]' where id = (select id from g);
select pg_temp.act_as((select amy from u));
select is(jsonb_array_length(public.get_room_snapshot('RPT234') -> 'game' -> 'final' -> 'questions'), 1,
  'After the game, a player gets the questions of the rounds they played');
reset role;
select pg_temp.act_as((select late from u));
select is(jsonb_array_length(public.get_room_snapshot('RPT234') -> 'game' -> 'final' -> 'questions'), 0,
  'A late joiner gets none of the rounds before they came in');
reset role;

-- ── The Daily ────────────────────────────────────────────────────────────────
create temp table d as select (now() at time zone 'UTC')::date as today;
create temp table qs as
  select row_number() over (order by ref) as n, id from public.questions
  where status = 'approved' and age_rating = 'all' and category_id = 'science' order by ref limit 7;
insert into public.daily_puzzles (date, source, theme) values ((select today from d), 'written', 'Light');
insert into public.daily_questions (date, position, question_id, option_order)
select (select today from d), n::smallint, id, '{0,1,2,3}' from qs;
create temp table a as select (public.daily_start((select amy from u), (select today from d), 'today', 'UTC',
  (select today from d)) ->> 'attemptId')::uuid as id;
insert into public.daily_answers (attempt_id, position, ends_at, outcome, points, speed_points, streak_points, streak)
values ((select id from a), 1, now(), 'missed', 0, 0, 0, 0);
insert into public.daily_answers (attempt_id, position, ends_at) values ((select id from a), 2, now() + interval '20 seconds')
on conflict (attempt_id, position) do nothing;

select throws_ok(format($$ select public.report_question(%L, 'wrong', p_attempt_id => %L, p_position => 2) $$,
    (select amy from u), (select id from a)),
  'P0001', 'report.notRevealed', 'A Daily question is reported only once it is scored');
select throws_ok(format($$ select public.report_question(%L, 'wrong', p_attempt_id => %L, p_position => 1) $$,
    (select bo from u), (select id from a)),
  'P0001', 'report.notRevealed', 'Nobody reports from someone else''s Daily');
select public.report_question((select amy from u), 'offensive', p_attempt_id => (select id from a), p_position => 1);
select is((select mode from public.question_reports
           where user_id = (select amy from u) and question_id = (select id from qs where n = 1)),
  'daily', 'A report from the Daily is recorded as one');
select ok((select held from public.question_reviews where question_id = (select id from qs where n = 1)),
  'An offensive report holds the question at once');

-- ── Held questions leave play ────────────────────────────────────────────────
create temp table h as select id from public.questions
  where status = 'approved' and age_rating = 'all' and category_id = 'general'
    and not exists (select 1 from public.daily_questions dq where dq.question_id = questions.id)
  order by ref limit 1;
insert into public.question_reviews (question_id, held) values ((select id from h), true);
create temp table lobby as select pg_temp.new_room('HKD234', (select host from u)) as id;
select ok(not exists (select 1 from jsonb_array_elements(public.daily_mix_candidates()) e
                      where (e ->> 'id')::uuid = (select id from h)),
  'A held question is out of the classic mix');
select ok(not exists (select 1 from jsonb_array_elements(
                        public.load_game_start((select host from u), (select id from lobby)) -> 'candidates') e
                      where (e ->> 'id')::uuid = (select id from h)),
  'A held question is out of rooms');
select ok(exists (select 1 from metrics.question_review where ref = (select ref from public.questions where id = (select id from h)) and held),
  'The review queue lists it, held first');

select internal.resolve_question_review((select ref from public.questions where id = (select id from h)), 'Checked: fine');
select ok(exists (select 1 from jsonb_array_elements(public.daily_mix_candidates()) e
                  where (e ->> 'id')::uuid = (select id from h)),
  'Once reviewed, it is back in play');

-- ── Retention ────────────────────────────────────────────────────────────────
update public.question_reports set reported_at = now() - interval '31 days' where user_id = (select amy from u);
select internal.clear_question_reports();
select ok(not exists (select 1 from public.question_reports where user_id = (select amy from u)),
  'Reports go after 30 days');
select is((select sum(reports)::int from public.question_report_totals where question_id = (select id from q1)), 3,
  'Their totals stay, with no ids');

select * from finish();
rollback;
