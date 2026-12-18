-- Phase 1 · milestone 1.2a: the only functions players call directly (docs/tech/06#functions).
-- Each is security definer with an empty search_path, checks membership inside, and never returns
-- the answer key of an open round.

-- Connected = active and seen by a heartbeat in the last 45 s (docs/tech/05#who-plays-a-round).
create function internal.connected(p public.room_players) returns boolean
language sql stable set search_path = ''
as $$ select p.status = 'active' and p.last_seen_at > now() - interval '45 seconds' $$;

-- The caller's membership row: active, or left and able to come back. Removed players get none.
create function internal.member(p_room_id uuid) returns public.room_players
language sql stable security definer set search_path = ''
as $$
  select rp.* from public.room_players rp
  where rp.room_id = p_room_id and rp.user_id = auth.uid() and rp.status in ('active', 'left')
$$;

-- Used by the Realtime policies. Takes the room id as text, so a malformed topic is a plain "no".
create function public.is_room_member(p_room_id text) returns boolean
language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_room_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return (internal.member(p_room_id::uuid)).id is not null;
end
$$;

-- The question of a round, in display order. Only call once now() ≥ revealed_at. Never the key.
create function internal.question_json(r public.rounds) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'text', q.text,
    'options', (select jsonb_agg(q.options[o + 1] order by i)
                from unnest(r.option_order) with ordinality as t(o, i)),
    'categoryId', q.category_id,
    'difficulty', q.difficulty_declared
  )
  from public.questions q where q.id = r.question_id
$$;

-- Everything a screen renders from: contracts RoomSnapshot (docs/tech/05#contracts).
-- A room that doesn't exist and a room you're not in give the same error, so codes can't be probed.
create function public.get_room_snapshot(p_code text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_now    timestamptz := now();
  v_room   public.rooms;
  v_me     public.room_players;
  v_game   public.games;
  v_round  public.rounds;
  v_closed public.rounds;
  v_mine   public.game_players;
  v_next   public.rounds;
  v_game_json jsonb;
begin
  select * into v_room from public.rooms where code = upper(p_code) and status <> 'closed';
  if found then
    v_me := internal.member(v_room.id);
  end if;
  if v_me.id is null then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  if v_room.current_game_id is not null then
    select * into v_game from public.games where id = v_room.current_game_id;
    select * into v_mine from public.game_players where game_id = v_game.id and player_id = v_me.id;

    -- the current round: the latest that has been scheduled
    select * into v_round from public.rounds
    where game_id = v_game.id and status <> 'pending' order by round_no desc limit 1;
    -- the latest result
    select * into v_closed from public.rounds
    where game_id = v_game.id and status = 'closed' order by round_no desc limit 1;
    if v_closed.id is not null then
      select * into v_next from public.rounds
      where game_id = v_game.id and round_no = v_closed.round_no + 1 and status <> 'pending';
    end if;

    v_game_json := jsonb_build_object(
      'id', v_game.id,
      'seq', v_game.seq,
      'questionCount', v_game.question_count,
      'pacing', v_game.pacing,
      'status', v_game.status,
      'round', case when v_round.id is null then null else jsonb_build_object(
        'id', v_round.id,
        'no', v_round.round_no,
        'introAt', internal.ms(v_round.intro_at),
        'revealedAt', internal.ms(v_round.revealed_at),
        'endsAt', internal.ms(v_round.ends_at),
        'closedAt', internal.ms(v_round.closed_at),
        'timeLimitMs', v_round.time_limit_ms,
        'question', case when v_now >= v_round.revealed_at then internal.question_json(v_round) end,
        'answered', (select count(*) from public.answers a where a.round_id = v_round.id),
        'eligible', (select count(*) from public.game_players gp
                     join public.room_players rp on rp.id = gp.player_id
                     where gp.game_id = v_game.id and gp.first_round_no <= v_round.round_no
                       and internal.connected(rp)),
        'myChoice', (select a.choice from public.answers a
                     where a.round_id = v_round.id and a.player_id = v_me.id)
      ) end,
      'result', case when v_closed.id is null then null else jsonb_build_object(
        'roundId', v_closed.id,
        'no', v_closed.round_no,
        'correctChoice', v_closed.correct_choice,
        'explanation', (select q.explanation from public.questions q where q.id = v_closed.question_id),
        'counts', v_closed.summary -> 'counts',
        'gotIt', v_closed.summary -> 'gotIt',
        'players', v_closed.summary -> 'players',
        'moment', v_closed.summary -> 'moment',
        'next', case
          when v_next.id is not null then jsonb_build_object('introAt', internal.ms(v_next.intro_at))
          when v_game.finished_at is not null then jsonb_build_object('finishedAt', internal.ms(v_game.finished_at))
        end
      ) end,
      'standings', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'playerId', gp.player_id, 'rank', gp.rank, 'prevRank', gp.prev_rank,
                 'score', gp.score, 'streak', gp.streak)
               order by gp.rank, rp.joined_at)
        from public.game_players gp join public.room_players rp on rp.id = gp.player_id
        where gp.game_id = v_game.id), '[]'::jsonb),
      'final', case when v_game.status = 'finished' then jsonb_build_object('awards', v_game.awards) end,
      'rematchVotes', coalesce((
        select jsonb_agg(rv.player_id order by rv.voted_at)
        from public.rematch_votes rv where rv.game_id = v_game.id), '[]'::jsonb)
    );
  end if;

  return jsonb_build_object(
    'v', 1,
    'stateVersion', v_room.state_version,
    'serverNow', internal.ms(v_now),
    'room', jsonb_build_object(
      'id', v_room.id,
      'code', v_room.code,
      'status', v_room.status,
      'hostPlayerId', v_room.host_player_id,
      'settings', v_room.settings
    ),
    'me', jsonb_build_object(
      'playerId', v_me.id,
      'isHost', v_me.id = v_room.host_player_id,
      'inGame', v_mine.player_id is not null,
      'firstRoundNo', v_mine.first_round_no
    ),
    'players', (
      select jsonb_agg(jsonb_build_object(
               'id', rp.id, 'nickname', rp.nickname, 'avatar', rp.avatar,
               'status', rp.status, 'connected', internal.connected(rp))
             order by rp.joined_at)
      from public.room_players rp where rp.room_id = v_room.id
    ),
    'game', v_game_json
  );
