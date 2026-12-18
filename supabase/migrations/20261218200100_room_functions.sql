-- Phase 1 · milestone 1.2b: room write functions (docs/tech/05#commands, docs/tech/06#functions).
-- Server only: called with the secret key and the user id from the verified session (p_user_id).
-- Errors are raised with the copy key the phone shows, e.g. 'join.error.full'.

-- Fixed-window rate limit: counts this hit and returns true when the caller is over the limit.
create function public.hit_rate_limit(p_key text, p_limit int, p_window_seconds int) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare v_hits int;
begin
  insert into public.rate_limits (key, window_start)
  values (p_key, to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds))
  on conflict (key, window_start) do update set hits = public.rate_limits.hits + 1
  returning hits into v_hits;
  return v_hits > p_limit;
end
$$;

-- A player row, mapping the uniqueness indexes to the copy the phone shows.
create function internal.insert_player(
  p_room_id uuid, p_user_id uuid, p_nickname text, p_nickname_key text, p_avatar jsonb
) returns public.room_players
language plpgsql volatile set search_path = ''
as $$
declare
  v_player public.room_players;
  v_constraint text;
begin
  insert into public.room_players (room_id, user_id, nickname, nickname_key, avatar)
  values (p_room_id, p_user_id, p_nickname, p_nickname_key, p_avatar)
  returning * into v_player;
  return v_player;
exception when unique_violation then
  get stacked diagnostics v_constraint = constraint_name;
  if v_constraint = 'room_players_name' then
    raise exception 'setup.player.nameTaken' using errcode = 'P0001';
  elsif v_constraint = 'room_players_avatar' then
    raise exception 'setup.player.taken' using errcode = 'P0001';
  end if;
  raise;
end
$$;

-- Create a room with its host. Retries on the rare clash with an open room's code.
create function public.create_room(
  p_user_id uuid, p_settings jsonb, p_nickname text, p_nickname_key text, p_avatar jsonb
) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_room public.rooms;
  v_player public.room_players;
  v_version bigint;
begin
  for attempt in 1..5 loop
    begin
      insert into public.rooms (code, settings, created_by)
      values (internal.new_room_code(), p_settings, p_user_id)
      returning * into v_room;
      exit;
    exception when unique_violation then
      if attempt = 5 then raise; end if;
    end;
  end loop;

  v_player := internal.insert_player(v_room.id, p_user_id, p_nickname, p_nickname_key, p_avatar);
  update public.rooms set host_player_id = v_player.id where id = v_room.id;
  v_version := internal.touch(v_room.id);
  perform internal.log(v_room.id, 'room.created', jsonb_build_object('settings', p_settings), v_version,
    p_player_id => v_player.id);
  return jsonb_build_object('roomId', v_room.id, 'code', v_room.code, 'playerId', v_player.id,
    'stateVersion', v_version);
end
$$;

-- Join, or come back to, a room. The room row is locked, so the 12-player limit holds when two
-- people join at the same moment. Returns the round times the engine needs for a late join.
create function public.join_room(
  p_user_id uuid, p_code text, p_nickname text, p_nickname_key text, p_avatar jsonb
) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_room public.rooms;
  v_me public.room_players;
  v_rejoined boolean := false;
  v_version bigint;
begin
  select * into v_room from public.rooms where code = upper(p_code) and status <> 'closed' for update;
  if not found then
    if exists (select 1 from public.rooms where code = upper(p_code)) then
      raise exception 'join.error.ended' using errcode = 'P0001';
    end if;
    raise exception 'join.error.notFound' using errcode = 'P0001';
  end if;

  select * into v_me from public.room_players where room_id = v_room.id and user_id = p_user_id;
  if found and v_me.status = 'active' then
    v_rejoined := true;
    update public.room_players set last_seen_at = now() where id = v_me.id;
  else
    if (select count(*) from public.room_players where room_id = v_room.id and status = 'active') >= 12 then
      raise exception 'join.error.full' using errcode = 'P0001';
    end if;
    if v_me.id is not null then
      -- A removed player may come back only once the room has started a later game.
      if v_me.status = 'removed' and not exists (
        select 1 from public.games g where g.room_id = v_room.id and g.started_at > v_me.removed_at
      ) then
        raise exception 'state.removed.title' using errcode = 'P0001';
      end if;
      begin
        update public.room_players
        set status = 'active', left_at = null, removed_at = null, last_seen_at = now()
        where id = v_me.id returning * into v_me;
      exception when unique_violation then
        raise exception 'setup.player.nameTaken' using errcode = 'P0001';
      end;
      v_rejoined := true;
    else
      v_me := internal.insert_player(v_room.id, p_user_id, p_nickname, p_nickname_key, p_avatar);
    end if;
    v_version := internal.touch(v_room.id);
    perform internal.log(v_room.id, case when v_rejoined then 'player.rejoined' else 'player.joined' end,
      jsonb_build_object('nickname', v_me.nickname, 'avatar', v_me.avatar), v_version, p_player_id => v_me.id);
    perform internal.broadcast(v_room.id, 'room.changed', jsonb_build_object('stateVersion', v_version));
  end if;

  return jsonb_build_object(
    'roomId', v_room.id,
    'code', v_room.code,
    'playerId', v_me.id,
    'rejoined', v_rejoined,
    'roomStatus', v_room.status,
    'serverNow', internal.ms(now()),
    'game', case when v_room.status = 'playing' then (
      select jsonb_build_object(
        'id', g.id,
        'inGame', exists (select 1 from public.game_players gp where gp.game_id = g.id and gp.player_id = v_me.id),
        'rounds', (select jsonb_agg(jsonb_build_object('roundNo', r.round_no, 'introAt', internal.ms(r.intro_at))
                                    order by r.round_no)
                   from public.rounds r where r.game_id = g.id))
      from public.games g where g.id = v_room.current_game_id) end
  );
