-- ADR-0037, PR B2: team play in classic@v3, behind the ROUNDS switch (design guide §22 R7, R8).
-- A room with Teams on gets 2 to 4 team names of our own, drawn by the server with the engine;
-- in pick mode each player picks a team in the lobby, in balance mode the engine deals them out
-- when the game starts. A team scores the average of its members' points each round, as the
-- engine works it out; the database checks, stores and locks (ADR-0004). Late joiners go to the
-- smallest team, as the engine decides. Crown matches and solo rooms play without teams.
--
-- Rooms and games without teams store and show exactly what they did: every new snapshot key
-- appears only when teams are on, so phones still on the last release never see one.

-- ── Rooms: the team names, and each player's pick ──────────────────────────
alter table public.rooms
  add column team_names text[] check (
    team_names is null or (cardinality(team_names) between 2 and 4
      and team_names <@ array['comets', 'owls', 'foxes', 'lanterns', 'rockets', 'waves', 'pines', 'sparks']));
-- A slot in the room's team names, so a new draw of names keeps every pick.
alter table public.room_players
  add column team_slot smallint check (team_slot between 0 and 3);

-- ── Games: the teams and their running totals ──────────────────────────────
create table public.game_teams (
  game_id    uuid not null references public.games on delete cascade,
  slot       smallint not null check (slot between 0 and 3),
  name       text not null,
  -- engine output: the sum of each round's average of its members' points
  score      integer not null default 0,
  rank       smallint not null default 1,
  prev_rank  smallint,
  primary key (game_id, slot)
);
alter table public.game_teams enable row level security;
revoke all on public.game_teams from anon, authenticated;
grant all on public.game_teams to service_role;

alter table public.game_players
  add column team_slot smallint,
  add constraint game_players_team foreign key (game_id, team_slot)
    references public.game_teams (game_id, slot);

-- ── Keeping the names in step with the settings ────────────────────────────
-- Teams off, a solo room: no names and no picks. Teams on: the first of the names the server
-- drew when the room has none, the count changed or the host asked for new ones; picks the count no longer
-- has, or any pick once the server balances, are cleared.
create function internal.sync_teams(p_room_id uuid, p_names text[], p_redraw boolean) returns void
language plpgsql volatile set search_path = ''
as $$
declare
  v_room public.rooms;
  v_count int;
begin
  select * into v_room from public.rooms where id = p_room_id;
  if v_room.solo or not (v_room.settings ? 'teams') then
    if p_redraw then
      raise exception 'stale' using errcode = 'P0001';
    end if;
    update public.rooms set team_names = null where id = p_room_id and team_names is not null;
    update public.room_players set team_slot = null where room_id = p_room_id and team_slot is not null;
    return;
  end if;
  v_count := (v_room.settings -> 'teams' ->> 'count')::int;
  if p_redraw or v_room.team_names is null or cardinality(v_room.team_names) <> v_count then
    -- the first of the names drawn, as many as there are teams
    if p_names is null or cardinality(p_names) < v_count
       or (select count(distinct n) from unnest(p_names[1:v_count]) n) <> v_count then
      raise exception 'invalid_teams' using errcode = '22023';
    end if;
    update public.rooms set team_names = p_names[1:v_count] where id = p_room_id;
  end if;
  update public.room_players set team_slot = null
  where room_id = p_room_id and team_slot is not null
    and (v_room.settings -> 'teams' ->> 'mode' <> 'pick' or team_slot >= v_count);
end
$$;

-- The host's settings, with the team names the server drew for them (used only when needed).
drop function public.update_settings(uuid, uuid, jsonb);
create function public.update_settings(
  p_user_id uuid, p_room_id uuid, p_settings jsonb, p_team_names text[] default null
) returns bigint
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
  perform internal.sync_teams(p_room_id, p_team_names, false);
  v_version := internal.touch(p_room_id);
  perform internal.log(p_room_id, 'settings.changed',
    jsonb_build_object('old', v_room.settings, 'new', p_settings), v_version);
  perform internal.broadcast(p_room_id, 'room.changed', jsonb_build_object('stateVersion', v_version));
  return v_version;
end
$$;

-- Host only, in the lobby or the results: names for a room just opened with Teams on, or a new
-- draw when the host taps New names.
create function public.set_team_names(
  p_user_id uuid, p_room_id uuid, p_names text[], p_redraw boolean
) returns bigint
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
  perform internal.sync_teams(p_room_id, p_names, p_redraw);
  v_version := internal.touch(p_room_id);
  perform internal.log(p_room_id, 'teams.named',
    jsonb_build_object('redraw', p_redraw), v_version);
  perform internal.broadcast(p_room_id, 'room.changed', jsonb_build_object('stateVersion', v_version));
  return v_version;
