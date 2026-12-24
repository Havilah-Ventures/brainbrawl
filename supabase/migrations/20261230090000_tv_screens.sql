-- TV and big screen (ADR-0035, design guide §21). A screen is a viewer: it holds no seat, never
-- answers and is never counted as a player. It signs in anonymously like any phone; pairing ties
-- that session to one open room, so the session is its viewer token, for that room only, and it
-- ends with the room.
-- - screen_codes: the 4-digit code a screen shows, typed or scanned on the host's phone.
-- - screen_links: a one-time link the host's phone makes, for a laptop to open; stored hashed.
-- - room_screens: who watches which room; kept after unpairing (removed_at) for analytics.
-- - Rooms gain Buttons only: the question shows only on the big screen.
-- - Every table: RLS with no policies, no access from phones; every function but the screen's
--   snapshot: server only. The screen reads the room's channel; only members send presence.
-- Design: docs/tech/04-data-model.md#tv-and-big-screen.

-- ── Tables ───────────────────────────────────────────────────────────────────
create table public.screen_codes (
  user_id     uuid primary key references auth.users on delete cascade,
  code        text not null unique check (code ~ '^[0-9]{4}$'),
  expires_at  timestamptz not null
);
create index screen_codes_expiry on public.screen_codes (expires_at);

create table public.screen_links (
  token_hash  bytea primary key check (octet_length(token_hash) = 32),
  room_id     uuid not null references public.rooms on delete cascade,
  expires_at  timestamptz not null
);
create index screen_links_room on public.screen_links (room_id);

create table public.room_screens (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid not null references public.rooms on delete cascade,
  user_id     uuid not null references auth.users on delete cascade,
  how         text not null check (how in ('code', 'link')),
  paired_at   timestamptz not null default now(),
  removed_at  timestamptz
);
-- A screen watches one room at a time.
create unique index room_screens_live on public.room_screens (user_id) where removed_at is null;
create index room_screens_room on public.room_screens (room_id) where removed_at is null;

alter table public.rooms add column buttons_only boolean not null default false;

alter table public.screen_codes enable row level security;
alter table public.screen_links enable row level security;
alter table public.room_screens enable row level security;
revoke all on public.screen_codes, public.screen_links, public.room_screens from anon, authenticated;
grant all on public.screen_codes, public.screen_links, public.room_screens to service_role;

-- ── Analytics (ADR-0025, ADR-0035) ───────────────────────────────────────────
alter table public.game_events drop constraint game_events_type_check;
alter table public.game_events add constraint game_events_type_check check (
  type ~ '^[a-z]+\.[a-z_]+$'
  or type in (
    'room_created', 'room_joined', 'game_started', 'question_answered', 'game_finished', 'rematch_voted',
    'daily_started', 'daily_finished', 'daily_shared',
    'challenge_created', 'challenge_opened', 'challenge_finished',
    'solo_started', 'solo_finished',
    'fact_saved', 'go_deeper_opened', 'reminder_opted_in',
    'account_created', 'pro_checkout_started', 'pro_subscribed',
    'account_linked', 'identity_moved', 'move_started', 'account_deleted',
    'crew_created', 'crew_joined', 'crown_claimed', 'crown_stolen', 'crown_defended',
    'crown_up_for_grabs_seen', 'crown_share_created', 'crown_share_opened', 'crown_share_answered',
    'screen_paired', 'screen_unpaired', 'buttons_only_set'
  )
);

-- ── Who watches ──────────────────────────────────────────────────────────────
-- The caller's live screen in an open room, or null.
create function internal.viewer(p_room_id uuid) returns public.room_screens
language sql stable security definer set search_path = ''
as $$
  select s.* from public.room_screens s join public.rooms r on r.id = s.room_id
  where s.room_id = p_room_id and s.user_id = auth.uid() and s.removed_at is null
    and r.status <> 'closed'
$$;

-- Used by the Realtime read policy: a member or a paired screen. Malformed topics are a plain "no".
create function public.can_watch_room(p_room_id text) returns boolean
language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_room_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return (internal.member(p_room_id::uuid)).id is not null
      or (internal.viewer(p_room_id::uuid)).id is not null;
end
$$;

drop policy "members read room channel" on realtime.messages;
create policy "members and screens read room channel" on realtime.messages
for select to authenticated
using (
  realtime.messages.extension in ('broadcast', 'presence')
  and public.can_watch_room(split_part(realtime.topic(), ':', 2))
  and split_part(realtime.topic(), ':', 1) = 'room'
);
-- "members track presence" stays: a screen never sends presence, so it never shows as a player.

-- ── The snapshot, for a player or a screen ───────────────────────────────────
create function internal.room_snapshot(p_room public.rooms, p_me public.room_players) returns jsonb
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

