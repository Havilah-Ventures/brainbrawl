-- Team play (ADR-0037, PR B2): a room with Teams on keeps the names the server drew and each
-- player's pick; a game stores its teams, checked against the room; a round closes with the
-- teams' totals; late joiners join a team; snapshots carry teams only when they are on. The
-- engine's team rules are in packages/game-engine.
begin;
create extension if not exists pgtap with schema extensions;
\ir fixtures/game.psql
select plan(37);

select pg_temp.new_user() as u_host \gset
select pg_temp.new_user() as u_sam \gset
select pg_temp.new_user() as u_ada \gset
select pg_temp.new_user() as u_bo \gset
select pg_temp.new_user() as u_cy \gset
select pg_temp.new_room('TEAM27', :'u_host') as room \gset
select host_player_id as host from public.rooms where id = :'room' \gset
select pg_temp.add_player(:'room', :'u_sam', 'Sam', 'hoot') as sam \gset
select pg_temp.add_player(:'room', :'u_ada', 'Ada', 'gem') as ada \gset
select pg_temp.add_player(:'room', :'u_bo', 'Bo', 'leaf') as bo \gset

create function pg_temp.snap(p_user uuid) returns jsonb language sql as $$
  select internal.room_snapshot(r, rp) from public.rooms r
  join public.room_players rp on rp.room_id = r.id and rp.user_id = p_user
  where r.code = 'TEAM27'
$$;
create function pg_temp.settings(p_teams jsonb) returns jsonb language sql as $$
  select (settings - 'teams') || case when p_teams is null then '{}'::jsonb else jsonb_build_object('teams', p_teams) end
  from public.rooms where code = 'TEAM27'
$$;
grant execute on function pg_temp.settings(jsonb) to service_role;

-- ── Without teams nothing changes ────────────────────────────────────────────
select ok(not (pg_temp.snap(:'u_sam') -> 'room' ? 'teams'), 'A room without teams has no teams key');
select ok(not (pg_temp.snap(:'u_sam') -> 'players' -> 0 ? 'team'), 'and its players no team');

-- ── Turning Teams on ─────────────────────────────────────────────────────────
set local role service_role;
select throws_ok(format('select public.update_settings(%L, %L, %L)', :'u_host', :'room',
    pg_temp.settings('{"count": 2, "mode": "pick"}')),
  '22023', 'invalid_teams', 'Teams need the names the server drew');
select throws_ok(format('select public.update_settings(%L, %L, %L, %L)', :'u_host', :'room',
    pg_temp.settings('{"count": 2, "mode": "pick"}'), '{owls,owls,foxes}'),
  '22023', 'invalid_teams', 'and two teams never share a name');
select throws_ok(format('select public.update_settings(%L, %L, %L, %L)', :'u_host', :'room',
    pg_temp.settings('{"count": 2, "mode": "pick"}'), '{owls,dragons}'),
  '23514', null, 'and only names from our own list');
select lives_ok(format('select public.update_settings(%L, %L, %L, %L)', :'u_host', :'room',
    pg_temp.settings('{"count": 2, "mode": "pick"}'), '{owls,foxes,comets,pines}'),
  'The host turns on two teams');
reset role;
select is((select team_names from public.rooms where id = :'room'), '{owls,foxes}',
  'The room keeps the first names, as many as it has teams');
select is(pg_temp.snap(:'u_sam') -> 'room' -> 'teams', '{"names": ["owls", "foxes"], "mode": "pick"}'::jsonb,
  'Phones see the names and how teams are made');
set local role service_role;
select lives_ok(format('select public.update_settings(%L, %L, %L, %L)', :'u_host', :'room',
    pg_temp.settings('{"count": 2, "mode": "pick"}') || '{"difficulty": "hard"}', '{waves,pines}'),
  'Another setting changes');
reset role;
select is((select team_names from public.rooms where id = :'room'), '{owls,foxes}', 'and the names stay');

-- ── Picking ──────────────────────────────────────────────────────────────────
set local role service_role;
select lives_ok(format('select public.pick_team(%L, %L, 1)', :'u_sam', :'room'), 'Sam picks the Foxes');
select throws_ok(format('select public.pick_team(%L, %L, 2)', :'u_ada', :'room'), 'P0001', 'stale',
  'A team the room does not have can''t be picked');
