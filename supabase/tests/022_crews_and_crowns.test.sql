-- Crews and the traveling crown (ADR-0033): owners have accounts, members are guests and only
-- members read a crew; crown rooms need the crown switch (on by default, ADR-0042), one live at a time; a crown match settles
-- once, under its crown's version, only to an eligible member; history survives the rooms'
-- clean-up; a shared steal shows no names unless allowed; members of a crew in use are kept.
begin;
create extension if not exists pgtap with schema extensions;
\ir fixtures/game.psql
select plan(82);

select pg_temp.new_user() as dad \gset
select pg_temp.new_user() as maya \gset
select pg_temp.new_user() as kenji \gset
select pg_temp.new_user() as ana \gset
select pg_temp.new_user() as stranger \gset
update auth.users set is_anonymous = false where id = :'dad';
insert into public.accounts (user_id, display_name, country, birth_year) values (:'dad', 'Dad', 'GB', 1975);

create temp table plan as
select jsonb_build_object(
  'rulesetId', 'classic', 'rulesetVersion', 2, 'seed', 7, 'introMs', 3000, 'answerGraceMs', 500,
  'pacing', '{"introMs":3000,"revealMs":5000,"boardMs":5000,"podiumMs":6000,"awardMs":1500,"closeFallbackMs":1500}'::jsonb,
  'rounds', (select jsonb_agg(jsonb_build_object('roundNo', n, 'questionId', id, 'optionOrder', '[0,1,2,3]'::jsonb))
             from (select id, row_number() over (order by ref) n from public.questions
                   where status = 'approved' and ref like 'sc-%' order by ref limit 5) q)
) as p;
grant select on plan to service_role;

-- ── Who can reach what ───────────────────────────────────────────────────────
select ok((select bool_and(relrowsecurity) from pg_class
           where oid in ('public.crews'::regclass, 'public.crew_members'::regclass, 'public.crowns'::regclass,
                         'public.crown_history'::regclass, 'public.crown_shares'::regclass,
                         'public.crew_rejoins'::regclass)), 'Every crew table has RLS');
select ok(not has_table_privilege('authenticated', 'public.crew_members', 'select')
          and not has_table_privilege('anon', 'public.crown_shares', 'select'), 'Phones read no crew table directly');
select ok(not has_function_privilege('authenticated', 'public.crown_settle(uuid, integer, smallint, jsonb)', 'execute'),
  'A phone cannot settle a crown');
select ok(not has_function_privilege('anon', 'public.crown_share_load(bytea)', 'execute'),
  'nor read a shared steal but through the server');
select ok(has_function_privilege('service_role', 'public.crew_create(uuid, text, smallint, text, text, jsonb, uuid)', 'execute'),
  'The server can start a crew');

set local role service_role;

-- ── Starting and joining ─────────────────────────────────────────────────────
select throws_ok(format($$ select public.crew_create(%L, 'Okafors', 7::smallint, 'Maya', 'maya', '{"kind":"preset","presetId":"fizz"}') $$, :'maya'),
  'P0001', 'crew.error.account', 'A guest cannot own a crew');
select throws_ok(format($$ select public.crew_create(%L, 'Okafors', 10::smallint, 'Dad', 'dad', '{"kind":"preset","presetId":"brick"}') $$, :'dad'),
  '22023', 'crew.error.invalid', 'The deadline is 7 or 14 days');
select public.crew_create(:'dad', 'Sunday Quiz Club', 7::smallint, 'Dad', 'dad', '{"kind":"preset","presetId":"brick"}') as made \gset
select (:'made'::jsonb ->> 'crewId') as crew, (:'made'::jsonb ->> 'inviteCode') as invite \gset
select matches(:'invite'::text, '^[2-9A-HJKMNPR-Z]{8}$', 'An invite code has 8 symbols, no look-alikes');
reset role;
select is((select count(*)::int from public.crew_members where crew_id = :'crew' and user_id = :'dad'), 1, 'The owner has a seat');
select is((select holder_id from public.crowns where crew_id = :'crew'), null, 'A new crew has no crown yet');
select is((select count(*)::int from public.game_events where type = 'crew_created' and mode = 'crew' and user_id = :'dad'),
  1, 'crew_created is recorded');
set local role service_role;

