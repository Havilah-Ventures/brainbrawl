-- Build 1 · classic@v2 (ADR-0034): the host's Next, and each game's own pace in round closing.
-- The pace a game plays at is already stored in games.pacing at start; closing a round now
-- returns it, so the engine schedules the next round from the game's pace, not the ruleset's.
-- Next moves the next round's times earlier; phones derive every beat from those times, so
-- nothing else changes on a phone (docs/tech/05#timeline).

-- ── Closing reads the game's pace ────────────────────────────────────────────
create or replace function public.load_round_for_close(p_user_id uuid, p_round_id uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_round public.rounds;
  v_game public.games;
begin
  select * into v_round from public.rounds where id = p_round_id;
  if not found then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  select * into v_game from public.games where id = v_round.game_id;
  if not exists (select 1 from public.room_players rp
                 where rp.room_id = v_game.room_id and rp.user_id = p_user_id and rp.status in ('active', 'left')) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'status', v_round.status,
    'closable', v_round.status = 'scheduled' and (
      now() > v_round.ends_at + make_interval(secs => v_game.answer_grace_ms / 1000.0)
      or internal.all_answered(v_round)),
    'rulesetId', v_game.ruleset_id,
    'rulesetVersion', v_game.ruleset_version,
    'pacing', v_game.pacing,
    'questionCount', v_game.question_count,
    'round', jsonb_build_object(
      'roundNo', v_round.round_no,
      'revealedAt', internal.ms(v_round.revealed_at),
      'endsAt', internal.ms(v_round.ends_at),
      'timeLimitMs', v_round.time_limit_ms,
      'correctChoice', internal.correct_slot(v_round)),
    'players', (
      select jsonb_agg(jsonb_build_object(
               'playerId', gp.player_id, 'firstRoundNo', gp.first_round_no, 'score', gp.score,
               'streak', gp.streak, 'bestStreak', gp.best_streak, 'correctCount', gp.correct_count,
               'correctTMs', gp.correct_t_ms, 'rank', gp.rank, 'prevRank', gp.prev_rank,
               'halftimeRank', gp.halftime_rank)
             order by rp.joined_at)
      from public.game_players gp join public.room_players rp on rp.id = gp.player_id
      where gp.game_id = v_game.id),
    'answers', coalesce((
      select jsonb_agg(jsonb_build_object('playerId', a.player_id, 'choice', a.choice,
                                          'receivedAt', internal.ms(a.received_at)) order by a.received_at)
      from public.answers a where a.round_id = p_round_id), '[]'::jsonb),
    'eligible', to_jsonb(array(select internal.eligible_players(v_round))),
    'answerCount', (select count(*) from public.answers where round_id = p_round_id),
    'latestReceivedAt', (select internal.ms(max(received_at)) from public.answers where round_id = p_round_id)
  );
end
$$;

-- ── Next ─────────────────────────────────────────────────────────────────────
-- The host moves the room on from a reveal or a leaderboard (in solo, the player, who is the
-- host). From the reveal, the leaderboard shows next for its full length; from the leaderboard,
-- the next question's intro starts now. In solo, the reveal covers the leaderboard's slot, so
-- Next goes straight to the intro. Each screen must have shown for the pace's nextMinMs.
-- Returns { status: 'advanced' | 'too_early' | 'none' }; 'none' when there is nothing to skip
-- (no next round waiting, the last question, or a pace without Next).
create function public.advance_round(p_user_id uuid, p_room_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_room public.rooms;
  v_game public.games;
  v_closed public.rounds;
  v_next public.rounds;
  v_board interval;
  v_min interval;
  v_board_start timestamptz;
  v_intro timestamptz;
  v_shift interval;
  v_version bigint;
begin
  select * into v_room from public.rooms where id = p_room_id for update;
  if (internal.host(p_room_id, p_user_id)).id is null then
    raise exception 'not_host' using errcode = '42501';
  end if;
  select * into v_game from public.games where id = v_room.current_game_id;
  if v_game.id is null or v_game.status <> 'playing' or v_game.pacing ->> 'nextMinMs' is null then
    return jsonb_build_object('status', 'none');
  end if;

  select * into v_closed from public.rounds
  where game_id = v_game.id and status = 'closed' order by round_no desc limit 1;
  select * into v_next from public.rounds
  where game_id = v_game.id and round_no = v_closed.round_no + 1 and status = 'scheduled'
  for update;
  if v_closed.id is null or v_next.id is null or now() >= v_next.intro_at then
    return jsonb_build_object('status', 'none');
  end if;

  v_board := make_interval(secs => (v_game.pacing ->> 'boardMs')::int / 1000.0);
  v_min := make_interval(secs => (v_game.pacing ->> 'nextMinMs')::int / 1000.0);
  v_board_start := v_next.intro_at - v_board;

  if v_room.solo then
    -- Solo: one screen from the close to the next intro.
    if now() < v_closed.closed_at + v_min then
      return jsonb_build_object('status', 'too_early');
    end if;
    v_intro := now();
  elsif now() >= v_board_start then
    -- On the leaderboard: the intro starts now.
    if now() < v_board_start + v_min then
      return jsonb_build_object('status', 'too_early');
    end if;
    v_intro := now();
  else
    -- On the reveal: the leaderboard starts now and runs its full length.
    if now() < v_closed.closed_at + v_min then
      return jsonb_build_object('status', 'too_early');
    end if;
    v_intro := now() + v_board;
  end if;

  v_shift := v_next.intro_at - v_intro;
  update public.rounds
  set intro_at = intro_at - v_shift, revealed_at = revealed_at - v_shift, ends_at = ends_at - v_shift
  where id = v_next.id;

  v_version := internal.touch(p_room_id);
  perform internal.log(p_room_id, 'round.advanced', jsonb_build_object(
      'roundNo', v_closed.round_no, 'savedMs', (extract(epoch from v_shift) * 1000)::int),
    v_version, p_game_id => v_game.id, p_round_id => v_closed.id);
  perform internal.broadcast(p_room_id, 'round.advanced', jsonb_build_object('stateVersion', v_version));
  return jsonb_build_object('status', 'advanced');
end
$$;

revoke all on function public.advance_round(uuid, uuid) from public, anon, authenticated;
grant execute on function public.advance_round(uuid, uuid) to service_role;