select throws_ok(format('select public.pick_team(%L, %L, 0)', :'u_cy', :'room'), '42501', 'not_a_member',
  'Only a player in the room picks');
reset role;
select is((select p -> 'team' from jsonb_array_elements(pg_temp.snap(:'u_host') -> 'players') p
           where p ->> 'id' = :'sam'), '1'::jsonb, 'Everyone sees Sam''s pick');
select ok(not ((pg_temp.snap(:'u_host') -> 'players' -> 0) ? 'team'), 'and a player who hasn''t picked has no team');

-- New names keep every pick.
set local role service_role;
select throws_ok(format('select public.set_team_names(%L, %L, %L, true)', :'u_sam', :'room', '{rockets,waves,owls,pines}'),
  '42501', 'not_host', 'Only the host draws new names');
select lives_ok(format('select public.set_team_names(%L, %L, %L, true)', :'u_host', :'room', '{rockets,waves,owls,pines}'),
  'The host taps New names');
reset role;
select is((select team_names from public.rooms where id = :'room'), '{rockets,waves}', 'The names change');
select is((select team_slot from public.room_players where id = :'sam'), 1::smallint, 'and Sam is still on the second team');

-- Balance for me clears the picks; back to picking, they pick again.
set local role service_role;
select public.update_settings(:'u_host', :'room', pg_temp.settings('{"count": 2, "mode": "balance"}')) as _v \gset
reset role;
select is((select count(*) from public.room_players where room_id = :'room' and team_slot is not null), 0::bigint,
  'When the server balances, no one has a pick');
set local role service_role;
select public.update_settings(:'u_host', :'room', pg_temp.settings('{"count": 2, "mode": "pick"}')) as _v \gset
select public.pick_team(:'u_sam', :'room', 1) as _v \gset
select public.pick_team(:'u_bo', :'room', 1) as _v \gset
reset role;

-- ── Starting a team game ─────────────────────────────────────────────────────
create temp table plan as
select jsonb_build_object(
  'rulesetId', 'classic', 'rulesetVersion', 3, 'seed', 42, 'introMs', 3000, 'answerGraceMs', 500,
  'pacing', '{"introMs":3000,"revealMs":5000,"boardMs":5000,"podiumMs":6000,"awardMs":1500,"closeFallbackMs":1500}'::jsonb,
  'players', jsonb_build_array(:'host'::uuid, :'sam'::uuid, :'ada'::uuid, :'bo'::uuid),
  'rounds', (select jsonb_agg(jsonb_build_object('roundNo', n, 'questionId', id, 'optionOrder', '[3,2,1,0]'::jsonb,
                                'type', 'choice', 'multiplier', 1, 'timeLimitMs', 20000))
             from (select id, row_number() over (order by ref) n from public.questions
                   where ref like 'gk-%' and status = 'approved' order by ref limit 5) q),
  'teams', '[{"slot": 0, "name": "rockets"}, {"slot": 1, "name": "waves"}]'::jsonb,
  'teamOf', jsonb_build_object(:'host', 0, :'sam', 1, :'ada', 0, :'bo', 1)
) as p;
grant select on plan to service_role;
create function pg_temp.plan_with(p_change jsonb) returns jsonb language sql as $$
  select p || p_change from plan
$$;
grant execute on function pg_temp.plan_with(jsonb) to service_role;

set local role service_role;
select throws_ok(format('select public.start_game(%L, %L, %L)', :'u_host', :'room',
    pg_temp.plan_with(jsonb_build_object('teamOf', jsonb_build_object(:'host', 0, :'sam', 0, :'ada', 1, :'bo', 1)))),
  '22023', 'plan_mismatch', 'Every pick is kept');
select throws_ok(format('select public.start_game(%L, %L, %L)', :'u_host', :'room',
    pg_temp.plan_with(jsonb_build_object('teamOf', jsonb_build_object(:'host', 1, :'sam', 1, :'ada', 1, :'bo', 1)))),
  '22023', 'plan_mismatch', 'Every team has a player');
select throws_ok(format('select public.start_game(%L, %L, %L)', :'u_host', :'room',
    pg_temp.plan_with(jsonb_build_object('teamOf', jsonb_build_object(:'sam', 1, :'ada', 0, :'bo', 1)))),
  '22023', 'plan_mismatch', 'Every player is on a team');