end
$$;

-- Make a late joiner a game player from p_first_round_no (from the engine's firstEligibleRound).
-- Rechecks that the round's intro hasn't started: nobody lands inside a running timer.
create function public.add_late_player(
  p_game_id uuid, p_player_id uuid, p_first_round_no int, p_rank int
) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_game public.games;
  v_version bigint;
begin
  select * into v_game from public.games where id = p_game_id for update;
  if not found or v_game.status <> 'playing' then
    raise exception 'state.late.nextGame' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.room_players where id = p_player_id and room_id = v_game.room_id and status = 'active') then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.rounds where game_id = p_game_id and round_no = p_first_round_no
      and (intro_at is null or intro_at > now())
  ) then
    raise exception 'state.late.nextGame' using errcode = 'P0001';
  end if;

  insert into public.game_players (game_id, player_id, first_round_no, rank)
  values (p_game_id, p_player_id, p_first_round_no, p_rank)
  on conflict (game_id, player_id) do nothing;
  if not found then return; end if;

  v_version := internal.touch(v_game.room_id);
  perform internal.log(v_game.room_id, 'game.late_joined', jsonb_build_object('firstRoundNo', p_first_round_no),
    v_version, p_game_id => p_game_id, p_player_id => p_player_id);
  perform internal.broadcast(v_game.room_id, 'room.changed', jsonb_build_object('stateVersion', v_version));
end
$$;

-- The host passes to the active, connected player who joined earliest; failing that, any active
-- player. Returns the new host, or null if nobody else is there.
create function internal.next_host(p_room_id uuid, p_except uuid) returns uuid
language sql stable set search_path = ''
as $$
  select rp.id from public.room_players rp
  where rp.room_id = p_room_id and rp.status = 'active' and rp.id <> p_except
  order by internal.connected(rp) desc, rp.joined_at
  limit 1
$$;

