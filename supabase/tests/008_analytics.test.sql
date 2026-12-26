-- Analytics events (ADR-0025): the six room and game events with their context, first games,
-- the daily totals and the dashboard views.
begin;
create extension if not exists pgtap with schema extensions;
\ir fixtures/game.psql
select plan(30);

-- Start from no events: local play leaves Daily events behind, which belong to no room.
delete from public.rooms;
delete from public.game_events;
delete from public.player_firsts;
delete from public.metrics_cohorts;
delete from public.metrics_referrals_daily;
delete from public.metrics_reach_daily;
delete from public.metrics_answers_daily;

-- What PostgREST passes in from our server for the current request.
create function pg_temp.request(p_headers jsonb) returns void language sql as $$
  select set_config('request.headers', p_headers::text, true)
$$;

select pg_temp.new_user() as u_host \gset
select pg_temp.new_user() as u_sam \gset
select pg_temp.new_user() as u_kim \gset

-- ── Creating and joining ─────────────────────────────────────────────────────
select pg_temp.request('{"x-qc-lang":"pt-BR","x-qc-country":"BR"}');
select pg_temp.new_room('ANKYT2', :'u_host') as room \gset
select is((select array[user_id::text, lang, country, mode] from public.game_events where room_id = :'room' and type = 'room_created'),
  array[:'u_host', 'pt-BR', 'BR', 'room'], 'room_created carries the host, language, country and mode');
select is((select payload -> 'questionCount' from public.game_events where room_id = :'room' and type = 'room_created'),
  '5'::jsonb, 'and the room''s settings');
select is((select count(*)::int from public.game_events where room_id = :'room' and type = 'room_joined'), 0,
  'The host arriving is room_created, not a join');
select is((select payload ->> 'scene' from public.game_events where room_id = :'room' and type = 'room_created'),
  'crownRoom', 'room_created names the scene: the Crown Room when none is chosen (ADR-0044)');

select pg_temp.request('{"x-qc-lang":"en","x-qc-country":"KE","x-qc-referral":"qr"}');
select pg_temp.add_player(:'room', :'u_sam', 'Sam', 'hoot') as p_sam \gset
select is((select array[user_id::text, lang, country, referral, payload ->> 'late', payload ->> 'newPlayer']
           from public.game_events where room_id = :'room' and type = 'room_joined'),
  array[:'u_sam', 'en', 'KE', 'qr', 'false', 'true'], 'room_joined carries the player, context, referral and a first game');

select pg_temp.request('{"x-qc-lang":"<script>","x-qc-country":"kenya","x-qc-referral":"spam"}');
select pg_temp.add_player(:'room', :'u_kim', 'Kim', 'fox') as p_kim \gset
select is((select array[lang, country, referral] from public.game_events where room_id = :'room' and type = 'room_joined' and user_id = :'u_kim'),
  array[null, null, null]::text[], 'Headers in the wrong shape are dropped, and the join still counts');

select is(array[(select referral from public.player_firsts where user_id = :'u_host'),
                (select referral from public.player_firsts where user_id = :'u_sam')],
  array[null, 'qr'], 'Each player''s first game is recorded once, with how they arrived');

-- A player in a second room is not a new player.
select pg_temp.request('{}');
select pg_temp.new_room('ANKYT3', :'u_kim') as room2 \gset
select pg_temp.add_player(:'room2', :'u_sam', 'Sam', 'hoot');
select is((select payload ->> 'newPlayer' from public.game_events where room_id = :'room2' and type = 'room_joined'),
  'false', 'Joining a second room is not a first game');
select is((select count(*)::int from public.player_firsts where user_id = :'u_sam'), 1, 'and adds no second first game');

-- ── Playing ──────────────────────────────────────────────────────────────────
-- Requests during play come from whoever closes the round: context comes from each player's join.
select pg_temp.request('{"x-qc-lang":"fr","x-qc-country":"FR"}');
select pg_temp.start_game(:'room') as game \gset
select is((select count(*)::int from public.game_events where game_id = :'game' and type = 'game_started'), 0,
  'game_started waits for the end of the transaction');
set constraints public.track_game_started immediate;
select is((select array[user_id::text, payload ->> 'players', payload ->> 'rematch', lang]
           from public.game_events where game_id = :'game' and type = 'game_started'),
  array[:'u_host', '3', 'false', 'pt-BR'], 'then counts the players, from the host''s own context');
select is((select payload ->> 'scene' from public.game_events where game_id = :'game' and type = 'game_started'),
  'crownRoom', 'game_started names the scene too');