select is(public.crew_preview(:'maya', 'ZZZZZZZZ'), null, 'A wrong code shows nothing');
select is(public.crew_preview(:'maya', lower(:'invite')) ->> 'name', 'Sunday Quiz Club', 'The right code shows the crew, in any case');
select is((public.crew_preview(:'maya', :'invite') ->> 'members')::int, 1, 'with its member count');
select throws_ok(format($$ select public.crew_join(%L, 'ZZZZZZZZ', null, 'Maya', 'maya', '{"kind":"preset","presetId":"fizz"}') $$, :'maya'),
  'P0001', 'crew.join.wrong', 'A wrong code joins nothing');
select lives_ok(format($$ select public.crew_join(%L, %L, null, 'Maya', 'maya', '{"kind":"preset","presetId":"fizz"}') $$, :'maya', :'invite'),
  'A guest joins with the code');
select lives_ok(format($$ select public.crew_join(%L, %L, null, 'Maya', 'maya', '{"kind":"preset","presetId":"fizz"}') $$, :'maya', :'invite'),
  'Joining again changes nothing');
select throws_ok(format($$ select public.crew_join(%L, %L, null, 'MAYA', 'maya', '{"kind":"preset","presetId":"fizz"}') $$, :'kenji', :'invite'),
  'P0001', 'crew.join.nameTaken', 'Nicknames are unique in a crew');
select lives_ok(format($$ select public.crew_join(%L, %L, null, 'Kenji', 'kenji', '{"kind":"preset","presetId":"frost"}') $$, :'kenji', :'invite'),
  'A second guest joins');
reset role;
select is((select count(*)::int from public.crew_members where crew_id = :'crew' and status = 'active'), 3, 'Three seats');
select is((select count(*)::int from public.game_events where type = 'crew_joined' and payload ->> 'how' = 'code'
            and user_id in (:'maya', :'kenji')), 2,
  'crew_joined is recorded once per member, with how');
set local role service_role;

-- ── Members only ─────────────────────────────────────────────────────────────
select throws_ok(format($$ select public.crew_load(%L, %L) $$, :'stranger', :'crew'), '42501', 'not_a_member',
  'Only members read a crew');
select throws_ok(format($$ select public.crew_history(%L, %L) $$, :'stranger', :'crew'), '42501', 'not_a_member',
  'or its history');
select is(jsonb_array_length(public.crew_load(:'maya', :'crew') -> 'members'), 3, 'A member sees the members');
select ok(not (public.crew_load(:'maya', :'crew') ->> 'isOwner')::boolean, 'and is not the owner');
select is(jsonb_array_length(public.crew_list(:'kenji')), 1, 'A member lists their crews');
select is(public.crew_list(:'stranger'), '[]'::jsonb, 'A stranger has none');
select throws_ok(format($$ select public.crew_rename(%L, %L, 'Mine now') $$, :'maya', :'crew'), '42501', 'not_owner',
  'Only the owner renames the crew');
select throws_ok(format($$ select public.crew_leave(%L, %L) $$, :'dad', :'crew'), 'P0001', 'crew.error.ownerLeaves',
  'The owner cannot leave: they delete the crew');

-- ── Crown rooms ──────────────────────────────────────────────────────────────
-- Every crew has the crown (ADR-0042); the team can still turn it off for one crew.
reset role;
update public.crews set crowns_on = false where id = :'crew';
set local role service_role;
select throws_ok(format($$ select public.create_room(%L, (select '{"categories":["science"],"difficulty":"mixed","questionCount":5,"timeLimitMs":20000,"familyFriendly":true}'::jsonb), 'Maya', 'maya', '{"kind":"preset","presetId":"fizz"}', false, %L) $$, :'maya', :'crew'),
  'P0001', 'crew.error.crownsOff', 'A crew with its crown turned off cannot start a crown match');
reset role;
update public.crews set crowns_on = true where id = :'crew';
set local role service_role;
select throws_ok(format($$ select public.create_room(%L, '{"categories":["science"],"difficulty":"mixed","questionCount":5,"timeLimitMs":20000,"familyFriendly":true}', 'Ana', 'ana', '{"kind":"preset","presetId":"mango"}', false, %L) $$, :'ana', :'crew'),
  '42501', 'not_a_member', 'A non-member cannot open a crown room');
