-- Phase 1 · milestone 1.2b: helpers shared by the write functions.

-- The ruleset's acceptance grace, copied at game start like the pacing: the database enforces it
-- but never decides it (ADR-0004, ADR-0005).
alter table public.games add column answer_grace_ms integer not null default 500 check (answer_grace_ms >= 0);

-- A new room code: 6 symbols from the 30-symbol alphabet, from cryptographic random bytes.
-- Bytes ≥ 240 are skipped so every symbol is equally likely (240 = 8 × 30).
create function internal.new_room_code() returns text
language plpgsql volatile set search_path = ''
as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKMNPRSTUVWXYZ';
  code text := '';
  b int;
begin
  while char_length(code) < 6 loop
    b := get_byte(extensions.gen_random_bytes(1), 0);
    if b < 240 then
      code := code || substr(alphabet, b % 30 + 1, 1);
    end if;
  end loop;
  return code;
end
$$;

-- Every change to a room: bump its state version and activity time. Returns the new version.
create function internal.touch(p_room_id uuid) returns bigint
language sql volatile set search_path = ''
as $$
  update public.rooms set state_version = state_version + 1, last_activity_at = now()
  where id = p_room_id returning state_version
$$;

create function internal.log(
  p_room_id uuid, p_type text, p_payload jsonb, p_version bigint,
  p_game_id uuid default null, p_round_id uuid default null, p_player_id uuid default null
) returns void
language sql volatile set search_path = ''
as $$
  insert into public.game_events (room_id, game_id, round_id, player_id, type, payload, state_version)
  values (p_room_id, p_game_id, p_round_id, p_player_id, p_type, p_payload, p_version)
$$;

-- Broadcast a hint to the room's private channel, inside the caller's transaction: a rolled-back
-- change is never announced.
create function internal.broadcast(p_room_id uuid, p_event text, p_payload jsonb) returns void
language sql volatile set search_path = ''
as $$ select realtime.send(p_payload, p_event, 'room:' || p_room_id::text, true) $$;

-- The right answer's display slot for a round.
create function internal.correct_slot(r public.rounds) returns smallint
language sql stable set search_path = ''
as $$
  select (array_position(r.option_order, q.correct_index) - 1)::smallint
  from public.questions q where q.id = r.question_id
$$;

-- Game players expected to answer round r: in the round, active and connected.
create function internal.eligible_players(r public.rounds) returns setof uuid
language sql stable set search_path = ''
as $$
  select gp.player_id from public.game_players gp
  join public.room_players rp on rp.id = gp.player_id
  where gp.game_id = r.game_id and gp.first_round_no <= r.round_no and internal.connected(rp)
$$;

create function internal.all_answered(r public.rounds) returns boolean
language sql stable set search_path = ''
as $$
  select not exists (
    select 1 from internal.eligible_players(r) e(player_id)
    where not exists (select 1 from public.answers a where a.round_id = r.id and a.player_id = e.player_id)
  )
$$;

-- contracts RoundResult for a closed round. Shared by the snapshot and the round.closed broadcast.
create function internal.round_result_json(r public.rounds) returns jsonb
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
$$;

-- contracts StandingEntry[], best first.
create function internal.standings_json(p_game_id uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'playerId', gp.player_id, 'rank', gp.rank, 'prevRank', gp.prev_rank,
           'score', gp.score, 'streak', gp.streak)
         order by gp.rank, rp.joined_at), '[]'::jsonb)
  from public.game_players gp join public.room_players rp on rp.id = gp.player_id
  where gp.game_id = p_game_id
$$;

-- The snapshot, rebuilt on the shared helpers (same output as before; the contract test checks it).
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
      'result', case when v_closed.id is not null then internal.round_result_json(v_closed) end,
      'standings', internal.standings_json(v_game.id),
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
      'id', v_room.id, 'code', v_room.code, 'status', v_room.status,
      'hostPlayerId', v_room.host_player_id, 'settings', v_room.settings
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
