-- The new rounds in play (ADR-0037, PR B1): a game stores each round's type and multiplier,
-- checked against its question and room; answers are a slot or a number as the round needs; a
-- closest number's answer stays on the server until the round closes; snapshots carry the new
-- keys only when a round uses them. The engine's scoring is in packages/game-engine.
begin;
create extension if not exists pgtap with schema extensions;
\ir fixtures/game.psql
select plan(39);

-- ── A room with true or false, closest number and surprises ────────────────────
insert into public.questions (ref, category_id, text, options, correct_index, explanation, source_url,
  source_quote, difficulty_declared, age_rating, status, approved_at, type, answer_value, unit, decimals, alt_answer)
values
  ('gen-9101', 'general', 'Mount Kilimanjaro is the highest mountain in Africa.', '{True,False}', 0,
   'It rises 5,895 m.', 'https://example.org', 'Quote.', 'easy', 'all', 'approved', now(), 'trueFalse',
   null, null, null, null),
  ('gen-9102', 'general', 'How tall is Mount Kilimanjaro, in metres?', '{}', null,
   'It rises 5,895 m.', 'https://example.org', 'Quote.', 'medium', 'all', 'approved', now(), 'closest',
   5895, 'm', 0, '19,341 ft');

select pg_temp.new_user() as u_host \gset
select pg_temp.new_user() as u_sam \gset
select pg_temp.new_room('RNDS26', :'u_host') as room \gset
select host_player_id as host from public.rooms where id = :'room' \gset
select pg_temp.add_player(:'room', :'u_sam', 'Sam', 'hoot') as sam \gset
update public.rooms set settings = settings
  || '{"roundTypes": ["choice", "trueFalse", "closest"], "surprises": true}' where id = :'room';

-- Round 1 true or false, round 2 closest number at double points, rounds 3–5 four answers.
create temp table plan as
select jsonb_build_object(
  'rulesetId', 'classic', 'rulesetVersion', 3, 'seed', 42, 'introMs', 3000, 'answerGraceMs', 500,
  'pacing', '{"introMs":3000,"revealMs":5000,"boardMs":5000,"podiumMs":6000,"awardMs":1500,"closeFallbackMs":1500}'::jsonb,
  'players', jsonb_build_array(:'host'::uuid, :'sam'::uuid),
  'rounds', jsonb_build_array(
      jsonb_build_object('roundNo', 1, 'questionId', (select id from public.questions where ref = 'gen-9101'),
        'optionOrder', '[0,1]'::jsonb, 'type', 'trueFalse', 'multiplier', 1, 'timeLimitMs', 20000),
      jsonb_build_object('roundNo', 2, 'questionId', (select id from public.questions where ref = 'gen-9102'),
        'optionOrder', '[]'::jsonb, 'type', 'closest', 'multiplier', 2, 'timeLimitMs', 20000))
    || (select jsonb_agg(jsonb_build_object('roundNo', n + 2, 'questionId', id, 'optionOrder', '[3,2,1,0]'::jsonb,
                           'type', 'choice', 'multiplier', 1, 'timeLimitMs', 20000))
        from (select id, row_number() over (order by ref) n from public.questions
              where ref like 'gk-%' and status = 'approved' order by ref limit 3) q)
) as p;
grant select on plan to service_role;
-- The plan with one round changed.
create function pg_temp.plan_with(p_no int, p_change jsonb) returns jsonb language sql as $$
  select jsonb_set(p, '{rounds}', (select jsonb_agg(case when (r ->> 'roundNo')::int = p_no then r || p_change else r end)
                                   from jsonb_array_elements(p -> 'rounds') r)) from plan
$$;
grant execute on function pg_temp.plan_with(int, jsonb) to service_role;

-- ── Starting: each round checked against its question and the room ────────────
set local role service_role;
select throws_ok(format('select public.start_game(%L, %L, %L)', :'u_host', :'room', pg_temp.plan_with(1, '{"type": "choice", "optionOrder": [0, 1, 2, 3]}')),
  '22023', 'plan_mismatch', 'A round plays its question''s own type');
