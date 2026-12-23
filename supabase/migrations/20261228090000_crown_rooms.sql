-- Crown matches in the room (ADR-0033, design guide §20, C8 and C9). The room snapshot says when
-- a room plays for a crew's crown: the crew's name, which players hold a seat in it, who holds the
-- crown, and whether the current game counts for it. Phones show the lobby strip, the crown on the
-- holder's card, "Guest" tags and, after the podium, the crown moment from this.
-- Design: docs/tech/04-data-model.md#crews-and-the-traveling-crown.

create function internal.crown_room_json(p_room public.rooms, p_game public.games) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'crewName', cr.name,
    -- Room players with an active seat in the crew. A seat taken after the game started never
    -- counts for that game (internal.crown_players); the phone shows the late note from firstRoundNo.
    'members', coalesce((
      select jsonb_agg(rp.id order by rp.joined_at)
      from public.room_players rp
      join public.crew_members m on m.crew_id = cr.id and m.user_id = rp.user_id and m.status = 'active'
      where rp.room_id = p_room.id), '[]'::jsonb),
    'holderPlayerId', (
      select rp.id from public.crowns c
      join public.crew_members m on m.id = c.holder_id
      join public.room_players rp on rp.room_id = p_room.id and rp.user_id = m.user_id
      where c.crew_id = cr.id
      order by rp.joined_at limit 1),
    -- The current game plays for the crown (a rematch past the day's limit doesn't). Before the
    -- first game, the room's next game counts: opening the room checked the day's limit.
    'counts', case when p_game.id is null then true else p_game.crew_id is not null end)
  from public.crews cr where cr.id = p_room.crew_id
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
         internal.crown_room_json(v_room, v_game)) else '{}'::jsonb end,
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
