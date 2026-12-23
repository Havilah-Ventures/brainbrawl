-- Phase B · solo play (ADR-0031, design guide §17): a private room of one on the room's server
-- loop. Rooms gain a solo flag; nobody but its creator can join one; a solo game starts with one
-- player; solo rooms record solo_started and solo_finished in place of the room events, count
-- their first answers in world stats under mode 'solo', and stay out of the room totals.
-- Design: docs/tech/04-data-model.md#solo.

-- ── Schema ───────────────────────────────────────────────────────────────────
alter table public.rooms add column solo boolean not null default false;

alter table public.game_events drop constraint game_events_mode_check;
alter table public.game_events add constraint game_events_mode_check
  check (mode in ('room', 'daily', 'challenge', 'solo'));
alter table public.game_events drop constraint game_events_type_check;
alter table public.game_events add constraint game_events_type_check check (
  type ~ '^[a-z]+\.[a-z_]+$'
  or type in (
    'room_created', 'room_joined', 'game_started', 'question_answered', 'game_finished', 'rematch_voted',
    'daily_started', 'daily_finished', 'daily_shared',
    'challenge_created', 'challenge_opened', 'challenge_finished',
    'solo_started', 'solo_finished',
    'fact_saved', 'go_deeper_opened', 'reminder_opted_in',
    'account_created', 'pro_checkout_started', 'pro_subscribed'
  )
);

alter table public.question_stats drop constraint question_stats_mode_check;
alter table public.question_stats add constraint question_stats_mode_check
  check (mode in ('room', 'daily', 'challenge', 'solo'));

-- Solo games, apart from the room totals (which now leave solo rooms out).
alter table public.metrics_daily
  add column solo_games_started integer not null default 0,
  add column solo_games_finished integer not null default 0;

-- ── Creating, joining, starting ──────────────────────────────────────────────
-- create_room gains p_solo; the old signature goes, so there is one way in.
drop function public.create_room(uuid, jsonb, text, text, jsonb);

create or replace function public.create_room(
  p_user_id uuid, p_settings jsonb, p_nickname text, p_nickname_key text, p_avatar jsonb,
  p_solo boolean default false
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
      insert into public.rooms (code, settings, created_by, solo)
      values (internal.new_room_code(), p_settings, p_user_id, p_solo)
      returning * into v_room;
      exit;
    exception when unique_violation then
      if attempt = 5 then raise; end if;
    end;
  end loop;

  v_player := internal.insert_player(v_room.id, p_user_id, p_nickname, p_nickname_key, p_avatar);
  update public.rooms set host_player_id = v_player.id where id = v_room.id;
  v_version := internal.touch(v_room.id);
  perform internal.log(v_room.id, 'room.created', jsonb_build_object('settings', p_settings, 'solo', p_solo), v_version,
    p_player_id => v_player.id);
  return jsonb_build_object('roomId', v_room.id, 'code', v_room.code, 'playerId', v_player.id,
    'stateVersion', v_version);
end
$$;

revoke all on function public.create_room(uuid, jsonb, text, text, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.create_room(uuid, jsonb, text, text, jsonb, boolean) to service_role;

-- A solo room has no way in for anyone else: it answers as if there were no such room.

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
  if v_room.solo and v_room.created_by <> p_user_id then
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


-- A solo game starts with its one player; every other room still needs two.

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


-- ── Analytics (ADR-0025, ADR-0031) ───────────────────────────────────────────
-- Events from a solo room carry mode 'solo'; a solo player's language and country come from
-- their solo_started.

create or replace function internal.track(
  p_type text, p_room_id uuid, p_user_id uuid, p_payload jsonb, p_from_request boolean,
  p_game_id uuid default null, p_round_id uuid default null, p_player_id uuid default null
) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_lang text;
  v_country text;
  v_referral text;
begin
  if p_from_request then
    v_lang := internal.header('x-qc-lang', '^[a-z]{2,3}(-([A-Z]{2}|[A-Z][a-z]{3}|[0-9]{3}))?$');
    v_country := internal.header('x-qc-country', '^[A-Z]{2}$');
    v_referral := internal.header('x-qc-referral', '^(link|qr|share|room)$');
  elsif p_user_id is not null then
    select e.lang, e.country into v_lang, v_country from public.game_events e
    where e.room_id = p_room_id and e.user_id = p_user_id and e.type in ('room_created', 'room_joined', 'solo_started')
    order by e.id desc limit 1;
  end if;
  insert into public.game_events
    (room_id, game_id, round_id, player_id, type, payload, state_version, user_id, lang, country, mode, referral)
  values (p_room_id, p_game_id, p_round_id, p_player_id, p_type, p_payload,
    coalesce((select r.state_version from public.rooms r where r.id = p_room_id), 0),
    p_user_id, v_lang, v_country,
    case when (select r.solo from public.rooms r where r.id = p_room_id) then 'solo' else 'room' end,
    v_referral);
  if p_type in ('room_created', 'room_joined') and p_user_id is not null then
    insert into public.player_firsts (user_id, room_id, referral)
    values (p_user_id, p_room_id, v_referral)
    on conflict (user_id) do nothing;
  end if;
exception when others then
  raise warning 'analytics event % not recorded: %', p_type, sqlerrm;
end
$$;


-- A solo room is no room_created: it records only the player's first game, for return rates.

create or replace function internal.on_room_created() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.solo then
    insert into public.player_firsts (user_id, room_id) values (new.created_by, new.id)
    on conflict (user_id) do nothing;
    return null;
  end if;
  perform internal.track('room_created', new.id, new.created_by, jsonb_build_object(
    'categories', new.settings -> 'categories', 'difficulty', new.settings -> 'difficulty',
    'questionCount', new.settings -> 'questionCount', 'timeLimitMs', new.settings -> 'timeLimitMs',
    'familyFriendly', new.settings -> 'familyFriendly'), true);
  return null;
end
$$;


-- solo_started in place of game_started, with the request's language and country.

create or replace function internal.on_game_started() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select r.solo from public.rooms r where r.id = new.room_id) then
    perform internal.track('solo_started', new.room_id, internal.host_user(new.room_id), jsonb_build_object(
      'seq', new.seq, 'questionCount', new.question_count, 'timeLimitMs', new.settings -> 'timeLimitMs',
      'categories', new.settings -> 'categories', 'difficulty', new.settings -> 'difficulty'), true,
      p_game_id => new.id);
    return null;
  end if;
  perform internal.track('game_started', new.room_id, internal.host_user(new.room_id), jsonb_build_object(
    'seq', new.seq, 'rematch', new.seq > 1, 'questionCount', new.question_count,
    'players', (select count(*) from public.game_players gp where gp.game_id = new.id),
    'categories', new.settings -> 'categories', 'difficulty', new.settings -> 'difficulty'), false,
    p_game_id => new.id);
  return null;
end
$$;


-- solo_finished in place of game_finished, with the score.

create or replace function internal.on_game_finished() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select r.solo from public.rooms r where r.id = new.room_id) then
    perform internal.track('solo_finished', new.room_id, internal.host_user(new.room_id),
      (select jsonb_build_object(
         'seq', new.seq, 'questionCount', new.question_count, 'score', gp.score,
         'correct', gp.correct_count, 'bestStreak', gp.best_streak,
         'durationS', extract(epoch from new.finished_at - new.started_at)::int)
       from public.game_players gp where gp.game_id = new.id limit 1), false,
      p_game_id => new.id);
    return null;
  end if;
  perform internal.track('game_finished', new.room_id, internal.host_user(new.room_id), jsonb_build_object(
    'seq', new.seq, 'questionCount', new.question_count,
    'players', (select count(*) from public.game_players gp where gp.game_id = new.id),
    'durationS', extract(epoch from new.finished_at - new.started_at)::int), false,
    p_game_id => new.id);
  return null;
