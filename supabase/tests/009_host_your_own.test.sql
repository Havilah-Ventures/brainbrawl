-- Every room recruits (ADR-0028): rooms opened from a game's end screen carry referral 'room',
-- and the daily totals count them and their new hosts.
begin;
create extension if not exists pgtap with schema extensions;
\ir fixtures/game.psql
select plan(7);

delete from public.rooms;
delete from public.player_firsts;
delete from public.metrics_referrals_daily;

create function pg_temp.request(p_headers jsonb) returns void language sql as $$
  select set_config('request.headers', p_headers::text, true)
$$;

select pg_temp.new_user() as u_host \gset
select pg_temp.new_user() as u_guest \gset
select pg_temp.new_user() as u_old \gset

-- A guest plays someone's game, then hosts their own from its end screen.
select pg_temp.request('{"x-qc-referral":"qr"}');
select pg_temp.new_room('HSTW22', :'u_host') as room1 \gset
select pg_temp.add_player(:'room1', :'u_guest', 'Sam', 'hoot');
select pg_temp.request('{"x-qc-referral":"room"}');
select pg_temp.new_room('HSTW33', :'u_guest') as room2 \gset
select is((select referral from public.game_events where room_id = :'room2' and type = 'room_created'), 'room',
  'A room opened from an end screen is recorded with referral room');
select is((select referral from public.player_firsts where user_id = :'u_guest'), 'qr',
  'The guest''s first game is still the one they were invited to');

-- Someone brand new opens a room straight from a shared end screen.
select pg_temp.new_room('HSTW44', :'u_old') as room3 \gset
select is((select referral from public.player_firsts where user_id = :'u_old'), 'room',
  'A brand-new host recruited by a room is a first game with referral room');

select pg_temp.request('{"x-qc-referral":"ad"}');
select pg_temp.new_room('HSTW55', pg_temp.new_user()) as room4 \gset
select is((select referral from public.game_events where room_id = :'room4' and type = 'room_created'), null,
  'An unknown referral is dropped');
select pg_temp.request('{}');

select internal.roll_up_analytics(current_date);
select is((select array[rooms_created, new_hosts, joins] from public.metrics_referrals_daily
           where day = current_date and referral = 'room'),
  array[2, 1, 0], 'Rooms from rooms are counted, and new hosts among them');
select is((select joins from public.metrics_referrals_daily where day = current_date and referral = 'qr'), 1,
  'Joins are still counted by referral');
select is((select array[rooms_from_rooms, new_hosts] from metrics.rooms_recruited where day = current_date),
  array[2, 1], 'The dashboard view shows them');

select * from finish();
rollback;