select throws_ok(format('select public.start_game(%L, %L, %L)', :'u_host', :'room', pg_temp.plan_with(3, '{"multiplier": 3}')),
  '23514', null, 'Only double points: no triple');
select throws_ok(format('select public.start_game(%L, %L, %L)', :'u_host', :'room', pg_temp.plan_with(3, '{"timeLimitMs": 25000}')),
  '22023', 'plan_mismatch', 'A four-answer round has the room''s clock');
select throws_ok(format('select public.start_game(%L, %L, %L)', :'u_host', :'room', pg_temp.plan_with(1, '{"optionOrder": [1, 0]}')),
  '23514', null, 'True or false is never shuffled');
select throws_ok(format('select public.start_game(%L, %L, %L)', :'u_host', :'room', pg_temp.plan_with(2, '{"optionOrder": [0, 1, 2, 3]}')),
  '23514', null, 'A closest number has no options');
reset role;
update public.rooms set settings = settings - 'surprises' where id = :'room';
set local role service_role;
select throws_ok(format('select public.start_game(%L, %L, %L)', :'u_host', :'room', (select p from plan)),
  '22023', 'plan_mismatch', 'Double points only with Surprises on');
reset role;
update public.rooms set settings = settings || '{"surprises": true, "roundTypes": ["choice", "trueFalse"]}' where id = :'room';
set local role service_role;
select throws_ok(format('select public.start_game(%L, %L, %L)', :'u_host', :'room', (select p from plan)),
  '22023', 'plan_mismatch', 'and only the types the room allows');
reset role;
update public.rooms set settings = settings || '{"roundTypes": ["choice", "trueFalse", "closest"]}' where id = :'room';
set local role service_role;
select public.start_game(:'u_host', :'room', (select p from plan)) ->> 'gameId' as game \gset
reset role;
select is((select array_agg(type || ':' || multiplier order by round_no) from public.rounds where game_id = :'game'),
  '{trueFalse:1,closest:2,choice:1,choice:1,choice:1}'::text[], 'A valid plan stores each round''s type and multiplier');

-- ── Round 1: true or false ───────────────────────────────────────────────────
select id as round1 from public.rounds where game_id = :'game' and round_no = 1 \gset
update public.rounds set intro_at = now() - interval '4 s', revealed_at = now() - interval '1 s',
  ends_at = now() + interval '19 s' where id = :'round1';
set local role service_role;
select throws_ok(format('select public.submit_answer(%L, %L, 2)', :'u_sam', :'round1'), '22023', 'invalid_choice',
  'True or false has two answers');
select throws_ok(format('select public.submit_answer(%L, %L, null, 7)', :'u_sam', :'round1'), '22023', 'invalid_choice',
  'and takes a tap, not a number');
select is((public.submit_answer(:'u_sam', :'round1', 0) ->> 'answered')::int, 1, 'True is accepted');
reset role;

create function pg_temp.snap(p_user uuid) returns jsonb language sql as $$
  select internal.room_snapshot(r, rp) from public.rooms r
  join public.room_players rp on rp.room_id = r.id and rp.user_id = p_user
  where r.id = (select room_id from public.games order by started_at desc limit 1)
$$;
select is(pg_temp.snap(:'u_sam') -> 'game' -> 'round' -> 'question' -> 'options', '["True", "False"]'::jsonb,
  'Phones see True then False');
select is(pg_temp.snap(:'u_sam') -> 'game' -> 'round' ->> 'type', 'trueFalse', 'and the round''s type');
select ok(not (pg_temp.snap(:'u_sam') -> 'game' -> 'round' ? 'multiplier'), 'A single-points round has no multiplier key');

