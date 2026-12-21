-- Room write functions (docs/tech/06#functions): who may do what, the 12-player limit, names and
-- Avatars unique per room, host hand-over, events and broadcasts.
begin;
create extension if not exists pgtap with schema extensions;
\ir fixtures/game.psql
select plan(36);

select pg_temp.new_user() as u_host \gset
select pg_temp.new_user() as u_sam \gset
select pg_temp.new_user() as u_kim \gset
select pg_temp.new_user() as u_other \gset
set local role service_role;

-- ── Create ───────────────────────────────────────────────────────────────────
select public.create_room(:'u_host',
  '{"categories":["general"],"difficulty":"mixed","questionCount":5,"timeLimitMs":20000,"familyFriendly":true}',
  'Ada', 'ada', '{"kind":"preset","presetId":"bolt"}') as created \gset
select (:'created'::jsonb ->> 'roomId') as room, (:'created'::jsonb ->> 'code') as code,
       (:'created'::jsonb ->> 'playerId') as host \gset
select matches(:'code'::text, '^[2-9A-HJKMNPR-Z]{6}$', 'A new room gets a 6-symbol code from the unambiguous alphabet');
select is((select host_player_id::text from public.rooms where id = :'room'), :'host', 'Its creator is the host');
select is((select count(*)::int from public.game_events where room_id = :'room' and type = 'room.created'), 1,
  'and the creation is logged');

-- ── Join ─────────────────────────────────────────────────────────────────────
select public.join_room(:'u_sam', lower(:'code'), 'Sam', 'sam', '{"kind":"preset","presetId":"hoot"}') as joined \gset
select (:'joined'::jsonb ->> 'playerId') as sam \gset
select is((:'joined'::jsonb ->> 'rejoined')::boolean, false, 'A new player joins (code case ignored)');
select is((select count(*)::int from realtime.messages where topic = 'room:' || :'room' and event = 'room.changed'), 1,
  'and the room hears about it');
select is((public.join_room(:'u_sam', :'code', 'Sam', 'sam', '{"kind":"preset","presetId":"hoot"}') ->> 'playerId'), :'sam',
  'Joining again returns the same player');
select is((select count(*)::int from public.room_players where room_id = :'room'), 2, 'without a second row');
select throws_ok(format($$ select public.join_room(%L, %L, 'SAM', 'sam', '{"kind":"preset","presetId":"pip"}') $$, :'u_kim', :'code'),
  'P0001', 'setup.player.nameTaken', 'A name already in the room is refused, whatever its case');
select throws_ok(format($$ select public.join_room(%L, %L, 'Kim', 'kim', '{"kind":"preset","presetId":"hoot"}') $$, :'u_kim', :'code'),
  'P0001', 'setup.player.taken', 'An avatar already in the room is refused');
select throws_ok(format($$ select public.join_room(%L, 'ZZZZZZ', 'Kim', 'kim', '{"kind":"preset","presetId":"pip"}') $$, :'u_kim'),
  'P0001', 'join.error.notFound', 'A code with no room');
select public.join_room(:'u_kim', :'code', 'Kim', 'kim', '{"kind":"preset","presetId":"pip"}') ->> 'playerId' as kim \gset

-- ── Settings ─────────────────────────────────────────────────────────────────
select throws_ok(format($$ select public.update_settings(%L, %L, '{"categories":["science"],"difficulty":"hard","questionCount":10,"timeLimitMs":15000,"familyFriendly":true}') $$,
  :'u_sam', :'room'), '42501', 'not_host', 'Only the host changes settings');
select ok(public.update_settings(:'u_host', :'room',
  '{"categories":["science"],"difficulty":"hard","questionCount":10,"timeLimitMs":15000,"familyFriendly":true}') > 0,
  'The host changes settings');
select is((select settings ->> 'difficulty' from public.rooms where id = :'room'), 'hard', 'and they are stored');
select throws_ok(format($$ select public.update_settings(%L, %L, '{"categories":["science"]}') $$, :'u_host', :'room'),
  '23514', null, 'Settings missing a key are refused by the table check');

-- ── Remove ───────────────────────────────────────────────────────────────────
select throws_ok(format('select public.remove_player(%L, %L, %L)', :'u_sam', :'room', :'kim'), '42501', 'not_host',
  'Only the host removes players');
select throws_ok(format('select public.remove_player(%L, %L, %L)', :'u_host', :'room', :'host'), 'P0001', 'cannot_remove_self',
  'The host cannot remove themselves');
select lives_ok(format('select public.remove_player(%L, %L, %L)', :'u_host', :'room', :'kim'), 'The host removes a player');
select is((select count(*)::int from realtime.messages where topic = 'room:' || :'room' and event = 'player.removed'), 1,
  'whose phone is told');
select throws_ok(format($$ select public.join_room(%L, %L, 'Kim', 'kim', '{"kind":"preset","presetId":"pip"}') $$, :'u_kim', :'code'),
  'P0001', 'state.removed.title', 'A removed player cannot come back to the same game');

-- ── The 30-player limit ──────────────────────────────────────────────────────
reset role;
select pg_temp.add_player(:'room'::uuid, pg_temp.new_user(), 'Filler ' || n, 'p' || n)
from generate_series(1, 28) n;
set local role service_role;
select throws_ok(format($$ select public.join_room(%L, %L, 'Late', 'late', '{"kind":"preset","presetId":"ember"}') $$, :'u_other', :'code'),
  'P0001', 'join.error.full', 'A 31st player is refused');
reset role;
delete from public.room_players where room_id = :'room' and nickname like 'Filler%';
set local role service_role;

-- ── Leaving and the host ─────────────────────────────────────────────────────
select is(public.transfer_host_if_absent(:'u_sam', :'room'), false, 'The host stays while their phone is connected');
reset role;
update public.room_players set last_seen_at = now() - interval '1 minute' where id = :'host';
set local role service_role;
select is(public.transfer_host_if_absent(:'u_sam', :'room'), true, 'An absent host passes the room on');
select is((select host_player_id::text from public.rooms where id = :'room'), :'sam',
  'to the earliest connected player');
select is((select payload ->> 'reason' from public.game_events where room_id = :'room' and type = 'host.changed'), 'absent',
  'and the change is logged with its reason');
select throws_ok(format('select public.transfer_host_if_absent(%L, %L)', :'u_other', :'room'), '42501', 'not_a_member',
  'An outsider cannot trigger a transfer');

select public.join_room(:'u_other', :'code', 'Lou', 'lou', '{"kind":"preset","presetId":"ember"}') ->> 'playerId' as lou \gset
select lives_ok(format('select public.leave_room(%L, %L)', :'u_sam', :'room'), 'The host leaves');
select is((select host_player_id::text from public.rooms where id = :'room'), :'lou', 'and the host passes on');
select is((select status from public.room_players where id = :'sam'), 'left', 'The leaver keeps their row, marked left');
select throws_ok(format('select public.leave_room(%L, %L)', :'u_sam', :'room'), '42501', 'not_a_member', 'Leaving twice is refused');
select is((public.join_room(:'u_sam', :'code', 'Sam', 'sam', '{"kind":"preset","presetId":"hoot"}') ->> 'rejoined')::boolean, true,
  'A player who left comes back as themselves');

-- ── Rematch votes and rate limits ────────────────────────────────────────────
select throws_ok(format('select public.vote_rematch(%L, %L)', :'u_sam', :'room'), 'P0001', 'not_in_results',
  'No rematch votes outside the results screen');
select is(array[public.hit_rate_limit('test:' || :'u_sam', 2, 60), public.hit_rate_limit('test:' || :'u_sam', 2, 60),
                public.hit_rate_limit('test:' || :'u_sam', 2, 60)],
  array[false, false, true], 'The rate limiter allows the limit, then refuses');

-- ── Events and versions ──────────────────────────────────────────────────────
select is((select array_agg(type order by id) from public.game_events where room_id = :'room' and type like '%.%'),
  array['room.created', 'player.joined', 'player.joined', 'settings.changed', 'player.removed', 'host.changed',
        'player.joined', 'player.left', 'host.changed', 'player.rejoined'],
  'Every change is logged in order');
select is((select array_agg(state_version order by id) from public.game_events where room_id = :'room' and type like '%.%'),
  array[1, 2, 3, 4, 5, 6, 7, 8, 8, 9]::bigint[],
  'each with the state version of its change (leaving and the host hand-over are one change)');
select is((select state_version from public.rooms where id = :'room'), 9::bigint, 'and the room''s version counts the changes');

-- A room closed by the idle job can't be joined.
reset role;
update public.rooms set status = 'closed', closed_at = now() where id = :'room';
select pg_temp.new_user() as u_new \gset
set local role service_role;
select throws_ok(format($$ select public.join_room(%L, %L, 'New', 'new', '{"kind":"preset","presetId":"zap"}') $$,
  :'u_new', :'code'), 'P0001', 'join.error.ended', 'A closed room says the game has ended');

select * from finish();
rollback;