end
$$;

-- A round's question, once it has appeared (docs/tech/05#question-delivery). Before that, how long
-- to wait. Game players only. Never the key: that arrives with the close.
create function public.get_round_question(p_round_id uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_now   timestamptz := now();
  v_round public.rounds;
  v_game  public.games;
  v_me    public.room_players;
begin
  select * into v_round from public.rounds where id = p_round_id;
  if found then
    select * into v_game from public.games where id = v_round.game_id;
    v_me := internal.member(v_game.room_id);
  end if;
  if v_me.id is null or not exists (
    select 1 from public.game_players gp where gp.game_id = v_game.id and gp.player_id = v_me.id
  ) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  if v_round.revealed_at is null or v_now < v_round.revealed_at then
    return jsonb_build_object(
      'serverNow', internal.ms(v_now),
      'retryAfterMs', case when v_round.revealed_at is null then 1000
                           else internal.ms(v_round.revealed_at) - internal.ms(v_now) end
    );
  end if;
  return jsonb_build_object('serverNow', internal.ms(v_now), 'question', internal.question_json(v_round));
end
$$;

-- "I'm still here", every 15 s while the page is visible. Updates only the caller's own row, and
-- deliberately not the room's activity time: an open tab alone shouldn't keep a room alive.
create function public.heartbeat(p_room_id uuid) returns bigint
language plpgsql volatile security definer set search_path = ''
as $$
begin
  update public.room_players set last_seen_at = now()
  where room_id = p_room_id and user_id = auth.uid() and status = 'active';
  if not found then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  return internal.ms(now());
end
$$;

-- Players (anonymous users sign in as authenticated) may call exactly these four.
grant execute on function public.is_room_member(text)       to authenticated;
grant execute on function public.get_room_snapshot(text)    to authenticated;
grant execute on function public.get_round_question(uuid)   to authenticated;
grant execute on function public.heartbeat(uuid)            to authenticated;
