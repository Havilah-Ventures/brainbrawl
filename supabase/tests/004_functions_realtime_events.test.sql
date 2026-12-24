-- Grants on functions, Realtime channel policies, and the append-only event log
-- (docs/tech/07#database-tests-pgtap, docs/tech/06#realtime).
begin;
create extension if not exists pgtap with schema extensions;
\ir fixtures/game.psql
select plan(14);

-- ── Function grants ──────────────────────────────────────────────────────────
select is(
  array(select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'execute')
        order by p.proname),
  array['can_watch_room', 'get_room_snapshot', 'get_round_question', 'get_screen_snapshot',
        'heartbeat', 'is_room_member'],
  'Phones and screens can execute exactly the read functions and the channel checks'
);
select is_empty(
  $$ select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute') $$,
  'Signed-out visitors can execute nothing'
);
select ok(
  not has_schema_privilege('authenticated', 'internal', 'usage')
  and not has_schema_privilege('anon', 'internal', 'usage')
  and not has_schema_privilege('service_role', 'internal', 'usage'),
  'Nobody may use the internal helpers directly'
);
select is_empty(
  $$ select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'internal') and p.prosecdef
       and not exists (select 1 from unnest(p.proconfig) c where c = 'search_path=""') $$,
  'Every security-definer function sets an empty search_path'
);

-- ── Realtime ─────────────────────────────────────────────────────────────────
select pg_temp.new_user() as member_user \gset
select pg_temp.new_user() as outsider \gset
select pg_temp.new_room('ABCDEF', :'member_user') as room \gset
select 'room:' || :'room' as topic \gset
insert into realtime.messages (topic, extension, event, payload, private)
values (:'topic', 'broadcast', 'room.changed', '{"stateVersion":1}', true);

select pg_temp.act_as(:'member_user');
select set_config('realtime.topic', :'topic', true);
select is((select count(*)::int from realtime.messages where topic = :'topic'), 1, 'A member receives the room''s broadcasts');
select lives_ok(format($$ insert into realtime.messages (topic, extension, event, payload, private)
  values (%L, 'presence', 'presence', '{}', true) $$, :'topic'), 'A member may track presence');
select throws_ok(format($$ insert into realtime.messages (topic, extension, event, payload, private)
  values (%L, 'broadcast', 'room.changed', '{}', true) $$, :'topic'), '42501', null,
  'A member may not send broadcasts: only the database does');
reset role;

select pg_temp.act_as(:'outsider');
select set_config('realtime.topic', :'topic', true);
select is((select count(*)::int from realtime.messages where topic = :'topic'), 0, 'An outsider receives nothing');
select throws_ok(format($$ insert into realtime.messages (topic, extension, event, payload, private)
  values (%L, 'presence', 'presence', '{}', true) $$, :'topic'), '42501', null, 'An outsider may not join presence');
select set_config('realtime.topic', 'lobby:' || :'room', true);
select is((select count(*)::int from realtime.messages), 0, 'A topic that is not room:{id} matches no policy');
reset role;

-- ── Event log ────────────────────────────────────────────────────────────────
set local role service_role;
select lives_ok(format($$ insert into public.game_events (room_id, type, state_version) values (%L, 'room.created', 1) $$, :'room'),
  'The server can append an event');
select throws_ok($$ update public.game_events set payload = '{"edited":true}' $$, '42501', null, 'Nobody can edit an event, not even the server');
select throws_ok($$ delete from public.game_events $$, '42501', null, 'Nobody can delete an event, not even the server');
reset role;

delete from public.rooms where id = :'room';
select is((select count(*)::int from public.game_events where room_id = :'room'), 0,
  'Deleting a room (retention) removes its events by cascade');

select * from finish();
rollback;