select throws_ok(format('select public.start_game(%L, %L, %L)', :'u_host', :'room',
    pg_temp.plan_with('{"teams": [{"slot": 0, "name": "waves"}, {"slot": 1, "name": "rockets"}]}')),
  '22023', 'plan_mismatch', 'The teams are the room''s, in its order');
select public.start_game(:'u_host', :'room', (select p from plan)) ->> 'gameId' as game \gset
reset role;
select is((select array_agg(name order by slot) from public.game_teams where game_id = :'game'), '{rockets,waves}',
  'A valid plan stores the teams');
select is((select array_agg(team_slot order by player_id = :'host' desc, player_id = :'sam' desc, player_id = :'ada' desc)
           from public.game_players where game_id = :'game'), '{0,1,0,1}'::smallint[], 'and each player''s team');
select is(pg_temp.snap(:'u_sam') -> 'game' -> 'teams' -> 1,
  jsonb_build_object('slot', 1, 'name', 'waves', 'score', 0, 'rank', 1, 'prevRank', null,
                     'players', jsonb_build_array(:'sam'::uuid, :'bo'::uuid)),
  'Phones see the teams and their players');
set local role service_role;
select throws_ok(format('select public.pick_team(%L, %L, 0)', :'u_sam', :'room'), 'P0001', 'stale',
  'No one switches team during a game');
reset role;

-- ── Closing a round ──────────────────────────────────────────────────────────
select id as round1 from public.rounds where game_id = :'game' and round_no = 1 \gset
update public.rounds set intro_at = now() - interval '24 s', revealed_at = now() - interval '21 s',
  ends_at = now() - interval '600 ms' where id = :'round1';
set local role service_role;
select is((select l -> 'teamOf' ->> :'sam' from public.load_round_for_close(:'u_sam', :'round1') l), '1',
  'The server reads each player''s team');
select is(public.load_round_for_close(:'u_sam', :'round1') -> 'teams',
  '[{"teamId": "0", "score": 0, "rank": 1, "prevRank": null}, {"teamId": "1", "score": 0, "rank": 1, "prevRank": null}]'::jsonb,
  'and the teams so far');
create temp table outcome as select jsonb_build_object(
  'results', '[]'::jsonb, 'players', '[]'::jsonb,
  'summary', '{"counts": [0, 0, 0, 0], "gotIt": 0, "moment": null}'::jsonb,
  'next', '{"kind": "round", "roundNo": 2}'::jsonb,
  'schedule', '{"introDelayMs": 0, "introMs": 3000, "timeLimitMs": 20000}'::jsonb) as o;
reset role;
grant select on outcome to service_role;
set local role service_role;
select throws_ok(format('select public.apply_round_result(%L, %L, 0, null, %L)', :'u_sam', :'round1', (select o from outcome)),
  '22023', 'plan_mismatch', 'A team game''s round closes with its teams');
select is(public.apply_round_result(:'u_sam', :'round1', 0, null, (select o from outcome) || jsonb_build_object('teams',
    '[{"teamId": "0", "score": 700, "rank": 2, "prevRank": 1}, {"teamId": "1", "score": 950, "rank": 1, "prevRank": 1}]'::jsonb))
  ->> 'status', 'applied', 'Round 1 closes with the teams');
reset role;
select is((select array_agg(array[score, rank] order by slot) from public.game_teams where game_id = :'game'),
  '{{700,2},{950,1}}'::int[], 'The teams store the engine''s totals');
select is((select array_agg(p ->> 'name') from jsonb_array_elements(pg_temp.snap(:'u_sam') -> 'game' -> 'teams') p),
  '{waves,rockets}', 'Phones see the teams best first');

-- ── A late joiner ────────────────────────────────────────────────────────────
select pg_temp.add_player(:'room', :'u_cy', 'Cy', 'wave') as cy \gset
set local role service_role;
select throws_ok(format('select public.add_late_player(%L, %L, 3, 5)', :'game', :'cy'),
  '22023', 'plan_mismatch', 'A late joiner to a team game joins a team');
select lives_ok(format('select public.add_late_player(%L, %L, 3, 5, 0)', :'game', :'cy'),
  'Cy joins the team the server chose');
reset role;
select is((select team_slot from public.game_players where game_id = :'game' and player_id = :'cy'), 0::smallint,
  'and plays for the Rockets');

select * from finish();
rollback;