create or replace function public.get_room_snapshot(p_code text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_room public.rooms;
  v_me   public.room_players;
begin
  select * into v_room from public.rooms where code = upper(p_code) and status <> 'closed';
  if found then
    v_me := internal.member(v_room.id);
  end if;
  if v_me.id is null then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  return internal.room_snapshot(v_room, v_me);
end
$$;

-- A paired screen's view: the same snapshot as the room's, with no "me", so no answer of its own
-- and never a key before the round closes (ADR-0004).
create function public.get_screen_snapshot(p_code text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_room public.rooms;
begin
  select * into v_room from public.rooms where code = upper(p_code) and status <> 'closed';
  if not found or (internal.viewer(v_room.id)).id is null then
    raise exception 'not_a_viewer' using errcode = '42501';
  end if;
  return internal.room_snapshot(v_room, null);
end
$$;

-- ── Pairing ──────────────────────────────────────────────────────────────────
-- The code a screen shows: its own, while fresh, else a new one for 10 minutes.
create function public.screen_code(p_user_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_code public.screen_codes;
begin
  delete from public.screen_codes where expires_at <= now();
  select * into v_code from public.screen_codes where user_id = p_user_id;
  if found then
    return jsonb_build_object('code', v_code.code, 'expiresAt', internal.ms(v_code.expires_at));
  end if;
  if public.hit_rate_limit('screen-code:' || p_user_id, 30, 3600) then
    raise exception 'screen.error.tooMany' using errcode = 'P0001';
  end if;
  for attempt in 1..20 loop
    begin
      insert into public.screen_codes (user_id, code, expires_at)
      values (p_user_id,
              lpad(((get_byte(extensions.gen_random_bytes(1), 0) * 256
                     + get_byte(extensions.gen_random_bytes(1), 0)) % 10000)::text, 4, '0'),
              now() + interval '10 minutes')
      returning * into v_code;
      exit;
    exception when unique_violation then
      if attempt = 20 then raise exception 'screen.error.busy' using errcode = 'P0001'; end if;
    end;
  end loop;
  return jsonb_build_object('code', v_code.code, 'expiresAt', internal.ms(v_code.expires_at));
end
$$;

-- Ties a screen to an open room, under the room's lock: at most 2, one room per screen.
create function internal.attach_screen(p_room_id uuid, p_screen_user uuid, p_how text, p_by uuid)
returns uuid
language plpgsql volatile set search_path = ''
as $$
declare
  v_room public.rooms;
  v_id uuid;
  v_count int;
begin
  select * into v_room from public.rooms where id = p_room_id and status <> 'closed' for update;
  if not found then raise exception 'not_host' using errcode = '42501'; end if;
  -- A phone that plays in this room can't be its screen too.
  if exists (select 1 from public.room_players
             where room_id = p_room_id and user_id = p_screen_user and status in ('active', 'left')) then
    raise exception 'screen.error.wrong' using errcode = 'P0001';
  end if;
  -- Already this room's screen: nothing to do.
  select id into v_id from public.room_screens
  where room_id = p_room_id and user_id = p_screen_user and removed_at is null;
  if found then return v_id; end if;
  select count(*) into v_count from public.room_screens where room_id = p_room_id and removed_at is null;
  if v_count >= 2 then raise exception 'screen.error.full' using errcode = 'P0001'; end if;
  -- A screen watches one room: leave the last one.
  perform internal.detach_screen(s.id) from public.room_screens s
  where s.user_id = p_screen_user and s.removed_at is null;
  insert into public.room_screens (room_id, user_id, how) values (p_room_id, p_screen_user, p_how)
  returning id into v_id;
  perform internal.broadcast(p_room_id, 'room.changed',
    jsonb_build_object('stateVersion', internal.touch(p_room_id)));
  perform internal.track('screen_paired', p_room_id, p_by,
    jsonb_build_object('how', p_how, 'screens', v_count + 1), true);
  return v_id;
end
$$;

create function internal.detach_screen(p_screen_id uuid) returns void
language plpgsql volatile set search_path = ''
as $$
declare
  v_room_id uuid;
begin
  update public.room_screens set removed_at = now()
  where id = p_screen_id and removed_at is null returning room_id into v_room_id;
  if v_room_id is null then return; end if;
  perform internal.broadcast(v_room_id, 'room.changed',
    jsonb_build_object('stateVersion', internal.touch(v_room_id)));
  perform internal.track('screen_unpaired', v_room_id, null, '{}'::jsonb, false);
end
$$;

-- The host types (or scans) the screen's code.
create function public.screen_pair(p_user_id uuid, p_room_id uuid, p_code text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_code public.screen_codes;
begin
  if (internal.host(p_room_id, p_user_id)).id is null then
    raise exception 'not_host' using errcode = '42501';
  end if;
  -- 4 digits are guessable only by trying: a host gets 10 tries in 10 minutes.
  if public.hit_rate_limit('screen-pair:' || p_user_id, 10, 600) then
    raise exception 'screen.error.tooMany' using errcode = 'P0001';
  end if;
  select * into v_code from public.screen_codes
  where code = p_code and expires_at > now() for update;
  if not found then raise exception 'screen.error.wrong' using errcode = 'P0001'; end if;
  delete from public.screen_codes where user_id = v_code.user_id;
  return jsonb_build_object('screenId',
    internal.attach_screen(p_room_id, v_code.user_id, 'code', p_user_id));
end
$$;

-- The host's phone makes a one-time link, for a laptop to open within 10 minutes.
create function public.screen_link_create(p_user_id uuid, p_room_id uuid, p_token_hash bytea) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if (internal.host(p_room_id, p_user_id)).id is null then
    raise exception 'not_host' using errcode = '42501';
  end if;
  if public.hit_rate_limit('screen-link:' || p_user_id, 10, 600) then
    raise exception 'screen.error.tooMany' using errcode = 'P0001';
  end if;
  delete from public.screen_links where expires_at <= now();
  insert into public.screen_links (token_hash, room_id, expires_at)
  values (p_token_hash, p_room_id, now() + interval '10 minutes');
end
$$;

-- The screen opens the link: it works once.
create function public.screen_link_redeem(p_user_id uuid, p_token_hash bytea) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_link public.screen_links;
  v_code text;
begin
  if public.hit_rate_limit('screen-try:' || p_user_id, 20, 3600) then
    raise exception 'screen.error.tooMany' using errcode = 'P0001';
  end if;
  delete from public.screen_links where token_hash = p_token_hash and expires_at > now()
  returning * into v_link;
  if v_link.room_id is null then raise exception 'screen.error.gone' using errcode = 'P0001'; end if;
  perform internal.attach_screen(v_link.room_id, p_user_id, 'link', null);
  select code into v_code from public.rooms where id = v_link.room_id;
  return jsonb_build_object('code', v_code);
end
$$;

-- What a screen watches now, for the pairing screen to move on: the room's code, or null.
create function public.screen_status(p_user_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('code', r.code)
  from public.room_screens s join public.rooms r on r.id = s.room_id
  where s.user_id = p_user_id and s.removed_at is null and r.status <> 'closed'
$$;

-- The host disconnects a screen.
create function public.screen_unpair(p_user_id uuid, p_room_id uuid, p_screen_id uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if (internal.host(p_room_id, p_user_id)).id is null then
    raise exception 'not_host' using errcode = '42501';
  end if;
  perform 1 from public.rooms where id = p_room_id for update;
  perform internal.detach_screen(s.id) from public.room_screens s
  where s.id = p_screen_id and s.room_id = p_room_id and s.removed_at is null;
end
$$;

-- A screen leaves its room by itself (the TV's own Disconnect, or pairing again).
create function public.screen_leave(p_user_id uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform internal.detach_screen(s.id) from public.room_screens s
  where s.user_id = p_user_id and s.removed_at is null;
end
$$;

-- Buttons only: the host shows the question only on the big screen.
create function public.screen_buttons_only(p_user_id uuid, p_room_id uuid, p_on boolean) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if (internal.host(p_room_id, p_user_id)).id is null then
    raise exception 'not_host' using errcode = '42501';
  end if;
  update public.rooms set buttons_only = p_on where id = p_room_id and buttons_only <> p_on;
  if found then
    perform internal.broadcast(p_room_id, 'room.changed',
      jsonb_build_object('stateVersion', internal.touch(p_room_id)));
    perform internal.track('buttons_only_set', p_room_id, p_user_id, jsonb_build_object('on', p_on), true);
  end if;
end
$$;

-- ── Grants ───────────────────────────────────────────────────────────────────
do $$
declare f text;
begin
  foreach f in array array[
    'public.screen_code(uuid)',
    'public.screen_pair(uuid, uuid, text)',
    'public.screen_link_create(uuid, uuid, bytea)',
    'public.screen_link_redeem(uuid, bytea)',
    'public.screen_status(uuid)',
    'public.screen_unpair(uuid, uuid, uuid)',
    'public.screen_leave(uuid)',
    'public.screen_buttons_only(uuid, uuid, boolean)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end
$$;
revoke all on function internal.viewer(uuid) from public, anon, authenticated;
revoke all on function internal.room_snapshot(public.rooms, public.room_players) from public, anon, authenticated;
revoke all on function internal.attach_screen(uuid, uuid, text, uuid) from public, anon, authenticated;
revoke all on function internal.detach_screen(uuid) from public, anon, authenticated;
revoke all on function public.can_watch_room(text) from public, anon;
grant execute on function public.can_watch_room(text) to authenticated;
revoke all on function public.get_screen_snapshot(text) from public, anon;
grant execute on function public.get_screen_snapshot(text) to authenticated;
