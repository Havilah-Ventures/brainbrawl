-- Keep this group? (ADR-0033, design guide §20, C3). A host starts a crew from a quick game's
-- results; every phone in the room is then offered to join it, under the name and avatar it played
-- as. Nobody is added without tapping on their own phone (crew_join with the room).
-- Design: docs/tech/04-data-model.md#crews-and-the-traveling-crown.

-- The offer a room's snapshot carries: the crew's name, its owner's name in the crew, and whether
-- this phone already has a seat.
create function internal.crew_offer_json(p_room public.rooms, p_me public.room_players) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'crewName', cr.name,
    'ownerName', (select m.nickname from public.crew_members m
                  where m.crew_id = cr.id and m.user_id = cr.owner_id and m.status = 'active'),
    'joined', exists (select 1 from public.crew_members m
                      where m.crew_id = cr.id and m.user_id = p_me.user_id and m.status = 'active'))
  from public.crews cr where cr.id = p_room.crew_id
$$;

create or replace function public.crew_create(
  p_user_id uuid, p_name text, p_deadline_days smallint,
  p_nickname text, p_nickname_key text, p_avatar jsonb, p_room_id uuid default null
) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_crew public.crews;
begin
  if not exists (select 1 from public.accounts where user_id = p_user_id) then
    raise exception 'crew.error.account' using errcode = 'P0001';
  end if;
  if public.hit_rate_limit('crew-create:' || p_user_id, 5, 3600) then
    raise exception 'crew.error.tooMany' using errcode = 'P0001';
  end if;
  if p_room_id is not null and (internal.host(p_room_id, p_user_id)).id is null then
    raise exception 'not_host' using errcode = '42501';
  end if;
  for attempt in 1..5 loop
    begin
      insert into public.crews (name, owner_id, invite_code, deadline_days)
      values (p_name, p_user_id, internal.new_crew_code(), coalesce(p_deadline_days, 7))
      returning * into v_crew;
      exit;
    exception when unique_violation then
      if attempt = 5 then raise; end if;
    end;
  end loop;
  insert into public.crowns (crew_id) values (v_crew.id);
  perform internal.insert_member(v_crew.id, p_user_id, p_nickname, p_nickname_key, p_avatar);
  if p_room_id is not null then
    update public.rooms set crew_id = v_crew.id where id = p_room_id and not solo and not crown_match;
    -- Every phone in the room rebuilds its snapshot, and offers to join (C3).
    if found then
      perform internal.broadcast(p_room_id, 'room.changed',
        jsonb_build_object('stateVersion', internal.touch(p_room_id)));
    end if;
  end if;
  perform internal.track_crew('crew_created', p_user_id,
    jsonb_build_object('fromRoom', p_room_id is not null, 'deadlineDays', v_crew.deadline_days));
  return jsonb_build_object('crewId', v_crew.id, 'inviteCode', v_crew.invite_code);
exception when check_violation then
  raise exception 'crew.error.invalid' using errcode = '22023';
end
$$;

create or replace function public.get_room_snapshot(p_code text) returns jsonb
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
    select * into v_round from public.rounds
    where game_id = v_game.id and status <> 'pending' order by round_no desc limit 1;
    select * into v_closed from public.rounds
    where game_id = v_game.id and status = 'closed' order by round_no desc limit 1;

    v_game_json := jsonb_build_object(
      'id', v_game.id,
      'seq', v_game.seq,
      'questionCount', v_game.question_count,
      'categories', v_game.settings -> 'categories',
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
        'eligible', (select count(*) from internal.eligible_players(v_round)),
        'myChoice', (select a.choice from public.answers a
                     where a.round_id = v_round.id and a.player_id = v_me.id)
      ) end,
      'result', case when v_closed.id is not null then internal.round_result_json(v_closed)
        -- A solo reveal shows how the world answered in place of the room's counts (ADR-0031).
        || case when v_room.solo then jsonb_build_object(
             'world', internal.world_counts_all(v_closed.question_id, v_closed.option_order)) else '{}'::jsonb end
      end,
      'standings', internal.standings_json(v_game.id),
      'final', case when v_game.status = 'finished' then jsonb_build_object(
        'awards', v_game.awards,
        -- The rounds this player was shown, for "Was any question wrong or unclear?" (ADR-0030).
        -- Every answer is out by now; a late joiner gets only the rounds they played.
        'questions', coalesce((
          select jsonb_agg(jsonb_build_object('roundId', r.id, 'no', r.round_no, 'text', q.text,
                             'answer', q.options[q.correct_index + 1], 'explanation', q.explanation,
                             'correct', coalesce(a.correct, false))
                           order by r.round_no)
          from public.rounds r join public.questions q on q.id = r.question_id
          left join public.answers a on a.round_id = r.id and a.player_id = v_mine.player_id
          where r.game_id = v_game.id and r.status = 'closed'
            and v_mine.player_id is not null and r.round_no >= v_mine.first_round_no), '[]'::jsonb)
      ) end,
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
      'id', v_room.id, 'code', v_room.code, 'status', v_room.status,
      'hostPlayerId', v_room.host_player_id, 'settings', v_room.settings, 'solo', v_room.solo
    )
    -- A crown room (ADR-0033, design guide §20, C8): only then is the key there, so phones still on
    -- the last release never see it.
    || case when v_room.crown_match and v_room.crew_id is not null then jsonb_build_object('crown',
         internal.crown_room_json(v_room, v_game)) else '{}'::jsonb end
    -- A quick game's room its host made a crew from (C3): only then is the key there.
    || case when v_room.crew_id is not null and not v_room.crown_match then jsonb_build_object('crew',
         internal.crew_offer_json(v_room, v_me)) else '{}'::jsonb end,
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
