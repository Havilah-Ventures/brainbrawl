-- Phase 1 · milestone 1.2b: scheduled jobs (docs/tech/06#retention). SQL-only housekeeping, never
-- game rules (ADR-0004). pg_cron is included in every Supabase plan.

create extension if not exists pg_cron with schema pg_catalog;

-- Rooms idle for 2 hours close; a game still running there is abandoned.
create function internal.close_idle_rooms() returns int
language plpgsql volatile set search_path = ''
as $$
declare
  v_room public.rooms;
  v_game public.games;
  v_version bigint;
  v_closed int := 0;
begin
  for v_room in
    select * from public.rooms
    where status <> 'closed' and last_activity_at < now() - interval '2 hours'
    for update skip locked
  loop
    update public.games set status = 'abandoned'
    where room_id = v_room.id and status = 'playing' returning * into v_game;
    update public.rooms set status = 'closed', closed_at = now() where id = v_room.id;
    v_version := internal.touch(v_room.id);
    if v_game.id is not null then
      perform internal.log(v_room.id, 'game.abandoned', jsonb_build_object('lastRound', (
          select max(round_no) from public.rounds where game_id = v_game.id and status = 'closed')),
        v_version, p_game_id => v_game.id);
    end if;
    perform internal.log(v_room.id, 'room.closed', '{"reason":"idle"}', v_version);
    perform internal.broadcast(v_room.id, 'room.changed', jsonb_build_object('stateVersion', v_version));
    v_closed := v_closed + 1;
  end loop;
  return v_closed;
end
$$;

-- One day of anonymous totals (no ids), so trends outlive the 30-day deletion. Rerunnable.
create function internal.roll_up_metrics(p_day date) returns void
language sql volatile set search_path = ''
as $$
  with bounds as (
    select p_day::timestamptz as d0, (p_day + 1)::timestamptz as d1
  ),
  started as (
    select g.* from public.games g, bounds b where g.started_at >= b.d0 and g.started_at < b.d1
  ),
  finished as (
    select g.* from public.games g, bounds b
    where g.status = 'finished' and g.finished_at >= b.d0 and g.finished_at < b.d1
  ),
  started_users as (
    select distinct rp.user_id, s.started_at
    from started s join public.game_players gp on gp.game_id = s.id
    join public.room_players rp on rp.id = gp.player_id
  )
  insert into public.metrics_daily as m (day, rooms_created, games_started, games_finished, players_total,
    players_per_game, median_game_s, rematch_votes, rematches_started, returning_players)
  select
    p_day,
    (select count(*) from public.rooms r, bounds b where r.created_at >= b.d0 and r.created_at < b.d1),
    (select count(*) from started),
    (select count(*) from finished),
    (select count(*) from started s join public.game_players gp on gp.game_id = s.id),
    (select count(gp.*)::real / nullif(count(distinct s.id), 0)
     from started s join public.game_players gp on gp.game_id = s.id),
    (select percentile_cont(0.5) within group (order by extract(epoch from f.finished_at - f.started_at))::int
     from finished f),
    (select count(*) from public.rematch_votes v, bounds b where v.voted_at >= b.d0 and v.voted_at < b.d1),
    (select count(*) from started where seq > 1),
    (select count(distinct su.user_id) from started_users su
     where exists (
       select 1 from public.games g2
       join public.game_players gp2 on gp2.game_id = g2.id
       join public.room_players rp2 on rp2.id = gp2.player_id
       where rp2.user_id = su.user_id
         and g2.started_at < (select d0 from bounds)
         and g2.started_at >= su.started_at - interval '7 days'))
  on conflict (day) do update set
    rooms_created = excluded.rooms_created, games_started = excluded.games_started,
    games_finished = excluded.games_finished, players_total = excluded.players_total,
    players_per_game = excluded.players_per_game, median_game_s = excluded.median_game_s,
    rematch_votes = excluded.rematch_votes, rematches_started = excluded.rematches_started,
    returning_players = excluded.returning_players
$$;

-- 30-day retention (ADR-0006, ADR-0009): rooms with everything in them, and anonymous users
-- nobody has seen for 30 days.
create function internal.delete_old_data() returns void
language sql volatile set search_path = ''
as $$
  delete from public.rooms where last_activity_at < now() - interval '30 days';
  delete from auth.users u
  where u.is_anonymous
    and u.created_at < now() - interval '30 days'
    and coalesce(u.last_sign_in_at, u.created_at) < now() - interval '30 days'
    and not exists (select 1 from public.room_players rp
                    where rp.user_id = u.id and rp.last_seen_at >= now() - interval '30 days')
    and not exists (select 1 from public.rooms r
                    where r.created_by = u.id and r.last_activity_at >= now() - interval '30 days');
$$;

-- The longest rate-limit window is an hour.
create function internal.clear_rate_limits() returns void
language sql volatile set search_path = ''
as $$ delete from public.rate_limits where window_start < now() - interval '1 hour' $$;

select cron.schedule('close-idle-rooms', '*/15 * * * *', 'select internal.close_idle_rooms()');
select cron.schedule('roll-up-metrics', '0 3 * * *', $$select internal.roll_up_metrics(current_date - 1)$$);
select cron.schedule('delete-old-data', '30 3 * * *', 'select internal.delete_old_data()');
select cron.schedule('clear-rate-limits', '5 * * * *', 'select internal.clear_rate_limits()');
