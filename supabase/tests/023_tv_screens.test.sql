-- TV and big screen (ADR-0035): only the host pairs a screen, by its 4-digit code or a one-time
-- link; a room has at most 2; a screen is a viewer that reads the room's snapshot with no seat, so
-- it can't answer and never sees a key before the round closes; it ends with the room.
begin;
create extension if not exists pgtap with schema extensions;
\ir fixtures/game.psql
select plan(44);

select pg_temp.new_user() as host \gset
select pg_temp.new_user() as maya \gset
select pg_temp.new_user() as tv \gset
select pg_temp.new_user() as tv2 \gset
select pg_temp.new_user() as tv3 \gset
select pg_temp.new_user() as stranger \gset
select pg_temp.new_room('TVR2MN', :'host') as room \gset
select pg_temp.add_player(:'room', :'maya', 'Maya', 'fizz') as maya_player \gset

-- ── Who can reach what ───────────────────────────────────────────────────────
select ok((select bool_and(relrowsecurity) from pg_class
           where oid in ('public.screen_codes'::regclass, 'public.screen_links'::regclass,
                         'public.room_screens'::regclass)), 'Every screen table has RLS');
select ok(not has_table_privilege('authenticated', 'public.room_screens', 'select')
          and not has_table_privilege('anon', 'public.screen_codes', 'select'), 'Phones read no screen table directly');
select ok(not has_function_privilege('authenticated', 'public.screen_pair(uuid, uuid, text)', 'execute'),
  'A phone cannot pair a screen but through the server');
select ok(has_function_privilege('authenticated', 'public.get_screen_snapshot(text)', 'execute')
          and not has_function_privilege('anon', 'public.get_screen_snapshot(text)', 'execute'),
  'A signed-in screen reads its snapshot itself');

-- ── The screen's code ────────────────────────────────────────────────────────
set local role service_role;
select public.screen_code(:'tv') ->> 'code' as code \gset
select matches(:'code'::text, '^[0-9]{4}$', 'A screen shows 4 digits');
select is(public.screen_code(:'tv') ->> 'code', :'code', 'and keeps them while they are fresh');
select lpad(((:'code'::int + 1) % 10000)::text, 4, '0') as wrong \gset

-- ── Pairing by code ──────────────────────────────────────────────────────────
select throws_ok(format($$ select public.screen_pair(%L, %L, %L) $$, :'maya', :'room', :'code'),
  '42501', 'not_host', 'Only the host pairs a screen');
select throws_ok(format($$ select public.screen_pair(%L, %L, %L) $$, :'host', :'room', :'wrong'),
  'P0001', 'screen.error.wrong', 'A wrong code pairs nothing');
select public.screen_pair(:'host', :'room', :'code') ->> 'screenId' as screen \gset
select ok(:'screen' is not null, 'The host pairs the screen');
select is(public.screen_code(:'tv2') ->> 'code' <> :'code', true, 'A used code is gone');
select is(public.screen_status(:'tv') ->> 'code', 'TVR2MN', 'The screen learns its room');
select is(public.screen_status(:'stranger'), null, 'An unpaired browser watches nothing');
reset role;
select is((select count(*)::int from public.screen_codes where user_id = :'tv'), 0, 'The code was used once');
select is((select count(*)::int from public.game_events where type = 'screen_paired' and room_id = :'room'),
  1, 'screen_paired is recorded');

-- ── What the screen sees ─────────────────────────────────────────────────────
select pg_temp.act_as(:'host');
select is(jsonb_array_length(public.get_room_snapshot('TVR2MN') -> 'room' -> 'screen' -> 'ids'), 1,
  'Phones see that a screen is paired');
select is((public.get_room_snapshot('TVR2MN') -> 'room' -> 'screen' ->> 'buttonsOnly')::boolean, false,
  'and the question stays on the phones by default');
reset role;
select pg_temp.act_as(:'tv');
select is(public.get_screen_snapshot('tvr2mn') -> 'me', 'null'::jsonb, 'The screen holds no seat');
select is(jsonb_array_length(public.get_screen_snapshot('TVR2MN') -> 'players'), 2,
  'and is never counted as a player');
select throws_ok($$ select public.get_room_snapshot('TVR2MN') $$, '42501', 'not_a_member',
  'A screen is not a member');
select ok(public.can_watch_room(:'room') and not public.is_room_member(:'room'),
  'It reads the room''s channel, as a viewer');
reset role;
select pg_temp.act_as(:'stranger');
select throws_ok($$ select public.get_screen_snapshot('TVR2MN') $$, '42501', 'not_a_viewer',
  'An unpaired browser sees nothing');
select ok(not public.can_watch_room(:'room'), 'nor reads the channel');
reset role;

