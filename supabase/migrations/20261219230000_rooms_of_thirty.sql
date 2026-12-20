-- ADR-0018: rooms hold up to 30 players (was 12). join_room is otherwise unchanged; the room row
-- is still locked, so the limit holds when two people join at the same moment. Replacing the
-- function keeps its grants.
create or replace function public.join_room(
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
    if (select count(*) from public.room_players where room_id = v_room.id and status = 'active') >= 30 then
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
