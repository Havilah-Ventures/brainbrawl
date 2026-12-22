-- Scheduled jobs (docs/tech/06#retention, docs/tech/07 "Retention"): idle rooms close and their
-- games are abandoned; 30-day deletion cascades; the metrics roll-up counts and holds no ids.
begin;
create extension if not exists pgtap with schema extensions;
\ir fixtures/game.psql
select plan(15);

-- These jobs act on every row, so start from an empty slate: rooms and totals left by using the
-- app locally would change the counts. The transaction is rolled back, so nothing is lost.
delete from public.rooms;
delete from public.metrics_daily;

select is(array(select jobname::text from cron.job order by jobname),
  array['clear-question-reports', 'clear-rate-limits', 'close-idle-rooms', 'delete-old-data', 'roll-up-analytics', 'roll-up-metrics'], 'The six jobs are scheduled');

-- ── Idle rooms ───────────────────────────────────────────────────────────────
select pg_temp.new_user() as u1 \gset
select pg_temp.new_user() as u2 \gset
select pg_temp.new_room('DZKE22', :'u1') as idle_room \gset
select pg_temp.add_player(:'idle_room', :'u2', 'Sam', 'hoot');
select pg_temp.start_game(:'idle_room') as idle_game \gset
select pg_temp.new_room('BUSY22', :'u2') as busy_room \gset
update public.rooms set last_activity_at = now() - interval '2 hours 1 minute' where id = :'idle_room';
update public.rooms set last_activity_at = now() - interval '1 hour 59 minutes' where id = :'busy_room';

select is(internal.close_idle_rooms(), 1, 'Only a room idle for over 2 hours closes');
select is((select status from public.rooms where id = :'idle_room'), 'closed', 'It is closed');
select is((select status from public.games where id = :'idle_room'::uuid or id = :'idle_game'), 'abandoned', 'and its running game abandoned');
select is((select array_agg(type order by id) from public.game_events where room_id = :'idle_room' and type like '%.%'),
  array['game.abandoned', 'room.closed'], 'Both are logged');
select is((select status from public.rooms where id = :'busy_room'), 'lobby', 'A room used recently stays open');

-- ── Metrics ──────────────────────────────────────────────────────────────────
select internal.roll_up_metrics(current_date);
select is((select array[rooms_created, games_started, games_finished, players_total] from public.metrics_daily where day = current_date),
  array[2, 1, 0, 2], 'Today''s totals are counted');
select lives_ok('select internal.roll_up_metrics(current_date)', 'Rolling up the same day again is safe');
select is((select count(*)::int from public.metrics_daily), 1, 'and replaces the row rather than adding one');
select is_empty($$ select 1 from information_schema.columns where table_schema = 'public' and table_name = 'metrics_daily'
                   and (column_name like '%id' or data_type = 'uuid') $$, 'Totals hold no ids');

-- ── 30-day deletion ──────────────────────────────────────────────────────────
update public.rooms set last_activity_at = now() - interval '31 days' where id = :'idle_room';
update auth.users set created_at = now() - interval '40 days', last_sign_in_at = now() - interval '40 days' where id in (:'u1', :'u2');
update public.room_players set last_seen_at = now() - interval '31 days' where user_id = :'u1';
select internal.delete_old_data();
select is((select count(*)::int from public.rooms where id = :'idle_room'), 0, 'A room unused for 30 days is deleted');
select is((select count(*)::int from public.rounds where game_id = :'idle_game')
          + (select count(*)::int from public.game_events where room_id = :'idle_room'), 0,
  'with everything in it, events included');
select is((select count(*)::int from auth.users where id = :'u1'), 0, 'An anonymous user unseen for 30 days is deleted');
select is((select count(*)::int from auth.users where id = :'u2'), 1, 'One still in a recent room is kept');

-- ── Rate limits ──────────────────────────────────────────────────────────────
insert into public.rate_limits (key, window_start) values ('test:old', now() - interval '2 hours'), ('test:new', now());
select internal.clear_rate_limits();
select is(array(select key from public.rate_limits where key like 'test:%' order by key), array['test:new'],
  'Expired rate-limit windows are cleared, current ones kept');

select * from finish();
rollback;