-- A round under way: the screen sees the question, never the key.
select pg_temp.start_game(:'room') as game \gset
select pg_temp.schedule(:'game', 1, interval '-1 second') as round1 \gset
select pg_temp.act_as(:'tv');
select ok(public.get_screen_snapshot('TVR2MN') -> 'game' -> 'round' -> 'question' ->> 'text' is not null,
  'The screen shows the open question');
select is(public.get_screen_snapshot('TVR2MN') -> 'game' -> 'result', 'null'::jsonb,
  'but no result while it is open');
select ok(public.get_screen_snapshot('TVR2MN')::text !~ 'correct', 'and no answer key anywhere');
reset role;
set local role service_role;
select throws_ok(format($$ select public.submit_answer(%L, %L, 0) $$, :'tv', :'round1'),
  '42501', 'not_a_member', 'A screen cannot answer');
reset role;
select pg_temp.close(:'round1', 1);
select pg_temp.act_as(:'tv');
select is((public.get_screen_snapshot('TVR2MN') -> 'game' -> 'result' ->> 'correctChoice')::int, 1,
  'Once closed, the screen shows the right answer');
reset role;

-- ── A player is never the screen; at most 2 screens ──────────────────────────
set local role service_role;
select public.screen_code(:'maya') ->> 'code' as maya_code \gset
select throws_ok(format($$ select public.screen_pair(%L, %L, %L) $$, :'host', :'room', :'maya_code'),
  'P0001', 'screen.error.wrong', 'A phone that plays in the room can''t be its screen');

-- A one-time link, made by the host's phone.
select throws_ok(format($$ select public.screen_link_create(%L, %L, %L::bytea) $$,
  :'maya', :'room', '\x' || repeat('ab', 32)), '42501', 'not_host', 'Only the host makes a pairing link');
select lives_ok(format($$ select public.screen_link_create(%L, %L, %L::bytea) $$,
  :'host', :'room', '\x' || repeat('ab', 32)), 'The host makes a pairing link');
select is(public.screen_link_redeem(:'tv2', ('\x' || repeat('ab', 32))::bytea) ->> 'code', 'TVR2MN',
  'A laptop opens it and watches the room');
select throws_ok(format($$ select public.screen_link_redeem(%L, %L::bytea) $$, :'tv3', '\x' || repeat('ab', 32)),
  'P0001', 'screen.error.gone', 'The link works once');

select public.screen_code(:'tv3') ->> 'code' as code3 \gset
select throws_ok(format($$ select public.screen_pair(%L, %L, %L) $$, :'host', :'room', :'code3'),
  'P0001', 'screen.error.full', 'A room has at most 2 screens');

-- ── Buttons only ─────────────────────────────────────────────────────────────
select throws_ok(format($$ select public.screen_buttons_only(%L, %L, true) $$, :'maya', :'room'),
  '42501', 'not_host', 'Only the host chooses Buttons only');
select lives_ok(format($$ select public.screen_buttons_only(%L, %L, true) $$, :'host', :'room'),
  'The host turns on Buttons only');
reset role;
select pg_temp.act_as(:'maya');
select is((public.get_room_snapshot('TVR2MN') -> 'room' -> 'screen' ->> 'buttonsOnly')::boolean, true,
  'and every phone knows');
reset role;
select is((select count(*)::int from public.game_events where type = 'buttons_only_set' and room_id = :'room'),
  1, 'buttons_only_set is recorded');

-- ── Unpairing, and the room's end ────────────────────────────────────────────
set local role service_role;
select lives_ok(format($$ select public.screen_unpair(%L, %L, %L) $$, :'host', :'room', :'screen'),
  'The host disconnects a screen');
select lives_ok(format($$ select public.screen_leave(%L) $$, :'tv2'), 'A screen leaves by itself');
reset role;
select pg_temp.act_as(:'tv');
select throws_ok($$ select public.get_screen_snapshot('TVR2MN') $$, '42501', 'not_a_viewer',
  'A disconnected screen sees nothing more');
reset role;
select pg_temp.act_as(:'maya');
select ok(not (public.get_room_snapshot('TVR2MN') -> 'room' ? 'screen'), 'With no screen, the key is gone');
reset role;
select is((select count(*)::int from public.game_events where type = 'screen_unpaired' and room_id = :'room'),
  2, 'screen_unpaired is recorded');

set local role service_role;
select public.screen_pair(:'host', :'room', :'code3') ->> 'screenId' as screen3 \gset
reset role;
update public.rooms set status = 'closed', closed_at = now() where id = :'room';
select pg_temp.act_as(:'tv3');
select ok(not public.can_watch_room(:'room'), 'A screen''s view ends with the room');
reset role;
set local role service_role;
select is(public.screen_status(:'tv3'), null, 'and the screen goes back to pairing');
reset role;

select * from finish();
rollback;