select pg_temp.schedule(:'game', 1, interval '-5 seconds') as round1 \gset
insert into public.answers (round_id, player_id, choice) values (:'round1', :'p_sam', 2), (:'round1', :'p_kim', 1);
select is((select count(*)::int from public.game_events where round_id = :'round1' and type = 'question_answered'), 0,
  'An answer is not an event until it is scored');
update public.answers set correct = (player_id = :'p_sam'), t_ms = case when player_id = :'p_sam' then 4200 else 9000 end,
  speed_points = 0, streak_points = 0, points = 0
where round_id = :'round1';
select is((select array[user_id::text, lang, country, payload ->> 'correct', payload ->> 'tMs', payload ->> 'roundNo']
           from public.game_events where round_id = :'round1' and type = 'question_answered' and user_id = :'u_sam'),
  array[:'u_sam', 'en', 'KE', 'true', '4200', '1'], 'question_answered carries the player''s own context and result');
select ok((select payload ->> 'difficulty' in ('easy', 'medium', 'hard') and payload ? 'questionId' and payload ? 'category'
           from public.game_events where round_id = :'round1' and type = 'question_answered' and user_id = :'u_sam'),
  'and the question''s id, difficulty and category');
update public.answers set points = 0 where round_id = :'round1';
select is((select count(*)::int from public.game_events where round_id = :'round1' and type = 'question_answered'), 2,
  'Each scored answer is one event, never repeated');

update public.games set status = 'finished', finished_at = now(), awards = '[]' where id = :'game';
select is((select array[user_id::text, payload ->> 'players'] from public.game_events where game_id = :'game' and type = 'game_finished'),
  array[:'u_host', '3'], 'game_finished is recorded for the host');

insert into public.rematch_votes (game_id, player_id) values (:'game', :'p_sam');
select is((select array[user_id::text, country] from public.game_events where game_id = :'game' and type = 'rematch_voted'),
  array[:'u_sam', 'KE'], 'rematch_voted is recorded for the voter');

-- ── Never break a game ───────────────────────────────────────────────────────
select set_config('request.headers', 'not json', true);
select lives_ok($$ select pg_temp.add_player((select id from public.rooms where code = 'ANKYT3'), pg_temp.new_user(), 'Ola', 'owl') $$,
  'A broken header never stops a join');
select is((select count(*)::int from public.game_events e join public.room_players rp on rp.id = e.player_id
           where rp.nickname = 'Ola' and e.type = 'room_joined' and e.lang is null), 1,
  'and the join is still recorded, without the context');
select pg_temp.request('{}');

-- ── Daily totals ─────────────────────────────────────────────────────────────
-- Sam first played 7 days ago and Kim yesterday; both play today.
update public.player_firsts set first_at = now() - interval '7 days' where user_id = :'u_sam';
update public.player_firsts set first_at = now() - interval '1 day' where user_id = :'u_kim';
select internal.roll_up_analytics(current_date);
select is((select players from public.metrics_cohorts where cohort_day = current_date - 7 and day_n = 7), 1,
  'A player back 7 days after their first game counts for day 7');
select is((select players from public.metrics_cohorts where cohort_day = current_date - 1 and day_n = 1), 1,
  'and one back the next day for day 1');
select is((select players from public.metrics_cohorts where cohort_day = current_date and day_n = 0),
  (select count(*)::int from public.player_firsts where first_at >= current_date::timestamptz),
  'Today''s new players are today''s cohort');
select is((select array[joins, new_players] from public.metrics_referrals_daily where day = current_date and referral = 'qr'),
  array[1, 1], 'Joins and new players are counted by how they arrived');
select is((select array_agg(value order by value) from public.metrics_reach_daily where day = current_date and dimension = 'country'),
  array['other'], 'Countries with fewer than 5 players are folded into other');
select is((select sum(answered)::int from public.metrics_answers_daily where day = current_date), 2,
  'Scored answers are counted by difficulty');
select lives_ok('select internal.roll_up_analytics(current_date)', 'Rolling up the same day again is safe');
select is_empty($$ select 1 from information_schema.columns
                   where table_schema = 'public' and table_name like 'metrics\_%' and (column_name like '%id' or data_type = 'uuid') $$,
  'Totals hold no ids');

-- ── Privileges ───────────────────────────────────────────────────────────────
select ok(not has_schema_privilege('anon', 'metrics', 'usage') and not has_schema_privilege('authenticated', 'metrics', 'usage')
          and not has_schema_privilege('service_role', 'metrics', 'usage'),
  'Only the dashboard can read the metrics views');
select ok(not has_table_privilege('authenticated', 'public.player_firsts', 'select')
          and not has_table_privilege('service_role', 'public.player_firsts', 'select'),
  'Nobody but the database reads first games');

select * from finish();
rollback;
