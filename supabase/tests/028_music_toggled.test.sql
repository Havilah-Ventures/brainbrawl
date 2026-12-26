-- Scenes, PR 3 (ADR-0044): music_toggled records each Music switch with who switched (host, player
-- or big screen) and whether a screen is paired; strangers record nothing; phones call it only
-- through the server.
begin;
create extension if not exists pgtap with schema extensions;
\ir fixtures/game.psql
select plan(10);

select pg_temp.new_user() as u_host \gset
select pg_temp.new_user() as u_sam \gset
select pg_temp.new_user() as u_tv \gset
select pg_temp.new_user() as u_stranger \gset
select pg_temp.new_room('MUSC28', :'u_host') as room \gset
select pg_temp.add_player(:'room', :'u_sam', 'Sam', 'hoot') as sam \gset

create function pg_temp.last_music() returns jsonb language sql as $$
  select payload from public.game_events where type = 'music_toggled' order by id desc limit 1
$$;

select ok(not has_function_privilege('authenticated', 'public.music_toggled(uuid, uuid, boolean)', 'execute')
          and not has_function_privilege('anon', 'public.music_toggled(uuid, uuid, boolean)', 'execute'),
  'Phones record music only through the server');

set local role service_role;
select lives_ok(format('select public.music_toggled(%L, %L, false)', :'u_host', :'room'),
  'The host switches music off');
reset role;
select is(pg_temp.last_music(), '{"on": false, "role": "host", "screen": false}'::jsonb,
  'recorded as the host, with no screen');

set local role service_role;
select lives_ok(format('select public.music_toggled(%L, %L, true)', :'u_sam', :'room'),
  'A player switches music on');
reset role;
select is(pg_temp.last_music(), '{"on": true, "role": "player", "screen": false}'::jsonb,
  'recorded as a player');

set local role service_role;
select throws_ok(format('select public.music_toggled(%L, %L, true)', :'u_stranger', :'room'),
  '42501', 'not_member', 'A stranger records nothing');
reset role;
select is((select count(*)::int from public.game_events where type = 'music_toggled' and room_id = :'room'),
  2, 'only the two switches are recorded');

-- A big screen paired with the room.
set local role service_role;
select public.screen_code(:'u_tv') ->> 'code' as code \gset
select public.screen_pair(:'u_host', :'room', :'code') is not null as paired \gset
select lives_ok(format('select public.music_toggled(%L, %L, true)', :'u_tv', :'room'),
  'The big screen switches music on');
reset role;
select is(pg_temp.last_music(), '{"on": true, "role": "screen", "screen": true}'::jsonb,
  'recorded as the screen, with a screen paired');
select ok((select user_id is not null from public.game_events where type = 'music_toggled' order by id desc limit 1),
  'and tied to the caller, like every room event');

select * from finish();
rollback;
