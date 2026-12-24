-- ADR-0037, PR B1: the game plays the new rounds of classic@v3, behind the ROUNDS switch. A round
-- has a type (four answers, true or false, closest number, picture or sound) and a multiplier
-- (double points and the Crown Round); a closest-number answer is a number; game players keep
-- the running totals of the new awards. The engine decides every point; the database checks,
-- stores and locks (ADR-0004). Teams come in B2.
--
-- Games on classic@v1 and v2 store and show exactly what they did: every new column defaults to
-- a four-answer round at single points, and every new snapshot key appears only when a round
-- uses it, so phones still on the last release never see one (their schema is strict).

-- ── Rounds ───────────────────────────────────────────────────────────────────
alter table public.rounds
  add column type         text not null default 'choice'
                          check (type in ('choice', 'trueFalse', 'closest', 'picture', 'sound')),
  -- 2 for double points and the Crown Round (classic@v3); a new multiplier is a new migration
  add column multiplier   smallint not null default 1 check (multiplier in (1, 2)),
  -- closest number: the answer, copied when the round closes, so it never reaches a phone before
  add column answer_value numeric;

-- True or false shows True then False, never shuffled; closest number has no options.
alter table public.rounds drop constraint rounds_option_order_check;
alter table public.rounds add constraint rounds_option_order_by_type check (
  case type
    when 'trueFalse' then option_order = '{0,1}'
    when 'closest'   then cardinality(option_order) = 0
    else cardinality(option_order) = 4 and option_order @> array[0, 1, 2, 3]::smallint[]
  end
);
-- A closed round has its key: the right slot, or the answer of a closest number.
alter table public.rounds drop constraint rounds_check1;
alter table public.rounds add constraint rounds_closed_has_key check (
  (status = 'closed') = (closed_at is not null and summary is not null
                         and (correct_choice is not null) <> (type = 'closest')
                         and (answer_value is not null) = (type = 'closest'))
);

-- ── Answers ──────────────────────────────────────────────────────────────────
-- A tap is a slot; a closest-number answer is a number. Exactly one of them.
alter table public.answers alter column choice drop not null;
alter table public.answers
  add column value        numeric,
  -- written when the round closes (engine output), closest number only
  add column distance     numeric,
  add column exact_points smallint,
  add constraint answers_choice_or_value check ((choice is null) <> (value is null));

-- ── Game players: running totals for the new awards (classic@v3) ──────────────────
alter table public.game_players
  add column answered_count   smallint not null default 0,
  add column halftime_score   integer,
  add column fastest_t_ms     integer,
  add column fastest_round_no smallint,
  add column bold_count       smallint not null default 0;

-- ── Starting a game ──────────────────────────────────────────────────────────
-- Each planned round brings its type, multiplier and time limit. The database checks them
-- against the question and the room: the type matches the question and the room allows it,
-- double points only with Surprises on and never in a crown match, and the clock is that of the room,
-- plus the clip for a sound or a little extra for a picture.
create or replace function public.start_game(p_user_id uuid, p_room_id uuid, p_plan jsonb) returns jsonb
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
  v_crew_id uuid;
  v_types text[];
  v_surprises boolean;
