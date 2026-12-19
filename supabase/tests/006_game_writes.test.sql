-- Game write functions' guards (docs/tech/05#why-the-close-is-safe, docs/tech/06#functions).
-- The happy path with the real engine is in supabase/integration/game-flow.test.ts.
begin;
create extension if not exists pgtap with schema extensions;
\ir fixtures/game.psql
select plan(30);

select pg_temp.new_user() as u_host \gset
select pg_temp.new_user() as u_sam \gset
select pg_temp.new_user() as u_late \gset
select pg_temp.new_user() as u_other \gset
select pg_temp.new_room('K7RX4M', :'u_host') as room \gset
select host_player_id as host from public.rooms where id = :'room' \gset

-- A 5-round plan as the engine would send it (options reversed)
create temp table plan as
select jsonb_build_object(
  'rulesetId', 'classic', 'rulesetVersion', 1, 'seed', 42, 'introMs', 3000, 'answerGraceMs', 500,
  'pacing', '{"introMs":3000,"revealMs":5000,"boardMs":5000,"podiumMs":6000,"awardMs":1500,"closeFallbackMs":1500}'::jsonb,
  'rounds', (select jsonb_agg(jsonb_build_object('roundNo', n, 'questionId', id, 'optionOrder', '[3,2,1,0]'::jsonb))
             -- Fun & Weird's first five: the checks below rely on fw-0001's key.
             from (select id, row_number() over (order by ref) n from public.questions
                   where ref like 'fw-%' order by ref limit 5) q)
) as p;
grant select on plan to service_role;

-- ── Starting ─────────────────────────────────────────────────────────────────
set local role service_role;
select throws_ok(format($$ select public.start_game(%L, %L, (select p || jsonb_build_object('players', jsonb_build_array(%L)) from plan)) $$,
  :'u_host', :'room', :'host'), 'P0001', 'lobby.needPlayers', 'A game needs two connected players');
reset role;
select pg_temp.add_player(:'room', :'u_sam', 'Sam', 'hoot') as sam \gset
set local role service_role;
select throws_ok(format($$ select public.load_game_start(%L, %L) $$, :'u_sam', :'room'), '42501', 'not_host',
  'Only the host loads a game start');
select is(jsonb_array_length(public.load_game_start(:'u_host', :'room') -> 'players'), 2, 'The start sees both connected players');
select throws_ok(format($$ select public.start_game(%L, %L, (select p || jsonb_build_object('players', jsonb_build_array(%L, %L)) from plan)) $$,
  :'u_sam', :'room', :'host', :'sam'), '42501', 'not_host', 'Only the host starts');
select throws_ok(format($$ select public.start_game(%L, %L, (select p || jsonb_build_object('players', jsonb_build_array(%L, %L, %L)) from plan)) $$,
  :'u_host', :'room', :'host', :'sam', :'u_other'), 'P0001', 'lobby.needPlayers', 'Every planned player must be in the room');
select throws_ok(format($$ select public.start_game(%L, %L, (select jsonb_set(p, '{rounds}', (p -> 'rounds') - 4) || jsonb_build_object('players', jsonb_build_array(%L, %L)) from plan)) $$,
  :'u_host', :'room', :'host', :'sam'), '22023', 'plan_mismatch', 'A plan with the wrong number of rounds is refused');
select public.start_game(:'u_host', :'room', (select p || jsonb_build_object('players', jsonb_build_array(:'host', :'sam')) from plan)) ->> 'gameId' as game \gset
select is((select status from public.rooms where id = :'room'), 'playing', 'A valid plan starts the game');
select is((select array[revealed_at - intro_at, ends_at - revealed_at] from public.rounds where game_id = :'game' and round_no = 1),
  array[interval '3 seconds', interval '20 seconds'], 'Round 1 is timed from the database clock: intro, then the settings'' time limit');
select is((select count(*)::int from public.rounds where game_id = :'game' and status = 'pending'), 4, 'Later rounds wait, unscheduled');
select throws_ok(format($$ select public.start_game(%L, %L, (select p || jsonb_build_object('players', jsonb_build_array(%L, %L)) from plan)) $$,
  :'u_host', :'room', :'host', :'sam'), 'P0001', 'already_running', 'A game can''t start while one is running');
select round1 from (select id as round1 from public.rounds where game_id = :'game' and round_no = 1) r \gset

-- ── Answering ────────────────────────────────────────────────────────────────
select throws_ok(format('select public.submit_answer(%L, %L, 0)', :'u_sam', :'round1'), 'P0001', 'question.tooLate',
  'No answers before the question appears');
reset role;
update public.rounds set intro_at = now() - interval '5 s', revealed_at = now() - interval '2 s', ends_at = now() + interval '18 s'
where id = :'round1';
set local role service_role;
select throws_ok(format('select public.submit_answer(%L, %L, 0)', :'u_other', :'round1'), '42501', 'not_a_member',
  'An outsider cannot answer');
select throws_ok(format('select public.submit_answer(%L, %L, 4)', :'u_sam', :'round1'), '22023', 'invalid_choice',
  'There are only four slots');
select is((public.submit_answer(:'u_sam', :'round1', 2) ->> 'allAnswered')::boolean, false, 'An answer is accepted');
select throws_ok(format('select public.submit_answer(%L, %L, 1)', :'u_sam', :'round1'), 'P0001', 'already_answered',
  'A second answer is refused, not overwritten');
