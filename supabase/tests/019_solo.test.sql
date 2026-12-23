-- Solo play (ADR-0031): a private room of one. Nobody else joins it; it starts with one player;
-- its events are solo_started and solo_finished with mode 'solo'; its first answers count under
-- mode 'solo'; and the room totals leave it out.
begin;
create extension if not exists pgtap with schema extensions;
\ir fixtures/game.psql
select plan(22);

select pg_temp.new_user() as u_me \gset
select pg_temp.new_user() as u_other \gset

create temp table plan as
select jsonb_build_object(
  'rulesetId', 'classic', 'rulesetVersion', 1, 'seed', 7, 'introMs', 3000, 'answerGraceMs', 500,
  'pacing', '{"introMs":3000,"revealMs":5000,"boardMs":5000,"podiumMs":6000,"awardMs":1500,"closeFallbackMs":1500}'::jsonb,
  'rounds', (select jsonb_agg(jsonb_build_object('roundNo', n, 'questionId', id, 'optionOrder', '[0,1,2,3]'::jsonb))
             from (select id, row_number() over (order by ref) n from public.questions
                   where status = 'approved' and ref like 'sc-%' order by ref limit 5) q)
) as p;
grant select on plan to service_role;

set local role service_role;

-- ── Creating ─────────────────────────────────────────────────────────────────
select public.create_room(:'u_me',
  '{"categories":["science"],"difficulty":"mixed","questionCount":5,"timeLimitMs":20000,"familyFriendly":true}',
  'You', 'you', '{"kind":"preset","presetId":"bolt"}', p_solo => true) as made \gset
select (:'made'::jsonb ->> 'roomId') as room, (:'made'::jsonb ->> 'code') as code,
       (:'made'::jsonb ->> 'playerId') as me \gset
select public.create_room(:'u_other',
  '{"categories":["science"],"difficulty":"mixed","questionCount":5,"timeLimitMs":20000,"familyFriendly":true}',
  'Other', 'other', '{"kind":"preset","presetId":"bolt"}') ->> 'roomId' as plain_room \gset
reset role;
select ok((select solo from public.rooms where id = :'room'), 'A solo room is marked solo');
select ok(not (select solo from public.rooms where id = :'plain_room'), 'Rooms are not solo unless asked');
select is((select count(*)::int from public.game_events where room_id = :'room' and type = 'room_created'), 0,
  'A solo room records no room_created');
select is((select room_id::text from public.player_firsts where user_id = :'u_me'), :'room',
  'but it is the player''s first game, for return rates');
set local role service_role;

-- ── Joining ──────────────────────────────────────────────────────────────────
select throws_ok(format($$ select public.join_room(%L, %L, 'Sam', 'sam', '{"kind":"preset","presetId":"comet"}') $$,
  :'u_other', :'code'), 'P0001', 'join.error.notFound', 'Nobody else can join a solo room: it looks like no room');
select lives_ok(format($$ select public.join_room(%L, %L, 'You', 'you', '{"kind":"preset","presetId":"bolt"}') $$,
  :'u_me', :'code'), 'Its own player can come back to it');

-- ── Starting ─────────────────────────────────────────────────────────────────
reset role;
select pg_temp.new_room('SKRM23', :'u_other') as group_room \gset
select host_player_id as group_host from public.rooms where id = :'group_room' \gset
set local role service_role;
select throws_ok(format($$ select public.start_game(%L, %L, (select p || jsonb_build_object('players', jsonb_build_array(%L)) from plan)) $$,
  :'u_other', :'group_room', :'group_host'), 'P0001', 'lobby.needPlayers', 'A room that is not solo still needs two players');
select public.start_game(:'u_me', :'room', (select p || jsonb_build_object('players', jsonb_build_array(:'me')) from plan)) ->> 'gameId' as game \gset
select is((select status from public.rooms where id = :'room'), 'playing', 'A solo game starts with its one player');

-- game_started and solo_started wait for the end of the transaction; bring them forward.
set constraints all immediate;
reset role;
select is((select count(*)::int from public.game_events where room_id = :'room' and type = 'game_started'), 0,
  'It records no game_started');