begin
  select * into v_room from public.rooms where id = p_room_id for update;
  if (internal.host(p_room_id, p_user_id)).id is null then
    raise exception 'not_host' using errcode = '42501';
  end if;
  if v_room.status not in ('lobby', 'results') then
    raise exception 'already_running' using errcode = 'P0001';
  end if;
  -- Every planned player is connected now: exactly one in a solo room, at least two elsewhere.
  if (case when v_room.solo then cardinality(v_players) <> 1 else cardinality(v_players) < 2 end) or exists (
    select 1 from unnest(v_players) p(id)
    where not exists (select 1 from public.room_players rp
                      where rp.id = p.id and rp.room_id = p_room_id and internal.connected(rp))
  ) then
    raise exception 'lobby.needPlayers' using errcode = 'P0001';
  end if;
  if v_rounds <> (v_room.settings ->> 'questionCount')::int then
    raise exception 'plan_mismatch' using errcode = '22023';
  end if;
  if coalesce((p_plan ->> 'crownMatch')::boolean, false) then
    if not v_room.crown_match or not exists (select 1 from public.crews c
                                             where c.id = v_room.crew_id and c.crowns_on) then
      raise exception 'plan_mismatch' using errcode = '22023';
    end if;
    v_crew_id := v_room.crew_id;
  end if;
  v_time_limit_ms := (v_room.settings ->> 'timeLimitMs')::int;
  v_types := case when v_room.settings ? 'roundTypes'
                  then array(select jsonb_array_elements_text(v_room.settings -> 'roundTypes'))
                  else '{choice}' end;
  v_surprises := coalesce((v_room.settings ->> 'surprises')::boolean, false);

  select * into v_prev from public.games where id = v_room.current_game_id;
  if v_prev.id is not null then
    v_votes := (select count(*) from public.rematch_votes where game_id = v_prev.id);
  end if;

  insert into public.games (room_id, seq, ruleset_id, ruleset_version, settings, pacing,
                            answer_grace_ms, seed, question_count, crew_id)
  values (p_room_id, coalesce(v_prev.seq, 0) + 1, p_plan ->> 'rulesetId', (p_plan ->> 'rulesetVersion')::int,
          v_room.settings, p_plan -> 'pacing', (p_plan ->> 'answerGraceMs')::int, (p_plan ->> 'seed')::bigint,
          v_rounds, v_crew_id)
  returning * into v_game;

  insert into public.game_players (game_id, player_id)
  select v_game.id, p.id from unnest(v_players) p(id);

  insert into public.rounds (game_id, round_no, question_id, option_order, time_limit_ms, type, multiplier)
  select v_game.id, (r ->> 'roundNo')::int, (r ->> 'questionId')::uuid,
         array(select jsonb_array_elements_text(r -> 'optionOrder')::smallint),
         coalesce((r ->> 'timeLimitMs')::int, v_time_limit_ms),
         coalesce(r ->> 'type', 'choice'), coalesce((r ->> 'multiplier')::smallint, 1)
  from jsonb_array_elements(p_plan -> 'rounds') r;
  if exists (select 1 from public.rounds r join public.questions q on q.id = r.question_id
             where r.game_id = v_game.id and (
               q.status <> 'approved' or r.type <> q.type or r.type <> all (v_types)
               or (r.multiplier > 1 and (not v_surprises or v_crew_id is not null))
               or case r.type
                    when 'sound'   then r.time_limit_ms <> v_time_limit_ms + q.clip_ms
                    when 'picture' then r.time_limit_ms not between v_time_limit_ms + 1 and v_time_limit_ms + 10000
                    else r.time_limit_ms <> v_time_limit_ms
                  end))
     or (select max(round_no) from public.rounds where game_id = v_game.id) <> v_rounds then
    raise exception 'plan_mismatch' using errcode = '22023';
  end if;

  update public.rounds
  set status = 'scheduled', intro_at = now(),
      revealed_at = now() + make_interval(secs => v_intro_ms / 1000.0),
      ends_at = now() + make_interval(secs => (v_intro_ms + time_limit_ms) / 1000.0)
  where game_id = v_game.id and round_no = 1;

  update public.rooms set status = 'playing', current_game_id = v_game.id where id = p_room_id;
  v_version := internal.touch(p_room_id);
  if v_prev.id is not null then
    perform internal.log(p_room_id, 'rematch.started',
      jsonb_build_object('votes', v_votes, 'players', cardinality(v_players)), v_version, p_game_id => v_game.id);
  end if;
  perform internal.log(p_room_id, 'game.started', jsonb_build_object(
      'seq', v_game.seq, 'ruleset', v_game.ruleset_id || '@v' || v_game.ruleset_version,
      'settings', v_game.settings, 'players', to_jsonb(v_players), 'seed', v_game.seed,
      'crown', v_crew_id is not null),
    v_version, p_game_id => v_game.id);
  perform internal.broadcast(p_room_id, 'game.started', jsonb_build_object('stateVersion', v_version));
  return jsonb_build_object('gameId', v_game.id, 'stateVersion', v_version);
end
$$;