select is((select choice from public.answers where round_id = :'round1'), 2::smallint, 'The first answer stands');
reset role;
select ok((select payload - 'id' = jsonb_build_object('roundId', :'round1'::uuid, 'answered', 1, 'eligible', 2)
           from realtime.messages where topic = 'room:' || :'room' and event = 'round.answered'),
  'The room hears the count, never the choice');

-- ── Closing ──────────────────────────────────────────────────────────────────
create temp table outcome as select jsonb_build_object(
  'results', jsonb_build_array(jsonb_build_object('playerId', :'sam'::uuid, 'outcome', 'correct', 'tMs', 2000,
               'speedPoints', 450, 'streakPoints', 0, 'points', 1450, 'streak', 1)),
  'players', jsonb_build_array(
    jsonb_build_object('playerId', :'sam'::uuid, 'score', 1450, 'streak', 1, 'bestStreak', 1, 'correctCount', 1,
                       'correctTMs', 2000, 'rank', 1, 'prevRank', 1, 'halftimeRank', null),
    jsonb_build_object('playerId', :'host'::uuid, 'score', 0, 'streak', 0, 'bestStreak', 0, 'correctCount', 0,
                       'correctTMs', 0, 'rank', 2, 'prevRank', 1, 'halftimeRank', null)),
  'summary', jsonb_build_object('counts', jsonb_build_array(0, 0, 1, 0), 'gotIt', 1, 'moment', null),
  'next', jsonb_build_object('kind', 'round', 'roundNo', 2),
  'schedule', jsonb_build_object('introDelayMs', 10000, 'introMs', 3000, 'timeLimitMs', 20000)) as o;
grant select on outcome to service_role;
select (select internal.ms(received_at) from public.answers where round_id = :'round1') as latest \gset
set local role service_role;

select is(public.apply_round_result(:'u_sam', :'round1', 1, :'latest', (select o from outcome)) ->> 'status', 'too_early',
  'A round can''t close while a connected player may still answer');
reset role;
update public.rounds set ends_at = now() - interval '600 ms' where id = :'round1';
set local role service_role;
select is((public.load_round_for_close(:'u_sam', :'round1') ->> 'closable')::boolean, true, 'After the grace, it can close');
select is(public.apply_round_result(:'u_sam', :'round1', 0, null, (select o from outcome)) ->> 'status', 'stale',
  'A close scored on a different answer set is refused, to be scored again');
select is(public.apply_round_result(:'u_sam', :'round1', 1, :'latest', (select o from outcome)) ->> 'status', 'applied',
  'The close is applied');
select is((select array[correct_choice, (summary -> 'players' -> 0 ->> 'points')::smallint] from public.rounds where id = :'round1'),
  array[1, 1450]::smallint[], 'The key is stored as a display slot (authored 2 after reversing), with the results');
select is((select array[r2.intro_at - r1.closed_at, r2.revealed_at - r2.intro_at]
           from public.rounds r1 join public.rounds r2 on r2.game_id = r1.game_id and r2.round_no = 2 where r1.id = :'round1'),
  array[interval '10 seconds', interval '3 seconds'], 'Round 2 is scheduled from the close, by the engine''s offsets');
select is(public.apply_round_result(:'u_sam', :'round1', 1, :'latest', (select o from outcome)) ->> 'status', 'closed',
  'A second close of the same round is a no-op');
select is((select count(*)::int from public.game_events where round_id = :'round1' and type = 'round.closed'), 1,
  'and logs nothing more');

-- ── Late join ────────────────────────────────────────────────────────────────
reset role;
select pg_temp.add_player(:'room', :'u_late', 'Lou', 'ember') as late \gset
update public.rounds set intro_at = now() - interval '1 s', revealed_at = now() + interval '2 s', ends_at = now() + interval '22 s'
where game_id = :'game' and round_no = 2;
set local role service_role;
select throws_ok(format('select public.add_late_player(%L, %L, 2, 3)', :'game', :'late'), 'P0001', 'state.late.nextGame',
  'Nobody joins a round whose intro has started');
select lives_ok(format('select public.add_late_player(%L, %L, 3, 3)', :'game', :'late'), 'A late joiner plays from a round still to come');
select throws_ok(format('select public.submit_answer(%L, (select id from public.rounds where game_id = %L and round_no = 2), 0)', :'u_late', :'game'),
  '42501', 'not_a_member', 'A late joiner cannot answer a round before their first');

-- ── The acceptance grace, to the millisecond ─────────────────────────────────
reset role;
update public.rounds set intro_at = now() - interval '25 s', revealed_at = now() - interval '20499 ms', ends_at = now() - interval '499 ms'
where game_id = :'game' and round_no = 2;
set local role service_role;
select lives_ok(format('select public.submit_answer(%L, (select id from public.rounds where game_id = %L and round_no = 2), 0)', :'u_sam', :'game'),
  'An answer 499 ms after the end is accepted');
reset role;
update public.rounds set ends_at = now() - interval '501 ms' where game_id = :'game' and round_no = 2;
set local role service_role;
select throws_ok(format('select public.submit_answer(%L, (select id from public.rounds where game_id = %L and round_no = 2), 0)', :'u_host', :'game'),
  'P0001', 'question.tooLate', 'and 501 ms after, refused');

select * from finish();
rollback;
