-- Membership and Answer key (docs/tech/07#database-tests-pgtap): outsiders get nothing; the right
-- answer never reaches a phone before its round closes (docs/tech/06#answer-key-protection).
begin;
create extension if not exists pgtap with schema extensions;
\ir fixtures/game.psql
select plan(31);

select pg_temp.new_user() as host_user \gset
select pg_temp.new_user() as player_user \gset
select pg_temp.new_user() as outsider \gset
select pg_temp.new_user() as late_user \gset
select pg_temp.new_user() as removed_user \gset
select pg_temp.new_room('K7RX4M', :'host_user') as room \gset
select pg_temp.add_player(:'room', :'player_user', 'Sam', 'hoot') as player \gset
select pg_temp.add_player(:'room', :'removed_user', 'Gone', 'pip') as removed \gset
select pg_temp.start_game(:'room') as game \gset
-- joined the room after the game started: a member, but not a game player
select pg_temp.add_player(:'room', :'late_user', 'Late', 'ember') as late \gset
update public.room_players set status = 'removed', removed_at = now() where id = :'removed';
-- round 1 appears in 10 s
select pg_temp.schedule(:'game', 1, interval '10 seconds') as round1 \gset

-- ── Outsiders ────────────────────────────────────────────────────────────────
select pg_temp.act_as(:'outsider');
select throws_ok($$ select public.get_room_snapshot('K7RX4M') $$, '42501', 'not_a_member', 'An outsider gets no snapshot');
select throws_ok($$ select public.get_room_snapshot('ZZZZZZ') $$, '42501', 'not_a_member',
  'A code with no room gives the same error, so codes cannot be probed');
select throws_ok(format('select public.get_round_question(%L)', :'round1'), '42501', 'not_a_member', 'An outsider gets no question');
select throws_ok(format('select public.heartbeat(%L)', :'room'), '42501', 'not_a_member', 'An outsider cannot heartbeat');
select is(public.is_room_member(:'room'), false, 'An outsider is not a member');
select is(public.is_room_member('not-a-uuid'), false, 'A malformed room id is a plain no');
reset role;

-- ── A removed player ─────────────────────────────────────────────────────────
select pg_temp.act_as(:'removed_user');
select throws_ok($$ select public.get_room_snapshot('K7RX4M') $$, '42501', 'not_a_member', 'A removed player gets no snapshot');
select is(public.is_room_member(:'room'), false, 'A removed player is not a member');
reset role;

-- ── A player, before the question appears ───────────────────────────────────
select pg_temp.act_as(:'player_user');
select public.get_room_snapshot('k7rx4m') as snap \gset
select is((:'snap'::jsonb -> 'me' ->> 'playerId'), :'player', 'The snapshot knows who I am (code case ignored)');
select is((:'snap'::jsonb -> 'me' ->> 'isHost')::boolean, false, 'and that I am not the host');
select ok(not ((:'snap'::jsonb -> 'room') ? 'crown'), 'An ordinary room''s snapshot has no crown key (older phones refuse unknown keys)');
select is((:'snap'::jsonb -> 'game' -> 'round' -> 'question'), 'null'::jsonb, 'No question in the snapshot before it appears');
select public.get_round_question(:'round1') as early \gset
select ok((:'early'::jsonb ->> 'retryAfterMs')::int between 1 and 10000, 'Asking early returns how long to wait');
select ok(not (:'early'::jsonb ? 'question'), 'and no question');
select ok((:'snap'::jsonb -> 'game' ->> 'result') is null, 'No result before any round has closed');
select ok(:'snap'::text !~ '"correct[A-Za-z]*":', 'The snapshot carries no answer key');
select is(jsonb_array_length(:'snap'::jsonb -> 'players'), 4, 'Players include everyone in the room');
reset role;

-- ── The question appears ─────────────────────────────────────────────────────
update public.rounds set intro_at = now() - interval '4 seconds', revealed_at = now() - interval '1 second',
  ends_at = now() + interval '19 seconds' where id = :'round1';
select to_jsonb(array[options[4], options[3], options[2], options[1]]) as expected_options from public.questions
  where id = (select question_id from public.rounds where id = :'round1') \gset
select pg_temp.act_as(:'player_user');
select public.get_round_question(:'round1') as q \gset
select is(
  :'q'::jsonb -> 'question' -> 'options',
  :'expected_options'::jsonb,
  'Options come in display order (the round''s shuffle), not authored order');
select ok(:'q'::text !~ '"correct[A-Za-z]*":', 'The question carries no answer key');
select public.get_room_snapshot('K7RX4M') as snap \gset
select isnt((:'snap'::jsonb -> 'game' -> 'round' -> 'question'), 'null'::jsonb, 'The snapshot includes the question once it has appeared');
select ok(:'snap'::text !~ '"correct[A-Za-z]*":', 'An open round''s snapshot still carries no answer key');
reset role;

-- A room member who isn't in the game can't fetch questions.
select pg_temp.act_as(:'late_user');
select throws_ok(format('select public.get_round_question(%L)', :'round1'), '42501', 'not_a_member',
  'A member who is not a game player gets no question');
select is((public.get_room_snapshot('K7RX4M') -> 'me' ->> 'inGame')::boolean, false, 'Their snapshot says they are not in the game');
reset role;

-- ── After the close ──────────────────────────────────────────────────────────
select pg_temp.close(:'round1', 1);
select pg_temp.schedule(:'game', 2, interval '10 seconds');
select pg_temp.act_as(:'player_user');
select public.get_room_snapshot('K7RX4M') as snap \gset
select is((:'snap'::jsonb -> 'game' -> 'result' ->> 'correctChoice')::int, 1, 'The key arrives with the closed round''s result');
select isnt(:'snap'::jsonb -> 'game' -> 'result' ->> 'explanation', null, 'with its explanation');
select ok((:'snap'::jsonb -> 'game' -> 'result' -> 'next') ? 'introAt', 'and when the next round starts');
select is((:'snap'::jsonb -> 'game' -> 'round' ->> 'no')::int, 2, 'The current round is the next one');
reset role;

-- ── Heartbeat ────────────────────────────────────────────────────────────────
update public.room_players set last_seen_at = now() - interval '5 minutes' where room_id = :'room';
select pg_temp.act_as(:'player_user');
select ok(public.heartbeat(:'room') > 0, 'A heartbeat returns the server time');
reset role;
select ok((select last_seen_at > now() - interval '1 minute' from public.room_players where id = :'player'),
  'and refreshes the caller''s last-seen time');
select ok((select last_seen_at < now() - interval '1 minute' from public.room_players where id = :'late'),
  'and nobody else''s');

-- A player who left can still read the room (to come back), but can't heartbeat.
update public.room_players set status = 'left', left_at = now() where id = :'player';
select pg_temp.act_as(:'player_user');
select lives_ok($$ select public.get_room_snapshot('K7RX4M') $$, 'A player who left can still read the room');
reset role;

select * from finish();
rollback;