create or replace function public.load_game_start(p_user_id uuid, p_room_id uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_room public.rooms;
  v_players uuid[];
  v_types text[];
begin
  select * into v_room from public.rooms where id = p_room_id;
  if (internal.host(p_room_id, p_user_id)).id is null then
    raise exception 'not_host' using errcode = '42501';
  end if;
  if v_room.status not in ('lobby', 'results') then
    raise exception 'already_running' using errcode = 'P0001';
  end if;
  v_types := case when v_room.settings ? 'roundTypes'
                  then array(select jsonb_array_elements_text(v_room.settings -> 'roundTypes'))
                  else '{choice}' end;
  v_players := array(select rp.id from public.room_players rp
                     where rp.room_id = p_room_id and internal.connected(rp) order by rp.joined_at);

  return jsonb_build_object(
    'settings', v_room.settings,
    'players', to_jsonb(v_players),
    'candidates', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', q.id, 'categoryId', q.category_id, 'difficulty', q.difficulty_declared,
               'ageRating', q.age_rating, 'regions', to_jsonb(q.regions),
               'lastSeenAt', internal.ms(seen.last_seen_at),
               'answered', coalesce(st.shown, 0), 'correct', coalesce(st.correct, 0))
             || case when q.type = 'choice' then '{}'::jsonb
                     else jsonb_strip_nulls(jsonb_build_object('type', q.type, 'clipMs', q.clip_ms)) end
             order by q.ref)
      from public.questions q
      left join internal.question_totals st on st.question_id = q.id
      left join lateral (
        select max(r.intro_at) as last_seen_at
        from public.rounds r
        join public.game_players gp on gp.game_id = r.game_id
        join public.room_players rp on rp.id = gp.player_id
        where r.question_id = q.id and r.status <> 'pending' and gp.first_round_no <= r.round_no
          and rp.user_id in (select me.user_id from public.room_players me where me.id = any(v_players))
      ) seen on true
      where q.status = 'approved'
        and q.type = any (v_types)
        and q.category_id in (select jsonb_array_elements_text(v_room.settings -> 'categories'))
        and not exists (select 1 from public.daily_questions dq
                        where dq.question_id = q.id and not internal.daily_over(dq.date))
        and not internal.question_held(q.id)
    ), '[]'::jsonb)
  );
end
$$;

-- ── Answering ────────────────────────────────────────────────────────────────
drop function public.submit_answer(uuid, uuid, int);
create function public.submit_answer(
  p_user_id uuid, p_round_id uuid, p_choice int, p_value numeric default null
) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_round public.rounds;
  v_game public.games;
  v_player uuid;
  v_answered int;
  v_eligible int;
  v_decimals smallint;
  v_invalid boolean;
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
  -- A slot among the options of the round, or a number with no more places than the question allows.
  v_decimals := (select q.decimals from public.questions q where q.id = v_round.question_id);
  v_invalid := case v_round.type
       when 'closest'   then p_choice is not null or p_value is null or abs(p_value) >= 1e12
                             or p_value <> round(p_value, v_decimals)
       when 'trueFalse' then p_value is not null or p_choice is null or p_choice not between 0 and 1
       else                  p_value is not null or p_choice is null or p_choice not between 0 and 3
     end;
  if v_invalid is not false then
    raise exception 'invalid_choice' using errcode = '22023';
  end if;
  if v_round.status <> 'scheduled' or now() < v_round.revealed_at
     or now() > v_round.ends_at + make_interval(secs => v_game.answer_grace_ms / 1000.0) then
    raise exception 'question.tooLate' using errcode = 'P0001';
  end if;

  begin
    insert into public.answers (round_id, player_id, choice, value) values (p_round_id, v_player, p_choice, p_value);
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

grant execute on function public.submit_answer(uuid, uuid, int, numeric) to service_role;

-- ── Closing a round ──────────────────────────────────────────────────────────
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
    -- Keys a round does not have are left out, as the engine reads them: a slot to match, or a
    -- closest number to measure against (ADR-0037).
    'round', jsonb_strip_nulls(jsonb_build_object(
      'roundNo', v_round.round_no,
      'revealedAt', internal.ms(v_round.revealed_at),
      'endsAt', internal.ms(v_round.ends_at),
      'timeLimitMs', v_round.time_limit_ms,
      'correctChoice', internal.correct_slot(v_round),
      'type', v_round.type,
      'multiplier', v_round.multiplier,
      'optionCount', case v_round.type when 'trueFalse' then 2 when 'closest' then null else 4 end,
      -- the key, as for correctChoice: only the server calls this function
      'answer', case when v_round.type = 'closest' then
                  (select q.answer_value from public.questions q where q.id = v_round.question_id) end)),
    'nextTimeLimitMs', (select r.time_limit_ms from public.rounds r
                        where r.game_id = v_game.id and r.round_no = v_round.round_no + 1),
    'players', (
      select jsonb_agg(jsonb_build_object(
               'playerId', gp.player_id, 'firstRoundNo', gp.first_round_no, 'score', gp.score,
               'streak', gp.streak, 'bestStreak', gp.best_streak, 'correctCount', gp.correct_count,
               'correctTMs', gp.correct_t_ms, 'rank', gp.rank, 'prevRank', gp.prev_rank,
               'halftimeRank', gp.halftime_rank, 'answeredCount', gp.answered_count,
               'halftimeScore', gp.halftime_score, 'fastestTMs', gp.fastest_t_ms,
               'fastestRoundNo', gp.fastest_round_no, 'boldCount', gp.bold_count)
             order by rp.joined_at)
      from public.game_players gp join public.room_players rp on rp.id = gp.player_id
      where gp.game_id = v_game.id),
    'answers', coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('playerId', a.player_id, 'choice', a.choice,
                         'value', a.value, 'receivedAt', internal.ms(a.received_at))) order by a.received_at)
      from public.answers a where a.round_id = p_round_id), '[]'::jsonb),
    'eligible', to_jsonb(array(select internal.eligible_players(v_round))),
    'answerCount', (select count(*) from public.answers where round_id = p_round_id),
    'latestReceivedAt', (select internal.ms(max(received_at)) from public.answers where round_id = p_round_id)
  );
