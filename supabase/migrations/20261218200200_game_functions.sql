-- Phase 1 · milestone 1.2b: game write functions (docs/tech/05#commands, #why-the-close-is-safe).
-- Server only. The engine decides plans, scores, ranks, moments and awards; these functions check
-- who may act and when, then store the engine's output in one transaction with its event and
-- broadcast (ADR-0004). No scoring happens here.

-- What the engine needs to plan a game: settings, connected players in join order, and every
-- matching approved question with the last time anyone in the room saw it.
create function public.load_game_start(p_user_id uuid, p_room_id uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_room public.rooms;
  v_players uuid[];
begin
  select * into v_room from public.rooms where id = p_room_id;
  if (internal.host(p_room_id, p_user_id)).id is null then
    raise exception 'not_host' using errcode = '42501';
  end if;
  if v_room.status not in ('lobby', 'results') then
    raise exception 'already_running' using errcode = 'P0001';
  end if;
  v_players := array(select rp.id from public.room_players rp
                     where rp.room_id = p_room_id and internal.connected(rp) order by rp.joined_at);

  return jsonb_build_object(
    'settings', v_room.settings,
    'players', to_jsonb(v_players),
    'candidates', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', q.id, 'categoryId', q.category_id, 'difficulty', q.difficulty_declared,
               'ageRating', q.age_rating, 'lastSeenAt', internal.ms(seen.last_seen_at)) order by q.ref)
      from public.questions q
      left join lateral (
        select max(r.intro_at) as last_seen_at
        from public.rounds r
        join public.game_players gp on gp.game_id = r.game_id
        join public.room_players rp on rp.id = gp.player_id
        where r.question_id = q.id and r.status <> 'pending' and gp.first_round_no <= r.round_no
          and rp.user_id in (select me.user_id from public.room_players me where me.id = any(v_players))
      ) seen on true
      where q.status = 'approved'
        and q.category_id in (select jsonb_array_elements_text(v_room.settings -> 'categories'))
    ), '[]'::jsonb)
  );
end
$$;

-- Store the engine's plan and schedule round 1 from the database's own clock.
-- p_plan: { rulesetId, rulesetVersion, pacing, answerGraceMs, seed, introMs,
--           rounds: [{ roundNo, questionId, optionOrder }], players: [playerId] }
create function public.start_game(p_user_id uuid, p_room_id uuid, p_plan jsonb) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_room public.rooms;
  v_game public.games;
  v_players uuid[] := array(select jsonb_array_elements_text(p_plan -> 'players')::uuid);
  v_time_limit_ms int;
  v_intro_ms int := (p_plan ->> 'introMs')::int;
  v_rounds int := jsonb_array_length(p_plan -> 'rounds');
  v_prev public.games;
  v_votes int := 0;
  v_version bigint;
begin
  select * into v_room from public.rooms where id = p_room_id for update;
  if (internal.host(p_room_id, p_user_id)).id is null then
    raise exception 'not_host' using errcode = '42501';
  end if;
  if v_room.status not in ('lobby', 'results') then
    raise exception 'already_running' using errcode = 'P0001';
  end if;
  -- Every planned player is connected now, and there are at least two of them.
  if cardinality(v_players) < 2 or exists (
    select 1 from unnest(v_players) p(id)
    where not exists (select 1 from public.room_players rp
                      where rp.id = p.id and rp.room_id = p_room_id and internal.connected(rp))
  ) then
    raise exception 'lobby.needPlayers' using errcode = 'P0001';
  end if;
  if v_rounds <> (v_room.settings ->> 'questionCount')::int then
    raise exception 'plan_mismatch' using errcode = '22023';
  end if;
  v_time_limit_ms := (v_room.settings ->> 'timeLimitMs')::int;

  select * into v_prev from public.games where id = v_room.current_game_id;
  if v_prev.id is not null then
    v_votes := (select count(*) from public.rematch_votes where game_id = v_prev.id);
  end if;

  insert into public.games (room_id, seq, ruleset_id, ruleset_version, settings, pacing,
                            answer_grace_ms, seed, question_count)
  values (p_room_id, coalesce(v_prev.seq, 0) + 1, p_plan ->> 'rulesetId', (p_plan ->> 'rulesetVersion')::int,
          v_room.settings, p_plan -> 'pacing', (p_plan ->> 'answerGraceMs')::int, (p_plan ->> 'seed')::bigint,
          v_rounds)
  returning * into v_game;

  insert into public.game_players (game_id, player_id)
  select v_game.id, p.id from unnest(v_players) p(id);

  insert into public.rounds (game_id, round_no, question_id, option_order, time_limit_ms)
  select v_game.id, (r ->> 'roundNo')::int, (r ->> 'questionId')::uuid,
         array(select jsonb_array_elements_text(r -> 'optionOrder')::smallint), v_time_limit_ms
  from jsonb_array_elements(p_plan -> 'rounds') r;
  if exists (select 1 from public.rounds r join public.questions q on q.id = r.question_id
             where r.game_id = v_game.id and q.status <> 'approved')
     or (select max(round_no) from public.rounds where game_id = v_game.id) <> v_rounds then
    raise exception 'plan_mismatch' using errcode = '22023';
  end if;

  update public.rounds
  set status = 'scheduled', intro_at = now(),
      revealed_at = now() + make_interval(secs => v_intro_ms / 1000.0),
      ends_at = now() + make_interval(secs => (v_intro_ms + v_time_limit_ms) / 1000.0)
  where game_id = v_game.id and round_no = 1;

  update public.rooms set status = 'playing', current_game_id = v_game.id where id = p_room_id;
  v_version := internal.touch(p_room_id);
  if v_prev.id is not null then
    perform internal.log(p_room_id, 'rematch.started',
      jsonb_build_object('votes', v_votes, 'players', cardinality(v_players)), v_version, p_game_id => v_game.id);
  end if;
  perform internal.log(p_room_id, 'game.started', jsonb_build_object(
      'seq', v_game.seq, 'ruleset', v_game.ruleset_id || '@v' || v_game.ruleset_version,
      'settings', v_game.settings, 'players', to_jsonb(v_players), 'seed', v_game.seed),
    v_version, p_game_id => v_game.id);
  perform internal.broadcast(p_room_id, 'game.started', jsonb_build_object('stateVersion', v_version));
  return jsonb_build_object('gameId', v_game.id, 'stateVersion', v_version);