end
$$;

-- A player picks a team, in the lobby or the results, when the host lets players pick.
create function public.pick_team(p_user_id uuid, p_room_id uuid, p_slot int) returns bigint
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_room public.rooms;
  v_me public.room_players;
  v_version bigint;
begin
  select * into v_room from public.rooms where id = p_room_id for update;
  select * into v_me from public.room_players
  where room_id = p_room_id and user_id = p_user_id and status = 'active';
  if v_me.id is null then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  if v_room.status not in ('lobby', 'results') or v_room.team_names is null
     or v_room.settings -> 'teams' ->> 'mode' <> 'pick'
     or p_slot is null or p_slot not between 0 and cardinality(v_room.team_names) - 1 then
    raise exception 'stale' using errcode = 'P0001';
  end if;
  if v_me.team_slot is not distinct from p_slot then
    return v_room.state_version;
  end if;
  update public.room_players set team_slot = p_slot where id = v_me.id;
  v_version := internal.touch(p_room_id);
  perform internal.log(p_room_id, 'team.picked', jsonb_build_object('slot', p_slot), v_version,
    p_player_id => v_me.id);
  perform internal.broadcast(p_room_id, 'room.changed', jsonb_build_object('stateVersion', v_version));
  return v_version;
end
$$;

-- ── Late joiners ───────────────────────────────────────────────────────────
-- In a team game, the server says which team (the smallest, by the engine); otherwise none.
drop function public.add_late_player(uuid, uuid, int, int);
create function public.add_late_player(
  p_game_id uuid, p_player_id uuid, p_first_round_no int, p_rank int, p_team_slot int default null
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
  if (p_team_slot is null) = exists (select 1 from public.game_teams where game_id = p_game_id) then
    raise exception 'plan_mismatch' using errcode = '22023';
  end if;

  insert into public.game_players (game_id, player_id, first_round_no, rank, team_slot)
  values (p_game_id, p_player_id, p_first_round_no, p_rank, p_team_slot)
  on conflict (game_id, player_id) do nothing;
  if not found then return; end if;

  v_version := internal.touch(v_game.room_id);
  perform internal.log(v_game.room_id, 'game.late_joined', jsonb_build_object('firstRoundNo', p_first_round_no)
      || case when p_team_slot is null then '{}'::jsonb else jsonb_build_object('team', p_team_slot) end,
    v_version, p_game_id => p_game_id, p_player_id => p_player_id);
  perform internal.broadcast(v_game.room_id, 'room.changed', jsonb_build_object('stateVersion', v_version));
end
$$;

grant execute on function
  public.update_settings(uuid, uuid, jsonb, text[]),
  public.set_team_names(uuid, uuid, text[], boolean),
  public.pick_team(uuid, uuid, int),
  public.add_late_player(uuid, uuid, int, int, int)
to service_role;

-- ── Starting a game ──────────────────────────────────────────────────────────
-- The plan brings the teams (names in slot order) and each player's team, from the engine. The
-- database checks them against the room: only a team room, the room's names, every player on a
-- team, every team with a player, and in pick mode every pick kept.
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
  v_teams jsonb := p_plan -> 'teams';
  v_team_of jsonb := p_plan -> 'teamOf';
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

  if v_teams is not null then
    if v_room.solo or v_room.crown_match or v_room.team_names is null
       or jsonb_typeof(v_teams) <> 'array' or jsonb_typeof(v_team_of) <> 'object'
       or jsonb_array_length(v_teams) <> cardinality(v_room.team_names) then
      raise exception 'plan_mismatch' using errcode = '22023';
    end if;
    if -- the room's names, in slot order
       array(select t ->> 'name' from jsonb_array_elements(v_teams) with ordinality e(t, i)
             where (t ->> 'slot')::int = i - 1 order by i) <> v_room.team_names
       -- every player on one of the teams, and no one else
       or (select count(*) from jsonb_object_keys(v_team_of)) <> cardinality(v_players)
       or exists (select 1 from unnest(v_players) p(id)
                  where (v_team_of ->> p.id::text) is null
                     or (v_team_of ->> p.id::text)::int not between 0 and cardinality(v_room.team_names) - 1)
       -- every team with a player
       or (select count(distinct value::int) from jsonb_each_text(v_team_of)) <> cardinality(v_room.team_names)
       -- every pick kept
       or exists (select 1 from public.room_players rp
                  where rp.id = any (v_players) and rp.team_slot is not null
                    and rp.team_slot <> (v_team_of ->> rp.id::text)::int) then
      raise exception 'plan_mismatch' using errcode = '22023';
    end if;
    insert into public.game_teams (game_id, slot, name)
    select v_game.id, s - 1, v_room.team_names[s] from generate_subscripts(v_room.team_names, 1) s;
    update public.game_players gp set team_slot = (v_team_of ->> gp.player_id::text)::smallint
    where gp.game_id = v_game.id;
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
      'crown', v_crew_id is not null)
      || case when v_teams is null then '{}'::jsonb else jsonb_build_object('teamOf', v_team_of) end,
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
    -- A team room (ADR-0037): its names in slot order and the players' picks. Never in a solo
    -- room or a crown room.
    'teams', case when v_room.team_names is not null and not v_room.solo and not v_room.crown_match then
      jsonb_build_object('names', to_jsonb(v_room.team_names), 'picks', coalesce((
        select jsonb_object_agg(rp.id, rp.team_slot) from public.room_players rp
        where rp.id = any (v_players) and rp.team_slot is not null), '{}'::jsonb)) end,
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
  )
  -- A team game (ADR-0037): the teams so far, and each player's team, for the engine
  || coalesce((select jsonb_build_object(
                 'teams', jsonb_agg(jsonb_build_object('teamId', gt.slot::text, 'score', gt.score,
                                      'rank', gt.rank, 'prevRank', gt.prev_rank) order by gt.slot),
                 'teamOf', (select coalesce(jsonb_object_agg(gp.player_id, gp.team_slot::text), '{}'::jsonb)
                            from public.game_players gp where gp.game_id = v_game.id))
               from public.game_teams gt where gt.game_id = v_game.id
               having count(*) > 0), '{}'::jsonb);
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
  -- A team game's round closes with its teams, and only a team game's
  if exists (select 1 from public.game_teams where game_id = v_game.id) <> (p_outcome ? 'teams') then
    raise exception 'plan_mismatch' using errcode = '22023';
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

  -- Every team's total and rank, in a team game (engine output)
  update public.game_teams gt set
    score = (t ->> 'score')::int,
    rank = (t ->> 'rank')::smallint,
    prev_rank = (t ->> 'prevRank')::smallint
  from jsonb_array_elements(coalesce(p_outcome -> 'teams', '[]'::jsonb)) t
  where gt.game_id = v_game.id and gt.slot = (t ->> 'teamId')::smallint;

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
    )
    -- A team game (ADR-0037, design guide §22 R8): the teams best first, with their players.
    -- Only then is the key there.
    || coalesce((select jsonb_build_object('teams', jsonb_agg(jsonb_build_object(
                   'slot', gt.slot, 'name', gt.name, 'score', gt.score, 'rank', gt.rank,
                   'prevRank', gt.prev_rank,
                   'players', coalesce((select jsonb_agg(gp.player_id order by rp.joined_at)
                                        from public.game_players gp
                                        join public.room_players rp on rp.id = gp.player_id
                                        where gp.game_id = v_game.id and gp.team_slot = gt.slot), '[]'::jsonb))
                   order by gt.score desc, gt.slot))
                 from public.game_teams gt where gt.game_id = v_game.id
                 having count(*) > 0), '{}'::jsonb);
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
                 having count(*) > 0), '{}'::jsonb)
    -- Teams are on (ADR-0037, design guide §22 R7): the names in slot order and how teams are
    -- made. Only then is the key there; never in a solo room or a crown room.
    || case when v_room.team_names is not null and not v_room.solo and not v_room.crown_match then
         jsonb_build_object('teams', jsonb_build_object('names', to_jsonb(v_room.team_names),
                                                        'mode', v_room.settings -> 'teams' -> 'mode'))
       else '{}'::jsonb end,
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
             -- the team this player picked in the lobby, only when there is one
             || case when rp.team_slot is null or v_room.team_names is null or v_room.solo or v_room.crown_match then '{}'::jsonb
                     else jsonb_build_object('team', rp.team_slot) end
             order by rp.joined_at)
      from public.room_players rp where rp.room_id = v_room.id
    ),
    'game', v_game_json
  );
end
$$;