end
$$;

create or replace function public.apply_round_result(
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
    points = (r ->> 'points')::smallint,
    distance = (r ->> 'distance')::numeric,
    exact_points = (r ->> 'exactPoints')::smallint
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
    halftime_rank = (p ->> 'halftimeRank')::smallint,
    answered_count = coalesce((p ->> 'answeredCount')::smallint, gp.answered_count),
    halftime_score = (p ->> 'halftimeScore')::int,
    fastest_t_ms = (p ->> 'fastestTMs')::int,
    fastest_round_no = (p ->> 'fastestRoundNo')::smallint,
    bold_count = coalesce((p ->> 'boldCount')::smallint, gp.bold_count)
  from jsonb_array_elements(p_outcome -> 'players') p
  where gp.game_id = v_game.id and gp.player_id = (p ->> 'playerId')::uuid;

  v_summary := (p_outcome -> 'summary') || jsonb_build_object('players', coalesce((
    select jsonb_agg(jsonb_build_object(
             'playerId', r -> 'playerId', 'correct', (r ->> 'outcome') = 'correct', 'points', r -> 'points',
             'speedPoints', r -> 'speedPoints', 'streakPoints', r -> 'streakPoints', 'streak', r -> 'streak')
           -- classic@v3 only, and only when there is one: how far a guess was, its exact bonus,
           -- the multiplier of the round
           || jsonb_strip_nulls(jsonb_build_object(
                'distance', r -> 'distance', 'exactPoints', r -> 'exactPoints', 'multiplier', r -> 'multiplier')))
    from jsonb_array_elements(p_outcome -> 'results') r), '[]'::jsonb));
  update public.rounds set status = 'closed', closed_at = now(), correct_choice = internal.correct_slot(v_round),
    answer_value = case when v_round.type = 'closest' then
                     (select q.answer_value from public.questions q where q.id = v_round.question_id) end,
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

-- ── What phones see ──────────────────────────────────────────────────────────
create or replace function internal.question_json(r public.rounds) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'text', q.text,
    'options', coalesce((select jsonb_agg(q.options[o + 1] order by i)
                         from unnest(r.option_order) with ordinality as t(o, i)), '[]'::jsonb),
    'categoryId', q.category_id,
    'difficulty', q.difficulty_declared
  )
  -- ADR-0037: the type, the unit and places of a closest number, a picture or sound with its text
  || case when q.type = 'choice' then '{}'::jsonb else jsonb_strip_nulls(jsonb_build_object(
       'type', q.type, 'unit', q.unit, 'decimals', q.decimals,
       'asset', case when q.asset_path is not null then jsonb_strip_nulls(jsonb_build_object(
                  'path', q.asset_path, 'alt', q.asset_alt, 'clipMs', q.clip_ms)) end)) end
  from public.questions q where q.id = r.question_id
$$;