-- Any member can open one (ADR-0033's note of 2026-12-23), not only the owner.
select public.create_room(:'maya', '{"categories":["science"],"difficulty":"mixed","questionCount":5,"timeLimitMs":20000,"familyFriendly":true}',
  'Maya', 'maya', '{"kind":"preset","presetId":"fizz"}', false, :'crew') as room_made \gset
select (:'room_made'::jsonb ->> 'roomId') as room, (:'room_made'::jsonb ->> 'code') as room_code \gset
select throws_ok(format($$ select public.create_room(%L, '{"categories":["science"],"difficulty":"mixed","questionCount":5,"timeLimitMs":20000,"familyFriendly":true}', 'Dad', 'dad', '{"kind":"preset","presetId":"brick"}', false, %L) $$, :'dad', :'crew'),
  'P0001', 'setup.crown.open', 'One live crown match per crew');
select is(public.crown_match_counts(:'kenji', :'crew') ->> 'liveRoomCode', :'room_code', 'Members see the live crown room''s code');

-- Dad, Kenji and Ana (a guest) join; Ana isn't in the crew.
select public.join_room(:'dad', :'room_code', 'Dad', 'dad', '{"kind":"preset","presetId":"brick"}') ->> 'playerId' as p_dad \gset
select public.join_room(:'kenji', :'room_code', 'Kenji', 'kenji', '{"kind":"preset","presetId":"frost"}') ->> 'playerId' as p_kenji \gset
select public.join_room(:'ana', :'room_code', 'Ana', 'ana', '{"kind":"preset","presetId":"mango"}') ->> 'playerId' as p_ana \gset
select host_player_id as p_maya from public.rooms where id = :'room' \gset
reset role;
update public.room_players set last_seen_at = now() where room_id = :'room';
set local role service_role;

select is(public.start_game(:'maya', :'room', (select p || jsonb_build_object('crownMatch', true,
  'players', jsonb_build_array(:'p_maya', :'p_dad', :'p_kenji', :'p_ana')) from plan)) ? 'gameId', true,
  'A crown room starts a crown match');
reset role;
select current_game_id as game from public.rooms where id = :'room' \gset
select is((select crew_id::text from public.games where id = :'game'), :'crew', 'The game carries its crew');
set local role service_role;
select is((public.crown_match_counts(:'kenji', :'crew') ->> 'startedToday')::int, 1, 'and counts toward the day''s matches');

-- The room's snapshot shows the crown match (design guide §20, C8): who is in the crew, no holder yet.
reset role;
select pg_temp.act_as(:'maya');
select public.get_room_snapshot(:'room_code') -> 'room' -> 'crown' as snap_crown \gset
reset role;
select is(:'snap_crown'::jsonb ->> 'crewName', 'Sunday Quiz Club', 'A crown room''s snapshot names its crew');
select ok((:'snap_crown'::jsonb -> 'members') ? :'p_dad' and not ((:'snap_crown'::jsonb -> 'members') ? :'p_ana'),
  'and marks the crew''s members, not the guest');
select ok((:'snap_crown'::jsonb -> 'holderPlayerId') = 'null'::jsonb and (:'snap_crown'::jsonb ->> 'counts')::boolean,
  'with no holder yet, and a game that counts');
set local role service_role;

-- Finish it: Ana (guest) tops the game, then Maya, Dad, Kenji (who joined late).
reset role;
update public.game_players set score = 9000, rank = 1 where game_id = :'game' and player_id = :'p_ana';
update public.game_players set score = 4040, rank = 2 where game_id = :'game' and player_id = :'p_maya';
update public.game_players set score = 4000, rank = 3 where game_id = :'game' and player_id = :'p_dad';
update public.game_players set score = 8000, rank = 1, first_round_no = 2 where game_id = :'game' and player_id = :'p_kenji';
update public.games set status = 'finished', finished_at = now(), awards = '[]' where id = :'game';
select id as m_dad from public.crew_members where crew_id = :'crew' and user_id = :'dad' \gset
select id as m_maya from public.crew_members where crew_id = :'crew' and user_id = :'maya' \gset
select id as m_kenji from public.crew_members where crew_id = :'crew' and user_id = :'kenji' \gset
set local role service_role;

-- ── Settling ─────────────────────────────────────────────────────────────────
select public.crown_match_input(:'game') as input \gset
select is((:'input'::jsonb ->> 'settled')::boolean, false, 'The match is not settled yet');
select is(jsonb_array_length(:'input'::jsonb -> 'match' -> 'players'), 4, 'Every player is in the input');
select is((select count(*)::int from jsonb_array_elements(:'input'::jsonb -> 'match' -> 'players') p
           where p ->> 'memberId' is null), 1, 'and the guest has no seat');
select is((select (p ->> 'firstRound')::int from jsonb_array_elements(:'input'::jsonb -> 'match' -> 'players') p
           where p ->> 'memberId' = :'m_kenji'), 2, 'Kenji is marked as joining late');
select is((select array_agg(x) from public.crown_unsettled(10) x), array[:'game'::uuid], 'The sweep finds it');

select throws_ok(format($$ select public.crown_settle(%L, 0, 1::smallint, %L) $$, :'game',
  jsonb_build_object('kind', 'claimed', 'winner', :'m_kenji', 'previousHolder', null, 'upForGrabs', false,
    'margin', 3960, 'endedReignMs', null, 'voidReason', null,
    'state', jsonb_build_object('holder', :'m_kenji', 'heldSince', 0, 'defendBy', 604800000, 'defences', 0, 'reignDays', 7))),
  '22023', 'crown.notEligible', 'A late joiner can never be written as the winner');
select throws_ok(format($$ select public.crown_settle(%L, 5, 1::smallint, '{}') $$, :'game'),
  '40001', 'crown.stale', 'A result computed from an older crown is refused');

select public.crown_settle(:'game', 0, 1::smallint, jsonb_build_object(
  'kind', 'claimed', 'winner', :'m_maya', 'previousHolder', null, 'upForGrabs', false,
  'margin', 40, 'endedReignMs', null, 'voidReason', null,
  'state', jsonb_build_object('holder', :'m_maya', 'heldSince', (extract(epoch from now()) * 1000)::bigint,
                              'defendBy', (extract(epoch from now() + interval '7 days') * 1000)::bigint,
                              'defences', 0, 'reignDays', 7))) as settled \gset
select is(:'settled'::text, 'ok', 'The engine''s result is written');
select is(public.crown_settle(:'game', 1, 1::smallint, '{}'), 'settled', 'A match settles once');
reset role;
select is((select holder_id::text from public.crowns where crew_id = :'crew'), :'m_maya', 'Maya holds the crown');
select is((select version from public.crowns where crew_id = :'crew'), 1, 'and the crown''s version moved on');
select is((select kind from public.crown_history where game_id = :'game'), 'claimed', 'History has the match');
select is((select games_played from public.crew_members where id = :'m_kenji'), 0,
  'A late joiner''s record is untouched');
select is((select (games_played, wins, total_points::int, crowns_won) from public.crew_members where id = :'m_maya'),
  (1, 1, 4040, 1), 'Maya''s record: a game, a win, her points, a crown');
select is((select (games_played, wins, total_points::int) from public.crew_members where id = :'m_dad'),
  (1, 0, 4000), 'Dad''s record: a game, no win');
select is((select count(*)::int from public.game_events where type = 'crown_claimed' and mode = 'crew'
           and payload ->> 'margin' = '40'), 1, 'crown_claimed is recorded, with no names');
select ok((select last_game_at is not null from public.crews where id = :'crew'), 'The crew was played');
set local role service_role;
select is((select count(*)::int from public.crown_unsettled(10)), 0, 'Nothing left for the sweep');
select is(public.crown_moment(:'ana', :'game') -> 'winner' ->> 'nickname', 'Maya', 'Every player of the match sees the moment');
select throws_ok(format($$ select public.crown_moment(%L, %L) $$, :'stranger', :'game'), '42501', 'not_a_member',
  'Nobody else does');

-- ── A shared steal ───────────────────────────────────────────────────────────
select throws_ok(format($$ select public.crown_share_create(%L, %L, sha256('T'), false) $$, :'stranger', :'game'),
  '42501', 'not_a_member', 'Only a player of the match shares it');
select lives_ok(format($$ select public.crown_share_create(%L, %L, sha256('ANON'), false) $$, :'ana', :'game'),
  'A player shares it without names');
select lives_ok(format($$ select public.crown_share_create(%L, %L, sha256('NAMED'), true) $$, :'maya', :'game'),
  'or with names');
select is(public.crown_share_load(sha256('ANON')) ->> 'winnerName', null, 'Without Show names, the link has no names');
select is(public.crown_share_load(sha256('NAMED')) ->> 'winnerName', 'Maya', 'With it, the winner''s name');
select ok(public.crown_share_load(sha256('ANON')) ->> 'questionId' is not null, 'and the question to play');
select ok(public.crown_share_load(sha256('ANON')) - 'questionId' - 'expiresAt' - 'kind' - 'winnerName' - 'holderName' = '{}'::jsonb,
  'A shared steal carries no ids beyond its question');

-- ── Leaving, history and retention ───────────────────────────────────────────
select lives_ok(format($$ select public.crew_leave(%L, %L) $$, :'maya', :'crew'), 'A member leaves');
reset role;
select is((select holder_id from public.crowns where crew_id = :'crew'), null, 'A holder who leaves leaves the crown vacant');
set local role service_role;
select is(public.crew_history(:'dad', :'crew') -> 0 -> 'winner' ->> 'former', 'true',
  'and shows as a former member in history');

reset role;
update public.rooms set last_activity_at = now() - interval '31 days', status = 'closed', closed_at = now() where id = :'room';
update auth.users set created_at = now() - interval '60 days', last_sign_in_at = now() - interval '60 days'
where id in (:'kenji', :'ana');
update public.room_players set last_seen_at = now() - interval '60 days' where user_id in (:'kenji', :'ana');
select internal.delete_old_data();
select is((select count(*)::int from public.rooms where id = :'room'), 0, 'Old rooms go');
select is((select count(*)::int from public.crown_history where game_id = :'game'), 1, 'but crown history stays');
select ok(exists (select 1 from auth.users where id = :'kenji'), 'An active member of a crew in use is kept');
select ok(not exists (select 1 from auth.users where id = :'ana'), 'A guest with no crew is not');

update public.crews set last_game_at = now() - interval '13 months', created_at = now() - interval '14 months' where id = :'crew';
select internal.delete_old_data();
select is((select count(*)::int from public.crews where id = :'crew'), 0, 'A crew goes 12 months after its last game');
select is((select count(*)::int from public.crown_shares), 0, 'with its shares');

-- Keep this group? (C3): the host starts a crew from a quick game's room; every phone is told,
-- and each player's snapshot offers it until they join.
set local role service_role;
select public.create_room(:'dad', '{"categories":["science"],"difficulty":"mixed","questionCount":5,"timeLimitMs":20000,"familyFriendly":true}',
  'Dad', 'dad', '{"kind":"preset","presetId":"brick"}') as quick \gset
select (:'quick'::jsonb ->> 'roomId') as quick_room, (:'quick'::jsonb ->> 'code') as quick_code \gset
select public.join_room(:'maya', :'quick_code', 'Maya', 'maya', '{"kind":"preset","presetId":"fizz"}') ->> 'playerId' as q_maya \gset
reset role;
select state_version as v_before from public.rooms where id = :'quick_room' \gset
select pg_temp.act_as(:'maya');
select ok(not ((public.get_room_snapshot(:'quick_code') -> 'room') ? 'crew'), 'A quick room offers no crew before its host starts one');
reset role;
set local role service_role;
reset role;
insert into public.accounts (user_id, display_name, country, birth_year) values (:'stranger', 'Sam', 'GB', 1980);
set local role service_role;
select throws_ok(format($$ select public.crew_create(%L, 'Not mine', 7::smallint, 'Sam', 'sam', '{"kind":"preset","presetId":"pip"}', %L) $$, :'stranger', :'quick_room'),
  '42501', 'not_host', 'Only the host ties a crew to the room');
select public.crew_create(:'dad', 'Friday Club', 7::smallint, 'Dad', 'dad', '{"kind":"preset","presetId":"brick"}', :'quick_room') ->> 'crewId' as crew3 \gset
reset role;
select ok((select state_version from public.rooms where id = :'quick_room') > :v_before, 'Every phone in the room is told');
select pg_temp.act_as(:'maya');
select is(public.get_room_snapshot(:'quick_code') -> 'room' -> 'crew',
  '{"crewName":"Friday Club","ownerName":"Dad","joined":false}'::jsonb, 'and each player is offered the crew');
reset role;
set local role service_role;
select public.crew_join(:'maya', null, :'quick_room', 'Maya', 'maya', '{"kind":"preset","presetId":"fizz"}');
reset role;
select pg_temp.act_as(:'maya');
select is((public.get_room_snapshot(:'quick_code') -> 'room' -> 'crew' ->> 'joined')::boolean, true, 'until they join');
reset role;

-- Deleting the owner's account deletes their crews at once.
set local role service_role;
select public.crew_create(:'dad', 'Second Crew', 14::smallint, 'Dad', 'dad', '{"kind":"preset","presetId":"brick"}') ->> 'crewId' as crew2 \gset
select lives_ok(format($$ select public.account_delete(%L) $$, :'dad'), 'The owner deletes their account');
reset role;
select is((select count(*)::int from public.crews where id = :'crew2'), 0, 'and their crew goes with it');

select * from finish();
rollback;