end
$$;

-- Accept one answer. Reads the round `for share`, so it never interleaves with a close.
-- Returns whether every eligible player has now answered (the caller then closes the round).
create function public.submit_answer(p_user_id uuid, p_round_id uuid, p_choice int) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_round public.rounds;
  v_game public.games;
  v_player uuid;
  v_answered int;
  v_eligible int;
begin
  select * into v_round from public.rounds where id = p_round_id for share;
  if not found then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  select * into v_game from public.games where id = v_round.game_id;
  select gp.player_id into v_player from public.game_players gp
  join public.room_players rp on rp.id = gp.player_id
  where gp.game_id = v_round.game_id and rp.user_id = p_user_id and rp.status = 'active'
    and gp.first_round_no <= v_round.round_no;
  if v_player is null then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  if p_choice is null or p_choice not between 0 and 3 then
    raise exception 'invalid_choice' using errcode = '22023';
  end if;
  if v_round.status <> 'scheduled' or now() < v_round.revealed_at
     or now() > v_round.ends_at + make_interval(secs => v_game.answer_grace_ms / 1000.0) then
    raise exception 'question.tooLate' using errcode = 'P0001';
  end if;

  begin
    insert into public.answers (round_id, player_id, choice) values (p_round_id, v_player, p_choice);
  exception when unique_violation then
    raise exception 'already_answered' using errcode = 'P0001';
  end;
  -- Answering counts as being seen.
  update public.room_players set last_seen_at = now() where id = v_player;

  v_answered := (select count(*) from public.answers where round_id = p_round_id);
  v_eligible := (select count(*) from internal.eligible_players(v_round));
  perform internal.broadcast(v_game.room_id, 'round.answered',
    jsonb_build_object('roundId', p_round_id, 'answered', v_answered, 'eligible', v_eligible));
  return jsonb_build_object('answered', v_answered, 'eligible', v_eligible,
                            'allAnswered', internal.all_answered(v_round));
end
$$;

-- Everything the engine needs to close a round, and whether it may close yet.
create function public.load_round_for_close(p_user_id uuid, p_round_id uuid) returns jsonb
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

-- Store the engine's closeRound outcome. Idempotent: a closed round is a no-op ('closed').
-- Refuses an early close ('too_early') and an answer set that changed since the engine read it
-- ('stale': the caller loads and scores again).
-- p_outcome: engine RoundOutcome { results, players, summary, next, schedule }.
create function public.apply_round_result(
  p_user_id uuid, p_round_id uuid, p_answer_count int, p_latest_received_at bigint, p_outcome jsonb
) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_round public.rounds;
  v_game public.games;
  v_next public.rounds;
  v_summary jsonb;
  v_version bigint;
  v_result jsonb;
  v_finished boolean := p_outcome -> 'next' ->> 'kind' = 'finish';