create or replace function internal.round_result_json(r public.rounds) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'roundId', r.id,
    'no', r.round_no,
    'correctChoice', r.correct_choice,
    'explanation', (select q.explanation from public.questions q where q.id = r.question_id),
    'counts', r.summary -> 'counts',
    'gotIt', r.summary -> 'gotIt',
    'players', r.summary -> 'players',
    'moment', r.summary -> 'moment',
    'next', (
      select case
        when nr.id is not null then jsonb_build_object('introAt', internal.ms(nr.intro_at))
        when g.finished_at is not null then jsonb_build_object('finishedAt', internal.ms(g.finished_at))
      end
      from public.games g
      left join public.rounds nr
        on nr.game_id = g.id and nr.round_no = r.round_no + 1 and nr.status <> 'pending'
      where g.id = r.game_id
    )
  )
  -- ADR-0037: only when the round has them
  || jsonb_strip_nulls(jsonb_build_object(
       'type', nullif(r.type, 'choice'),
       'multiplier', nullif(r.multiplier, 1),
       'answer', r.answer_value,
       'unit', case when r.type = 'closest' then (select q.unit from public.questions q where q.id = r.question_id) end,
       'altAnswer', case when r.type = 'closest' then
                      (select q.alt_answer from public.questions q where q.id = r.question_id) end))
$$;

create or replace function internal.room_snapshot(p_room public.rooms, p_me public.room_players) returns jsonb
language plpgsql stable set search_path = ''
as $$
declare
  v_now    timestamptz := now();
  v_room   public.rooms := p_room;
  v_me     public.room_players := p_me;
  v_game   public.games;
  v_round  public.rounds;
  v_closed public.rounds;
  v_mine   public.game_players;
  v_game_json jsonb;