-- Close round 1 as the engine would.
create function pg_temp.outcome(p_results jsonb, p_sam_score int, p_counts jsonb, p_next int) returns jsonb language sql as $$
  select jsonb_build_object(
    'results', p_results,
    'players', jsonb_build_array(
      jsonb_build_object('playerId', (select id from public.room_players where nickname = 'Sam' order by joined_at desc limit 1),
        'score', p_sam_score, 'streak', 1, 'bestStreak', 1, 'correctCount', 1, 'correctTMs', 1000, 'rank', 1,
        'prevRank', 1, 'halftimeRank', null, 'answeredCount', p_next - 1, 'halftimeScore', null,
        'fastestTMs', 1000, 'fastestRoundNo', 1, 'boldCount', 0),
      jsonb_build_object('playerId', (select id from public.room_players where nickname = 'Host' order by joined_at desc limit 1),
        'score', 0, 'streak', 0, 'bestStreak', 0, 'correctCount', 0, 'correctTMs', 0, 'rank', 2, 'prevRank', 1,
        'halftimeRank', null, 'answeredCount', 0, 'halftimeScore', null, 'fastestTMs', null, 'fastestRoundNo', null,
        'boldCount', 0)),
    'summary', jsonb_build_object('counts', p_counts, 'gotIt', 1, 'moment', null),
    'next', jsonb_build_object('kind', 'round', 'roundNo', p_next),
    'schedule', jsonb_build_object('introDelayMs', 0, 'introMs', 3000, 'timeLimitMs', 20000))
$$;
grant execute on function pg_temp.outcome(jsonb, int, jsonb, int) to service_role;
update public.rounds set ends_at = now() - interval '600 ms' where id = :'round1';
select (select internal.ms(received_at) from public.answers where round_id = :'round1') as latest1 \gset
set local role service_role;
select is(public.apply_round_result(:'u_sam', :'round1', 1, :'latest1', pg_temp.outcome(jsonb_build_array(
    jsonb_build_object('playerId', :'sam'::uuid, 'outcome', 'correct', 'tMs', 1000, 'speedPoints', 475,
                       'streakPoints', 0, 'points', 1475, 'streak', 1),
    jsonb_build_object('playerId', :'host'::uuid, 'outcome', 'missed', 'tMs', null, 'speedPoints', 0,
                       'streakPoints', 0, 'points', 0, 'streak', 0)), 1475, '[1,0,0,0]', 2)) ->> 'status',
  'applied', 'Round 1 closes');
reset role;
select is((select array[correct_choice::text, coalesce(answer_value::text, 'none')] from public.rounds where id = :'round1'),
  '{0,none}', 'True or false stores its right slot');
select is((select array[answered_count::int, fastest_t_ms, fastest_round_no::int] from public.game_players where player_id = :'sam'),
  '{1,1000,1}'::int[], 'and the new awards'' running totals');

-- ── Round 2: closest number at double points ─────────────────────────────────
select id as round2 from public.rounds where game_id = :'game' and round_no = 2 \gset
update public.rounds set intro_at = now() - interval '1 s', revealed_at = now() + interval '2 s',
  ends_at = now() + interval '22 s' where id = :'round2';
select is(pg_temp.snap(:'u_sam') -> 'game' -> 'round' -> 'multiplier', '2'::jsonb,
  'The intro announces double points before the question');
select ok(pg_temp.snap(:'u_sam') -> 'game' -> 'round' -> 'question' = 'null'::jsonb, 'while the question waits');
update public.rounds set intro_at = now() - interval '4 s', revealed_at = now() - interval '1 s',
  ends_at = now() + interval '19 s' where id = :'round2';
select is((pg_temp.snap(:'u_sam') -> 'game' -> 'round' -> 'question') - 'text' - 'categoryId' - 'difficulty',
  '{"type": "closest", "unit": "m", "decimals": 0, "options": []}'::jsonb,
  'Phones see the unit and the places a guess may have');
select ok(position('5895' in pg_temp.snap(:'u_sam')::text) = 0, 'and never the answer before the round closes');

set local role service_role;
select throws_ok(format('select public.submit_answer(%L, %L, 1)', :'u_sam', :'round2'), '22023', 'invalid_choice',
  'A closest number takes a number, not a tap');
select throws_ok(format('select public.submit_answer(%L, %L, null, 5000.5)', :'u_sam', :'round2'), '22023', 'invalid_choice',
  'with no more places than the question allows');
select throws_ok(format('select public.submit_answer(%L, %L, null, 1e13)', :'u_sam', :'round2'), '22023', 'invalid_choice',
  'and within reason');