end
$$;


-- ── World stats ──────────────────────────────────────────────────────────────
-- A solo player's first answers count under mode 'solo'.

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
      (p ->> 'correct')::boolean, v_answer.t_ms);
  end loop;
end
$$;


-- ── Daily totals ─────────────────────────────────────────────────────────────
-- The room totals leave solo rooms out, so group numbers stay comparable; solo games are counted
-- on their own.

create or replace function internal.roll_up_metrics(p_day date) returns void
language sql volatile set search_path = ''
as $$
  with bounds as (
    select p_day::timestamptz as d0, (p_day + 1)::timestamptz as d1
  ),
  all_started as (
    select g.*, r.solo from public.games g join public.rooms r on r.id = g.room_id, bounds b
    where g.started_at >= b.d0 and g.started_at < b.d1
  ),
  started as (
    select * from all_started where not solo
  ),
  all_finished as (
    select g.*, r.solo from public.games g join public.rooms r on r.id = g.room_id, bounds b
    where g.status = 'finished' and g.finished_at >= b.d0 and g.finished_at < b.d1
  ),
  finished as (
    select * from all_finished where not solo
  ),
  started_users as (
    select distinct rp.user_id, s.started_at
    from started s join public.game_players gp on gp.game_id = s.id
    join public.room_players rp on rp.id = gp.player_id
  )
  insert into public.metrics_daily as m (day, rooms_created, games_started, games_finished, players_total,
    players_per_game, median_game_s, rematch_votes, rematches_started, returning_players,
    solo_games_started, solo_games_finished)
  select
    p_day,
    (select count(*) from public.rooms r, bounds b where r.created_at >= b.d0 and r.created_at < b.d1 and not r.solo),
    (select count(*) from started),
    (select count(*) from finished),
    (select count(*) from started s join public.game_players gp on gp.game_id = s.id),
    (select count(gp.*)::real / nullif(count(distinct s.id), 0)
     from started s join public.game_players gp on gp.game_id = s.id),
    (select percentile_cont(0.5) within group (order by extract(epoch from f.finished_at - f.started_at))::int
     from finished f),
    (select count(*) from public.rematch_votes v, bounds b where v.voted_at >= b.d0 and v.voted_at < b.d1),
    (select count(*) from started where seq > 1),
    (select count(distinct su.user_id) from started_users su
     where exists (
       select 1 from public.games g2
       join public.game_players gp2 on gp2.game_id = g2.id
       join public.room_players rp2 on rp2.id = gp2.player_id
       where rp2.user_id = su.user_id
         and g2.started_at < (select d0 from bounds)
         and g2.started_at >= su.started_at - interval '7 days')),
    (select count(*) from all_started where solo),
    (select count(*) from all_finished where solo)
  on conflict (day) do update set
    rooms_created = excluded.rooms_created, games_started = excluded.games_started,
    games_finished = excluded.games_finished, players_total = excluded.players_total,
    players_per_game = excluded.players_per_game, median_game_s = excluded.median_game_s,
    rematch_votes = excluded.rematch_votes, rematches_started = excluded.rematches_started,
    returning_players = excluded.returning_players,
    solo_games_started = excluded.solo_games_started, solo_games_finished = excluded.solo_games_finished
$$;