begin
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
      )
      -- ADR-0037, only when the round has them: its type and multiplier from the intro, so the
      -- surprise is announced before the question; and the number this player locked in
      || jsonb_strip_nulls(jsonb_build_object(
           'type', nullif(v_round.type, 'choice'),
           'multiplier', nullif(v_round.multiplier, 1),
           'myValue', (select a.value from public.answers a
                       where a.round_id = v_round.id and a.player_id = v_me.id)))
      end,
      'result', case when v_closed.id is not null then internal.round_result_json(v_closed)
        -- A solo reveal shows how the world answered in place of the room's counts (ADR-0031).
        || case when v_room.solo and v_closed.type in ('choice', 'picture', 'sound') then jsonb_build_object(
             'world', internal.world_counts_all(v_closed.question_id, v_closed.option_order)) else '{}'::jsonb end
      end,
      'standings', internal.standings_json(v_game.id),
      'final', case when v_game.status = 'finished' then jsonb_build_object(
        'awards', v_game.awards,
        -- The rounds this player was shown, for "Was any question wrong or unclear?" (ADR-0030).
        -- Every answer is out by now; a late joiner gets only the rounds they played.
        'questions', coalesce((
          select jsonb_agg(jsonb_build_object('roundId', r.id, 'no', r.round_no, 'text', q.text,
                             'answer', case when q.type = 'closest'
                                         then trim(to_char(q.answer_value, 'FM999G999G999G990D999'), '.') || ' ' || q.unit
                                         else q.options[q.correct_index + 1] end, 'explanation', q.explanation,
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
         internal.crew_offer_json(v_room, v_me)) else '{}'::jsonb end
    -- A big screen is paired (ADR-0035, design guide §21): only then is the key there.
    || coalesce((select jsonb_build_object('screen', jsonb_build_object(
                   'ids', jsonb_agg(s.id order by s.paired_at),
                   'buttonsOnly', v_room.buttons_only))
                 from public.room_screens s
                 where s.room_id = v_room.id and s.removed_at is null
                 having count(*) > 0), '{}'::jsonb),
    -- A big screen holds no seat: it has no "me".
    'me', case when v_me.id is null then null else jsonb_build_object(
      'playerId', v_me.id,
      'isHost', v_me.id = v_room.host_player_id,
      'inGame', v_mine.player_id is not null,
      'firstRoundNo', v_mine.first_round_no
    ) end,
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

-- ── World stats and analytics ────────────────────────────────────────────────
-- An answer to a closest number counts as answered, with no pick (its world view comes later).
drop function internal.count_first(uuid, uuid, text, int, boolean, int);
create function internal.count_first(
  p_user_id uuid, p_question_id uuid, p_mode text, p_option int, p_correct boolean, p_t_ms int,
  p_answered boolean default null
) returns void
language plpgsql volatile set search_path = ''
as $$
declare
  v_picks int[] := '{0,0,0,0}';
  v_times int[] := array_fill(0, array[31]);
  -- an answer to a closest number has no option: the caller says so
  v_answered boolean := coalesce(p_answered, p_option is not null);
begin
  insert into public.question_firsts (user_id, question_id) values (p_user_id, p_question_id)
  on conflict do nothing;
  if not found then return; end if;

  if p_option is not null then v_picks[p_option + 1] := 1; end if;
  if v_answered and p_t_ms is not null then
    v_times[least(p_t_ms / 1000, 30) + 1] := 1;
  end if;
  insert into public.question_stats as s (question_id, mode, shown, answered, correct, picks, time_buckets)
  values (p_question_id, p_mode, 1, v_answered::int, (v_answered and p_correct)::int,
          v_picks, v_times)
  on conflict (question_id, mode) do update set
    shown = s.shown + 1,
    answered = s.answered + excluded.answered,
    correct = s.correct + excluded.correct,
    picks = array(select a + b from unnest(s.picks, excluded.picks) as t(a, b)),
    time_buckets = array(select a + b from unnest(s.time_buckets, excluded.time_buckets) as t(a, b)),
    updated_at = now();
end
$$;

create or replace function internal.count_round(r public.rounds) returns void
language plpgsql volatile set search_path = ''
as $$
declare
  p jsonb;
  v_mode text := case when (select r2.solo from public.games g join public.rooms r2 on r2.id = g.room_id
                             where g.id = r.game_id) then 'solo' else 'room' end;
  v_answer public.answers;
begin
  for p in select * from jsonb_array_elements(coalesce(r.summary -> 'players', '[]'::jsonb)) loop
    select * into v_answer from public.answers a
    where a.round_id = r.id and a.player_id = (p ->> 'playerId')::uuid;
    perform internal.count_first(
      (select rp.user_id from public.room_players rp where rp.id = (p ->> 'playerId')::uuid),
      r.question_id, v_mode,
      r.option_order[v_answer.choice + 1],  -- null when the player didn't answer
      (p ->> 'correct')::boolean, v_answer.t_ms,
      p_answered => v_answer.value is not null or v_answer.choice is not null);
  end loop;
end
$$;

create or replace function internal.on_question_answered() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_round public.rounds;
  v_question public.questions;
  v_player public.room_players;
begin
  select * into v_round from public.rounds where id = new.round_id;
  select * into v_question from public.questions where id = v_round.question_id;
  select * into v_player from public.room_players where id = new.player_id;
  perform internal.track('question_answered', v_player.room_id, v_player.user_id, jsonb_build_object(
    'correct', new.correct, 'tMs', new.t_ms, 'roundNo', v_round.round_no,
    'questionId', v_question.id, 'difficulty', v_question.difficulty_declared,
    'category', v_question.category_id)
    -- ADR-0037: the question type, when it is not four answers
    || case when v_round.type = 'choice' then '{}'::jsonb else jsonb_build_object('type', v_round.type) end, false,
    p_game_id => v_round.game_id, p_round_id => new.round_id, p_player_id => new.player_id);
  return null;
end
$$;

-- ── Shared steals ────────────────────────────────────────────────────────────
-- A steal shows the last four-answer question of the match: the steal page plays four answers.
create or replace function public.crown_share_create(
  p_user_id uuid, p_game_id uuid, p_token_hash bytea, p_show_names boolean
) returns timestamptz
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_history public.crown_history;
  v_expires timestamptz := now() + interval '30 days';
begin
  if not exists (select 1 from public.game_players gp
                 join public.room_players rp on rp.id = gp.player_id
                 where gp.game_id = p_game_id and rp.user_id = p_user_id) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  if public.hit_rate_limit('crown-share:' || p_user_id, 10, 3600) then
    raise exception 'crew.error.tooMany' using errcode = 'P0001';
  end if;
  select * into v_history from public.crown_history
  where game_id = p_game_id and kind in ('claimed', 'stolen');
  if not found then raise exception 'crown.error.noShare' using errcode = 'P0001'; end if;
  insert into public.crown_shares (token_hash, crew_id, game_id, question_id, winner_name, holder_name, expires_at)
  values (p_token_hash, v_history.crew_id, p_game_id,
          (select r.question_id from public.rounds r
           where r.game_id = p_game_id and r.type = 'choice' order by r.round_no desc limit 1),
          case when p_show_names then (select nickname from public.crew_members where id = v_history.winner_id) end,
          case when p_show_names then (select nickname from public.crew_members where id = v_history.previous_id) end,
          v_expires);
  perform internal.track_crew('crown_share_created', p_user_id,
    jsonb_build_object('kind', v_history.kind, 'names', p_show_names));
  return v_expires;
exception when check_violation or unique_violation or not_null_violation then
  raise exception 'crew.error.invalid' using errcode = '22023';
end
$$;