select is((public.submit_answer(:'u_sam', :'round2', null, 5017) ->> 'answered')::int, 1, 'A whole number is accepted');
select is((select (l -> 'round') - 'roundNo' - 'revealedAt' - 'endsAt' - 'timeLimitMs'
           from public.load_round_for_close(:'u_sam', :'round2') l),
  '{"type": "closest", "answer": 5895, "multiplier": 2}'::jsonb,
  'The server alone reads the answer to score it');
select is(public.load_round_for_close(:'u_sam', :'round2') -> 'answers' -> 0 -> 'value', '5017'::jsonb, 'with the guess');
reset role;
select is(pg_temp.snap(:'u_sam') -> 'game' -> 'round' -> 'myValue', '5017'::jsonb, 'A phone sees its own number');
select ok(position('5017' in pg_temp.snap(:'u_host')::text) = 0, 'and no one else''s');

update public.rounds set ends_at = now() - interval '600 ms' where id = :'round2';
select (select internal.ms(received_at) from public.answers where round_id = :'round2') as latest2 \gset
set local role service_role;
select is(public.apply_round_result(:'u_sam', :'round2', 1, :'latest2', pg_temp.outcome(jsonb_build_array(
    jsonb_build_object('playerId', :'sam'::uuid, 'outcome', 'correct', 'tMs', 4000, 'speedPoints', 0,
                       'streakPoints', 200, 'points', 2400, 'streak', 2, 'distance', 878, 'exactPoints', 0,
                       'multiplier', 2),
    jsonb_build_object('playerId', :'host'::uuid, 'outcome', 'missed', 'tMs', null, 'speedPoints', 0,
                       'streakPoints', 0, 'points', 0, 'streak', 0, 'distance', null, 'exactPoints', 0,
                       'multiplier', 2)), 3875, '[0,0,0,0]', 3)) ->> 'status',
  'applied', 'Round 2 closes');
reset role;
select is((select array[coalesce(correct_choice::text, 'none'), answer_value::text] from public.rounds where id = :'round2'),
  '{none,5895}', 'A closest number stores its answer, with no slot');
select is((select array[distance, exact_points] from public.answers where round_id = :'round2'), '{878,0}'::numeric[],
  'and how far the guess was');
select is((select (summary -> 'players' -> 0) - 'playerId' from public.rounds where id = :'round2'),
  '{"correct": true, "points": 2400, "speedPoints": 0, "streakPoints": 200, "streak": 2, "distance": 878, "exactPoints": 0, "multiplier": 2}'::jsonb,
  'Each result carries its distance and multiplier');
select is((pg_temp.snap(:'u_sam') -> 'game' -> 'result') - 'roundId' - 'no' - 'explanation' - 'counts' - 'gotIt' - 'players' - 'moment' - 'next',
  '{"type": "closest", "answer": 5895, "unit": "m", "altAnswer": "19,341 ft", "multiplier": 2, "correctChoice": null}'::jsonb,
  'The reveal shows the answer in both units');
select is((select array[shown, answered] from public.question_stats
           where question_id = (select id from public.questions where ref = 'gen-9102')),
  '{2,1}'::int[], 'World stats count a number as an answer and a miss as a miss');
select is((select payload ->> 'type' from public.game_events
           where type = 'question_answered' and round_id = :'round2'),
  'closest', 'Analytics hear the question type');

-- ── Four answers stay as they were ───────────────────────────────────────────
select ok(not (pg_temp.snap(:'u_sam') -> 'game' -> 'round' ?| array['type', 'multiplier', 'myValue']),
  'A four-answer round at single points has none of the new keys');
select ok(not (internal.round_result_json((select r from public.rounds r where r.id = :'round1'))
               ?| array['multiplier', 'answer', 'unit', 'altAnswer']),
  'nor does its reveal, beyond its type');

-- ── Results list a closest number's answer with its unit ─────────────────────
update public.games set status = 'finished', finished_at = now(), awards = '[]' where id = :'game';
select is((select q ->> 'answer' from jsonb_array_elements(pg_temp.snap(:'u_sam') -> 'game' -> 'final' -> 'questions') q
           where (q ->> 'no')::int = 2), '5,895 m', 'The results show 5,895 m');

select * from finish();
rollback;