create function public.leave_room(p_user_id uuid, p_room_id uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_room public.rooms;
  v_me public.room_players;
  v_new_host uuid;
  v_version bigint;
begin
  select * into v_room from public.rooms where id = p_room_id for update;
  select * into v_me from public.room_players
  where room_id = p_room_id and user_id = p_user_id and status = 'active';
  if v_room.id is null or v_me.id is null then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  update public.room_players set status = 'left', left_at = now() where id = v_me.id;
  v_version := internal.touch(p_room_id);
  perform internal.log(p_room_id, 'player.left', '{}', v_version, p_player_id => v_me.id);

  if v_room.host_player_id = v_me.id then
    v_new_host := internal.next_host(p_room_id, v_me.id);
    if v_new_host is not null then
      update public.rooms set host_player_id = v_new_host where id = p_room_id;
      perform internal.log(p_room_id, 'host.changed',
        jsonb_build_object('from', v_me.id, 'to', v_new_host, 'reason', 'left'), v_version);
    end if;
  end if;
  perform internal.broadcast(p_room_id, 'room.changed', jsonb_build_object('stateVersion', v_version));
end
$$;

-- The caller's active row, if they are the room's host.
create function internal.host(p_room_id uuid, p_user_id uuid) returns public.room_players
language sql stable set search_path = ''
as $$
  select rp.* from public.room_players rp join public.rooms r on r.host_player_id = rp.id
  where r.id = p_room_id and rp.user_id = p_user_id and rp.status = 'active'
$$;

create function public.update_settings(p_user_id uuid, p_room_id uuid, p_settings jsonb) returns bigint
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_room public.rooms;
  v_version bigint;
begin
  select * into v_room from public.rooms where id = p_room_id for update;
  if (internal.host(p_room_id, p_user_id)).id is null then
    raise exception 'not_host' using errcode = '42501';
  end if;
  if v_room.status not in ('lobby', 'results') then
    raise exception 'settings_locked' using errcode = 'P0001';
  end if;
  update public.rooms set settings = p_settings where id = p_room_id;
  v_version := internal.touch(p_room_id);
  perform internal.log(p_room_id, 'settings.changed',
    jsonb_build_object('old', v_room.settings, 'new', p_settings), v_version);
  perform internal.broadcast(p_room_id, 'room.changed', jsonb_build_object('stateVersion', v_version));
  return v_version;
end
$$;

-- Host only, never themselves. The removed player can't come back until a later game starts.
create function public.remove_player(p_user_id uuid, p_room_id uuid, p_player_id uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_host public.room_players;
  v_version bigint;
begin
  perform 1 from public.rooms where id = p_room_id for update;
  v_host := internal.host(p_room_id, p_user_id);
  if v_host.id is null then
    raise exception 'not_host' using errcode = '42501';
  end if;
  if p_player_id = v_host.id then
    raise exception 'cannot_remove_self' using errcode = 'P0001';
  end if;
  update public.room_players set status = 'removed', removed_at = now()
  where id = p_player_id and room_id = p_room_id and status in ('active', 'left');
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  v_version := internal.touch(p_room_id);
  perform internal.log(p_room_id, 'player.removed', jsonb_build_object('by', v_host.id), v_version,
    p_player_id => p_player_id);
  perform internal.broadcast(p_room_id, 'player.removed',
    jsonb_build_object('playerId', p_player_id, 'stateVersion', v_version));
end
$$;

-- Called by a member whose Presence has shown the host gone for 30 s. Transfers only if the
-- server's own heartbeat agrees (last seen > 45 s ago), so Presence can't be used to steal it.
create function public.transfer_host_if_absent(p_user_id uuid, p_room_id uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_room public.rooms;
  v_host public.room_players;
  v_new_host uuid;
  v_version bigint;
begin
  select * into v_room from public.rooms where id = p_room_id for update;
  if not exists (select 1 from public.room_players
                 where room_id = p_room_id and user_id = p_user_id and status = 'active') then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  select * into v_host from public.room_players where id = v_room.host_player_id;
  if internal.connected(v_host) then
    return false;
  end if;
  v_new_host := (select rp.id from public.room_players rp
                 where rp.room_id = p_room_id and rp.id <> v_host.id and internal.connected(rp)
                 order by rp.joined_at limit 1);
  if v_new_host is null then
    return false;
  end if;
  update public.rooms set host_player_id = v_new_host where id = p_room_id;
  v_version := internal.touch(p_room_id);
  perform internal.log(p_room_id, 'host.changed',
    jsonb_build_object('from', v_host.id, 'to', v_new_host, 'reason', 'absent'), v_version);
  perform internal.broadcast(p_room_id, 'room.changed', jsonb_build_object('stateVersion', v_version));
  return true;
end
$$;

-- "I want a rematch": the Phase 1 success metric (strategy §10). Game players, in results.
create function public.vote_rematch(p_user_id uuid, p_room_id uuid) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_room public.rooms;
  v_me uuid;
  v_votes int;
  v_version bigint;
begin
  select * into v_room from public.rooms where id = p_room_id for update;
  if v_room.status is distinct from 'results' then
    raise exception 'not_in_results' using errcode = 'P0001';
  end if;
  select gp.player_id into v_me from public.game_players gp
  join public.room_players rp on rp.id = gp.player_id
  where gp.game_id = v_room.current_game_id and rp.user_id = p_user_id and rp.status = 'active';
  if v_me is null then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  insert into public.rematch_votes (game_id, player_id) values (v_room.current_game_id, v_me)
  on conflict do nothing;
  v_votes := (select count(*) from public.rematch_votes where game_id = v_room.current_game_id);
  if found then
    v_version := internal.touch(p_room_id);
    perform internal.log(p_room_id, 'rematch.voted', '{}', v_version,
      p_game_id => v_room.current_game_id, p_player_id => v_me);
    perform internal.broadcast(p_room_id, 'rematch.voted',
      jsonb_build_object('playerId', v_me, 'votes', v_votes, 'stateVersion', v_version));
  end if;
  return v_votes;
end
$$;

grant execute on function
  public.hit_rate_limit(text, int, int),
  public.create_room(uuid, jsonb, text, text, jsonb),
  public.join_room(uuid, text, text, text, jsonb),
  public.add_late_player(uuid, uuid, int, int),
  public.leave_room(uuid, uuid),
  public.update_settings(uuid, uuid, jsonb),
  public.remove_player(uuid, uuid, uuid),
  public.transfer_host_if_absent(uuid, uuid),
  public.vote_rematch(uuid, uuid)
to service_role;