select is((select mode from public.game_events where room_id = :'room' and type = 'solo_started'), 'solo',
  'but solo_started, with mode solo');

-- ── World stats and finishing ────────────────────────────────────────────────
select pg_temp.schedule(:'game', 1, interval '-25 seconds') as r1 \gset
-- Shown in another order than written, so the world's split must follow the screen.
update public.rounds set option_order = '{2,0,1,3}' where id = :'r1';
update public.rounds set status = 'closed', closed_at = now(), correct_choice = 0,
  summary = jsonb_build_object('counts', '[1,0,0,0]'::jsonb, 'gotIt', 1, 'moment', null,
    'players', jsonb_build_array(jsonb_build_object('playerId', :'me', 'correct', false)))
where id = :'r1';
select is((select shown from public.question_stats s join public.rounds r on r.question_id = s.question_id
           where r.id = :'r1' and s.mode = 'solo'), 1, 'A solo first answer counts under mode solo');
select is((select count(*)::int from public.question_stats s join public.rounds r on r.question_id = s.question_id
           where r.id = :'r1' and s.mode = 'room'), 0, 'not under room');

-- ── The snapshot, as the player sees it ─────────────────────────────────────
select pg_temp.act_as(:'u_me');
select ok((public.get_room_snapshot(:'code') -> 'room' ->> 'solo')::boolean, 'The snapshot says the room is solo');
select is(public.get_room_snapshot(:'code') -> 'game' -> 'result' -> 'world', 'null'::jsonb,
  'Under 50 answers the reveal has no world split');
reset role;
insert into public.question_stats (question_id, mode, shown, answered, correct, picks)
select question_id, 'room', 60, 58, 30, '{30,20,5,3}' from public.rounds where id = :'r1';
-- Room 30,20,5,3 plus solo's one missed answer; shown as written options 2, 0, 1, 3.
select array_position('{2,0,1,3}'::smallint[], q.correct_index::smallint) - 1 as shown_correct,
       q.options[q.correct_index + 1] as right_answer
from public.rounds r join public.questions q on q.id = r.question_id where r.id = :'r1' \gset
select pg_temp.act_as(:'u_me');
select is(public.get_room_snapshot(:'code') -> 'game' -> 'result' -> 'world' -> 'picks', '[5,30,20,3]'::jsonb,
  'From 50 answers, the world adds every mode, in the order the options were shown');
select is((public.get_room_snapshot(:'code') -> 'game' -> 'result' -> 'world' ->> 'correct')::int, :shown_correct,
  'and marks the right answer where it was shown');
reset role;

update public.game_players set score = 4200, correct_count = 3, best_streak = 2 where game_id = :'game';
update public.games set status = 'finished', finished_at = now(), awards = '[]' where id = :'game';
select is((select payload ->> 'score' from public.game_events where room_id = :'room' and type = 'solo_finished'), '4200',
  'Finishing records solo_finished with the score');
select is((select count(*)::int from public.game_events where room_id = :'room' and type = 'game_finished'), 0,
  'and no game_finished');

select pg_temp.act_as(:'u_me');
select is(public.get_room_snapshot(:'code') -> 'game' -> 'final' -> 'questions' -> 0 ->> 'answer', :'right_answer',
  'The results list each question with its right answer');
select is((public.get_room_snapshot(:'code') -> 'game' -> 'final' -> 'questions' -> 0 ->> 'correct')::boolean, false,
  'and whether the player got it: no answer is not right');
reset role;

-- ── Daily totals ─────────────────────────────────────────────────────────────
select internal.roll_up_metrics(current_date);
select is((select solo_games_started from public.metrics_daily where day = current_date),
  (select count(*)::int from public.games g join public.rooms r on r.id = g.room_id
   where r.solo and g.started_at >= current_date::timestamptz and g.started_at < (current_date + 1)::timestamptz),
  'Solo games are counted on their own');
select is((select games_started from public.metrics_daily where day = current_date),
  (select count(*)::int from public.games g join public.rooms r on r.id = g.room_id
   where not r.solo and g.started_at >= current_date::timestamptz and g.started_at < (current_date + 1)::timestamptz),
  'and left out of the room totals');

select * from finish();
rollback;