begin
  select * into v_round from public.rounds where id = p_round_id for update;
  if not found then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  select * into v_game from public.games where id = v_round.game_id for update;
  if not exists (select 1 from public.room_players rp
                 where rp.room_id = v_game.room_id and rp.user_id = p_user_id and rp.status in ('active', 'left')) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  if v_round.status = 'closed' or v_game.status <> 'playing' then
    return jsonb_build_object('status', 'closed');
  end if;
  if v_round.status <> 'scheduled' or not (
       now() > v_round.ends_at + make_interval(secs => v_game.answer_grace_ms / 1000.0)
       or internal.all_answered(v_round)) then
    return jsonb_build_object('status', 'too_early');
  end if;
  if (select count(*) from public.answers where round_id = p_round_id) <> p_answer_count
     or (select internal.ms(max(received_at)) from public.answers where round_id = p_round_id)
        is distinct from p_latest_received_at then
    return jsonb_build_object('status', 'stale');
  end if;

  -- Each answer's result
  update public.answers a set
    correct = (r ->> 'outcome') = 'correct',
    t_ms = (r ->> 'tMs')::int,
    speed_points = (r ->> 'speedPoints')::smallint,
    streak_points = (r ->> 'streakPoints')::smallint,
    points = (r ->> 'points')::smallint
  from jsonb_array_elements(p_outcome -> 'results') r
  where a.round_id = p_round_id and a.player_id = (r ->> 'playerId')::uuid;

  -- Every game player's standing
  update public.game_players gp set
    score = (p ->> 'score')::int,
    streak = (p ->> 'streak')::smallint,
    best_streak = (p ->> 'bestStreak')::smallint,
    correct_count = (p ->> 'correctCount')::smallint,
    correct_t_ms = (p ->> 'correctTMs')::int,
    rank = (p ->> 'rank')::smallint,
    prev_rank = (p ->> 'prevRank')::smallint,
    halftime_rank = (p ->> 'halftimeRank')::smallint
  from jsonb_array_elements(p_outcome -> 'players') p
  where gp.game_id = v_game.id and gp.player_id = (p ->> 'playerId')::uuid;

  v_summary := (p_outcome -> 'summary') || jsonb_build_object('players', coalesce((
    select jsonb_agg(jsonb_build_object(
             'playerId', r -> 'playerId', 'correct', (r ->> 'outcome') = 'correct', 'points', r -> 'points',
             'speedPoints', r -> 'speedPoints', 'streakPoints', r -> 'streakPoints', 'streak', r -> 'streak'))
    from jsonb_array_elements(p_outcome -> 'results') r), '[]'::jsonb));
  update public.rounds set status = 'closed', closed_at = now(), correct_choice = internal.correct_slot(v_round),
    summary = v_summary
  where id = p_round_id returning * into v_round;

  if v_finished then
    update public.games set status = 'finished', finished_at = now(), awards = p_outcome -> 'next' -> 'awards'
    where id = v_game.id;
    update public.rooms set status = 'results' where id = v_game.room_id;
  else
    update public.rounds set status = 'scheduled',
      intro_at = now() + make_interval(secs => (p_outcome -> 'schedule' ->> 'introDelayMs')::int / 1000.0),
      revealed_at = now() + make_interval(secs => ((p_outcome -> 'schedule' ->> 'introDelayMs')::int
                                                   + (p_outcome -> 'schedule' ->> 'introMs')::int) / 1000.0),
      ends_at = now() + make_interval(secs => ((p_outcome -> 'schedule' ->> 'introDelayMs')::int
                                               + (p_outcome -> 'schedule' ->> 'introMs')::int
                                               + time_limit_ms) / 1000.0)
    where game_id = v_game.id and round_no = (p_outcome -> 'next' ->> 'roundNo')::int and status = 'pending'
    returning * into v_next;
    if v_next.id is null then
      raise exception 'plan_mismatch' using errcode = '22023';
    end if;
  end if;

  v_version := internal.touch(v_game.room_id);
  perform internal.log(v_game.room_id, 'round.closed', jsonb_build_object(
      'results', p_outcome -> 'results', 'standings', internal.standings_json(v_game.id),
      'moment', p_outcome -> 'summary' -> 'moment'),
    v_version, p_game_id => v_game.id, p_round_id => p_round_id);
  if v_finished then
    perform internal.log(v_game.room_id, 'game.finished', jsonb_build_object(
        'standings', internal.standings_json(v_game.id), 'awards', p_outcome -> 'next' -> 'awards',
        'durationS', extract(epoch from now() - v_game.started_at)::int),
      v_version, p_game_id => v_game.id);
  end if;

  v_result := internal.round_result_json(v_round);
  perform internal.broadcast(v_game.room_id, 'round.closed', jsonb_build_object(
    'stateVersion', v_version, 'closedAt', internal.ms(v_round.closed_at), 'result', v_result,
    'standings', internal.standings_json(v_game.id)));
  return jsonb_build_object('status', 'applied', 'stateVersion', v_version);
end
$$;

grant execute on function
  public.load_game_start(uuid, uuid),
  public.start_game(uuid, uuid, jsonb),
  public.submit_answer(uuid, uuid, int),
  public.load_round_for_close(uuid, uuid),
  public.apply_round_result(uuid, uuid, int, bigint, jsonb)
to service_role;
