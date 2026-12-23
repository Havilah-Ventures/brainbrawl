-- Build 3 · crews and the traveling crown (ADR-0033, design guide §20).
--
-- - crews, crew_members: a lasting group owned by a signed-in adult; members are guests (a
--   nickname and an avatar on an anonymous id). Crown matches need the crew's pilot switch.
-- - crowns, crown_history: the crown as stored, and one row per settled crown match, keyed by
--   the game. History never references games, so deleting old rooms leaves it whole.
-- - crown_shares, crew_rejoins: a public steal link and a one-time seat link, both stored hashed.
-- - Rooms gain a crew and a crown-match mark; games carry the crew when they are crown matches.
-- - The rules live in the engine (`crown@v1`): the server reads crown_match_input, runs
--   settleCrown and writes the result with crown_settle, under a lock on the crown, once per game.
-- - Every table: RLS with no policies, no access from phones; every function: server only.
-- - Retention: a crew 12 months after its last game; members of a crew in use are kept by the
--   30-day clean-up of guests.

-- ── Crews and members ────────────────────────────────────────────────────────
create table public.crews (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (char_length(name) between 2 and 24),
  -- An adult with an account (ADR-0033, ADR-0036): deleting the account deletes their crews.
  owner_id       uuid not null references auth.users on delete cascade,
  -- 8 symbols of the room-code alphabet; the owner can reset it.
  invite_code    text not null unique check (invite_code ~ '^[2-9A-HJKMNPR-Z]{8}$'),
  -- The defence deadline for the next reign, in days (crown@v1: 7 or 14).
  deadline_days  smallint not null default 7 check (deadline_days in (7, 14)),
  -- The pilot switch (ADR-0033): crown matches only for chosen crews. Set by us, not by owners.
  crowns_on      boolean not null default false,
  created_at     timestamptz not null default now(),
  last_game_at   timestamptz
);
create index crews_owner on public.crews (owner_id);
create index crews_idle on public.crews (coalesce(last_game_at, created_at));

create table public.crew_members (
  id                uuid primary key default gen_random_uuid(),
  crew_id           uuid not null references public.crews on delete cascade,
  -- The anonymous id holding the seat. Null once that user is gone: shown as "Former member".
  user_id           uuid references auth.users on delete set null,
  nickname          text not null check (char_length(nickname) between 2 and 16),
  nickname_key      text not null check (char_length(nickname_key) between 2 and 16),
  avatar            jsonb not null check (avatar ->> 'kind' = 'preset' and avatar ? 'presetId'),
  status            text not null default 'active' check (status in ('active', 'left', 'removed')),
  joined_at         timestamptz not null default now(),
  left_at           timestamptz,
  -- The running record (ADR-0033), counted when a crown match settles. Not scores: sums of them.
  games_played      integer not null default 0,
  wins              integer not null default 0,
  total_points      bigint not null default 0,
  crowns_won        integer not null default 0,
  steals            integer not null default 0,
  defences          integer not null default 0,
  longest_reign_ms  bigint not null default 0,
  check ((status = 'active') = (left_at is null))
);
create unique index crew_members_name on public.crew_members (crew_id, nickname_key) where status = 'active';
create unique index crew_members_user on public.crew_members (crew_id, user_id) where status = 'active';
create index crew_members_by_user on public.crew_members (user_id) where status = 'active';

-- ── The crown and its history ────────────────────────────────────────────────
create table public.crowns (
  crew_id     uuid primary key references public.crews on delete cascade,
  holder_id   uuid references public.crew_members,
  held_since  timestamptz,
  defend_by   timestamptz,
  defences    integer not null default 0 check (defences >= 0),
  reign_days  smallint check (reign_days in (7, 14)),
  -- +1 on every change: a settle computed from an older crown is refused and redone.
  version     integer not null default 0,
  check ((holder_id is null) = (held_since is null)
         and (holder_id is null) = (defend_by is null)
         and (holder_id is null) = (reign_days is null))
);

create table public.crown_history (
  -- One row per settled crown match: a match settles once. Not a reference: rooms are deleted
  -- after 30 days, the history stays.
  game_id          uuid primary key,
  crew_id          uuid not null references public.crews on delete cascade,
  ruleset_version  smallint not null,
  kind             text not null check (kind in ('claimed', 'stolen', 'defended', 'absent', 'void')),
  void_reason      text check (void_reason in ('questions', 'members', 'unfinished', 'noScore')),
  winner_id        uuid references public.crew_members,
  previous_id      uuid references public.crew_members,
  up_for_grabs     boolean not null,
  margin           integer,
  ended_reign_ms   bigint,
  -- The holder's defences after this match.
  defences         integer not null default 0,
  settled_at       timestamptz not null default now(),
  check ((kind = 'void') = (void_reason is not null)),
  check ((kind in ('claimed', 'stolen', 'defended')) = (winner_id is not null))
);
create index crown_history_crew on public.crown_history (crew_id, settled_at desc);

-- ── Steal links and rejoin links ─────────────────────────────────────────────
create table public.crown_shares (
  id           uuid primary key default gen_random_uuid(),
  token_hash   bytea not null unique check (octet_length(token_hash) = 32),
  crew_id      uuid not null references public.crews on delete cascade,
  game_id      uuid not null references public.crown_history on delete cascade,
  -- The one question the reader plays (ADR-0033): a round of that match.
  question_id  uuid not null references public.questions,
  -- Names are copied only when the sharer ticked Show names; otherwise there are none to leak.
  winner_name  text check (char_length(winner_name) between 2 and 16),
  holder_name  text check (char_length(holder_name) between 2 and 16),
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null
);
create index crown_shares_expiry on public.crown_shares (expires_at);

create table public.crew_rejoins (
  id          uuid primary key default gen_random_uuid(),
  member_id   uuid not null references public.crew_members on delete cascade,
  token_hash  bytea not null unique check (octet_length(token_hash) = 32),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  used_at     timestamptz
);
create index crew_rejoins_member on public.crew_rejoins (member_id);

alter table public.crews         enable row level security;
alter table public.crew_members  enable row level security;
alter table public.crowns        enable row level security;
alter table public.crown_history enable row level security;
alter table public.crown_shares  enable row level security;
alter table public.crew_rejoins  enable row level security;
revoke all on public.crews, public.crew_members, public.crowns, public.crown_history,
              public.crown_shares, public.crew_rejoins from anon, authenticated;
grant all on public.crews, public.crew_members, public.crowns, public.crown_history,
             public.crown_shares, public.crew_rejoins to service_role;

-- ── Rooms and games ──────────────────────────────────────────────────────────
-- A room may belong to a crew: a crown room, or a quick game whose host started a crew from it.
alter table public.rooms
  add column crew_id uuid references public.crews on delete set null,
  add column crown_match boolean not null default false,
  add constraint rooms_crown_has_crew check (not crown_match or crew_id is not null);
-- One live crown match per crew (ADR-0033).
create unique index rooms_crown_live on public.rooms (crew_id) where crown_match and status <> 'closed';

-- The crew of a crown match, fixed when the game starts. Null for every other game.
alter table public.games add column crew_id uuid references public.crews on delete set null;
create index games_crown on public.games (crew_id, started_at) where crew_id is not null;

-- ── Analytics (ADR-0025, ADR-0033) ───────────────────────────────────────────
alter table public.game_events drop constraint game_events_mode_check;
alter table public.game_events add constraint game_events_mode_check
  check (mode in ('room', 'daily', 'challenge', 'solo', 'account', 'crew'));
alter table public.game_events drop constraint game_events_room_or_daily;
alter table public.game_events add constraint game_events_room_or_daily
  check (room_id is not null or mode in ('daily', 'challenge', 'account', 'crew'));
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
    'crown_up_for_grabs_seen', 'crown_share_created', 'crown_share_opened', 'crown_share_answered'
  )
);

-- Appends one crew event. Never carries a name, a nickname or a code. Never breaks its action.
create function internal.track_crew(p_type text, p_user_id uuid, p_payload jsonb) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  insert into public.game_events (type, payload, state_version, user_id, lang, country, mode)
  values (p_type, p_payload, 0, p_user_id,
    internal.header('x-qc-lang', '^[a-z]{2,3}(-([A-Z]{2}|[A-Z][a-z]{3}|[0-9]{3}))?$'),
    internal.header('x-qc-country', '^[A-Z]{2}$'),
    'crew');
exception when others then
  raise warning 'analytics event % not recorded: %', p_type, sqlerrm;
end
$$;

-- ── Helpers ──────────────────────────────────────────────────────────────────
create function internal.new_crew_code() returns text
language plpgsql volatile set search_path = ''
as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKMNPRSTUVWXYZ';
  code text := '';
  b int;
begin
  while char_length(code) < 8 loop
    b := get_byte(extensions.gen_random_bytes(1), 0);
    if b < 240 then code := code || substr(alphabet, b % 30 + 1, 1); end if;
  end loop;
  return code;
end
$$;

-- The caller's active seat in a crew, or null.
create function internal.crew_seat(p_crew_id uuid, p_user_id uuid) returns public.crew_members
language sql stable set search_path = ''
as $$
  select * from public.crew_members
  where crew_id = p_crew_id and user_id = p_user_id and status = 'active'
$$;

-- A new seat, mapping the uniqueness indexes to the copy the phone shows. Full at 200.
create function internal.insert_member(
  p_crew_id uuid, p_user_id uuid, p_nickname text, p_nickname_key text, p_avatar jsonb
) returns public.crew_members
language plpgsql volatile set search_path = ''
as $$
declare
  v public.crew_members;
  v_constraint text;
begin
  perform 1 from public.crews where id = p_crew_id for update;
  if (select count(*) from public.crew_members where crew_id = p_crew_id and status = 'active') >= 200 then
    raise exception 'crew.join.full' using errcode = 'P0001';
  end if;
  insert into public.crew_members (crew_id, user_id, nickname, nickname_key, avatar)
  values (p_crew_id, p_user_id, p_nickname, p_nickname_key, p_avatar)
  returning * into v;
  return v;
exception when unique_violation then
  get stacked diagnostics v_constraint = constraint_name;
  if v_constraint = 'crew_members_name' then
    raise exception 'crew.join.nameTaken' using errcode = 'P0001';
  end if;
  raise;
end
$$;

-- The crown as the engine reads it (contracts CrownState), times in milliseconds.
create function internal.crown_json(c public.crowns) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'holder', c.holder_id, 'heldSince', internal.ms(c.held_since), 'defendBy', internal.ms(c.defend_by),
    'defences', c.defences, 'reignDays', c.reign_days)
$$;

-- A member as the crew screens show them. A seat whose user is gone, or who left, is "former".
create function internal.member_json(m public.crew_members) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'memberId', m.id, 'nickname', m.nickname, 'avatar', m.avatar,
    'former', m.status <> 'active' or m.user_id is null, 'joinedAt', internal.ms(m.joined_at),
    'gamesPlayed', m.games_played, 'wins', m.wins, 'totalPoints', m.total_points,
    'crownsWon', m.crowns_won, 'steals', m.steals, 'defences', m.defences,
    'longestReignMs', m.longest_reign_ms)
$$;

-- Every player of a crown match with their crew seat: a member is eligible when their seat is
-- older than the game and they played from question 1 (ADR-0033). Guests come back with no seat.
create function internal.crown_players(p_game_id uuid)
returns table (member_id uuid, first_round smallint, rank smallint, score integer, joined_at timestamptz)
language sql stable set search_path = ''
as $$
  select cm.id, gp.first_round_no, gp.rank, gp.score, cm.joined_at
  from public.games g
  join public.game_players gp on gp.game_id = g.id
  join public.room_players rp on rp.id = gp.player_id
  left join public.crew_members cm
    on cm.crew_id = g.crew_id and cm.user_id = rp.user_id and cm.status = 'active'
   and cm.joined_at <= g.started_at
  where g.id = p_game_id
$$;

-- ── Crew functions (server only; p_user_id comes from the verified session) ──
-- Starts a crew with its owner's seat. The owner has an account (the server checks the age rule
-- before Google opens, ADR-0036). From a quick game's results, p_room_id ties that room to the
-- crew, so its players are offered to join (design guide §20, C3).
create function public.crew_create(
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
  end if;
  perform internal.track_crew('crew_created', p_user_id,
    jsonb_build_object('fromRoom', p_room_id is not null, 'deadlineDays', v_crew.deadline_days));
  return jsonb_build_object('crewId', v_crew.id, 'inviteCode', v_crew.invite_code);
exception when check_violation then
  raise exception 'crew.error.invalid' using errcode = '22023';
end
$$;

-- What the Join screen shows before joining (C4): the crew name, the holder and the member count.
-- A wrong code returns null; tries are limited per user.
create function public.crew_preview(p_user_id uuid, p_code text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare v public.crews;
begin
  if public.hit_rate_limit('crew-try:' || p_user_id, 20, 3600) then
    raise exception 'crew.error.tooMany' using errcode = 'P0001';
  end if;
  select * into v from public.crews where invite_code = upper(p_code);
  if not found then return null; end if;
  return jsonb_build_object(
    'crewId', v.id, 'name', v.name,
    'members', (select count(*) from public.crew_members where crew_id = v.id and status = 'active'),
    'holder', (select jsonb_build_object('nickname', m.nickname, 'avatar', m.avatar)
               from public.crowns c join public.crew_members m on m.id = c.holder_id
               where c.crew_id = v.id),
    'isMember', (internal.crew_seat(v.id, p_user_id)).id is not null);
end
$$;

-- Joins a crew by its code, or from the results of a game in a room tied to the crew. Already a
-- member: returns the crew, changing nothing.
create function public.crew_join(
  p_user_id uuid, p_code text, p_room_id uuid, p_nickname text, p_nickname_key text, p_avatar jsonb
) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_crew_id uuid;
  v_how text;
begin
  if p_room_id is not null then
    select r.crew_id into v_crew_id from public.rooms r
    where r.id = p_room_id
      and exists (select 1 from public.room_players rp where rp.room_id = r.id and rp.user_id = p_user_id);
    v_how := 'results';
  else
    if public.hit_rate_limit('crew-try:' || p_user_id, 20, 3600) then
      raise exception 'crew.error.tooMany' using errcode = 'P0001';
    end if;
    select id into v_crew_id from public.crews where invite_code = upper(p_code);
    v_how := 'code';
  end if;
  if v_crew_id is null then
    raise exception 'crew.join.wrong' using errcode = 'P0001';
  end if;
  if (internal.crew_seat(v_crew_id, p_user_id)).id is null then
    perform internal.insert_member(v_crew_id, p_user_id, p_nickname, p_nickname_key, p_avatar);
    perform internal.track_crew('crew_joined', p_user_id, jsonb_build_object('how', v_how));
  end if;
  return jsonb_build_object('crewId', v_crew_id);
exception when check_violation then
  raise exception 'crew.error.invalid' using errcode = '22023';
end
$$;

-- The caller's crews, most urgent crown first: up for grabs, then the shortest clock (C1, C7).
create function public.crew_list(p_user_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(x.item order by x.urgency, x.defend_by nulls last, x.name), '[]'::jsonb)
  from (
    select jsonb_build_object(
             'crewId', cr.id, 'name', cr.name, 'isOwner', cr.owner_id = p_user_id,
             'crownsOn', cr.crowns_on, 'crown', internal.crown_json(c),
             'holder', (select jsonb_build_object('nickname', h.nickname, 'avatar', h.avatar,
                                                  'isMe', h.user_id = p_user_id)
                        from public.crew_members h where h.id = c.holder_id),
             'now', internal.ms(now())) as item,
           case when c.defend_by < now() then 0 when c.holder_id is not null then 1 else 2 end as urgency,
           c.defend_by, cr.name
    from public.crew_members m
    join public.crews cr on cr.id = m.crew_id
    join public.crowns c on c.crew_id = cr.id
    where m.user_id = p_user_id and m.status = 'active'
  ) x
$$;

-- A crew's home (C5), members only: the crew, the crown, members ranked by crowns then points.
create function public.crew_load(p_user_id uuid, p_crew_id uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_crew public.crews;
  v_me public.crew_members := internal.crew_seat(p_crew_id, p_user_id);
begin
  if v_me.id is null then raise exception 'not_a_member' using errcode = '42501'; end if;
  select * into v_crew from public.crews where id = p_crew_id;
  return jsonb_build_object(
    'crewId', v_crew.id, 'name', v_crew.name, 'isOwner', v_crew.owner_id = p_user_id,
    'inviteCode', v_crew.invite_code, 'deadlineDays', v_crew.deadline_days, 'crownsOn', v_crew.crowns_on,
    'meId', v_me.id, 'now', internal.ms(now()),
    'crown', (select internal.crown_json(c) from public.crowns c where c.crew_id = p_crew_id),
    'liveRoomCode', (select r.code from public.rooms r
                     where r.crew_id = p_crew_id and r.crown_match and r.status <> 'closed'),
    'members', (select coalesce(jsonb_agg(internal.member_json(m)
                                          order by m.crowns_won desc, m.total_points desc, m.joined_at), '[]')
                from public.crew_members m where m.crew_id = p_crew_id and m.status = 'active'));
end
$$;

-- Crown history (C10), members only: every settled match that moved or kept the crown, newest first.
create function public.crew_history(p_user_id uuid, p_crew_id uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (internal.crew_seat(p_crew_id, p_user_id)).id is null then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
             'kind', h.kind, 'upForGrabs', h.up_for_grabs, 'margin', h.margin,
             'endedReignMs', h.ended_reign_ms, 'defences', h.defences, 'settledAt', internal.ms(h.settled_at),
             'winner', (select internal.member_json(m) from public.crew_members m where m.id = h.winner_id),
             'previous', (select internal.member_json(m) from public.crew_members m where m.id = h.previous_id))
           order by h.settled_at desc), '[]'::jsonb)
    from public.crown_history h
    where h.crew_id = p_crew_id and h.kind in ('claimed', 'stolen', 'defended'));
end
$$;

-- Leaving: the seat becomes "Former member" in history; a leaving holder leaves the crown vacant
-- at once (ADR-0033, engine crownAfterLeaving). The owner can't leave: they delete the crew.
create function internal.end_seat(p_member public.crew_members, p_status text) returns void
language plpgsql volatile set search_path = ''
as $$
begin
  update public.crowns
  set holder_id = null, held_since = null, defend_by = null, defences = 0, reign_days = null,
      version = version + 1
  where crew_id = p_member.crew_id and holder_id = p_member.id;
  update public.crew_members set status = p_status, left_at = now() where id = p_member.id;
  delete from public.crew_rejoins where member_id = p_member.id;
end
$$;

create function public.crew_leave(p_user_id uuid, p_crew_id uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare v_me public.crew_members := internal.crew_seat(p_crew_id, p_user_id);
begin
  if v_me.id is null then raise exception 'not_a_member' using errcode = '42501'; end if;
  if exists (select 1 from public.crews where id = p_crew_id and owner_id = p_user_id) then
    raise exception 'crew.error.ownerLeaves' using errcode = 'P0001';
  end if;
  perform 1 from public.crowns where crew_id = p_crew_id for update;
  perform internal.end_seat(v_me, 'left');
end
$$;

-- The owner's tools (C6). Each checks ownership first.
create function internal.owned(p_crew_id uuid, p_user_id uuid) returns void
language plpgsql stable set search_path = ''
as $$
begin
  if not exists (select 1 from public.crews where id = p_crew_id and owner_id = p_user_id) then
    raise exception 'not_owner' using errcode = '42501';
  end if;
end
$$;

create function public.crew_rename(p_user_id uuid, p_crew_id uuid, p_name text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform internal.owned(p_crew_id, p_user_id);
  update public.crews set name = p_name where id = p_crew_id;
exception when check_violation then
  raise exception 'crew.error.invalid' using errcode = '22023';
end
$$;

-- The deadline for the next reign; the current reign keeps its own (engine settleCrown).
create function public.crew_set_deadline(p_user_id uuid, p_crew_id uuid, p_days smallint) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform internal.owned(p_crew_id, p_user_id);
  update public.crews set deadline_days = p_days where id = p_crew_id;
exception when check_violation then
  raise exception 'crew.error.invalid' using errcode = '22023';
end
$$;

create function public.crew_reset_code(p_user_id uuid, p_crew_id uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare v_code text;
begin
  perform internal.owned(p_crew_id, p_user_id);
  for attempt in 1..5 loop
    begin
      update public.crews set invite_code = internal.new_crew_code() where id = p_crew_id
      returning invite_code into v_code;
      return v_code;
    exception when unique_violation then
      if attempt = 5 then raise; end if;
    end;
  end loop;
  return v_code;
end
$$;

-- Deletes the crew, its crown, history, shares and seats, now.
create function public.crew_delete(p_user_id uuid, p_crew_id uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform internal.owned(p_crew_id, p_user_id);
  delete from public.crews where id = p_crew_id;
end
$$;

create function public.crew_member_rename(
  p_user_id uuid, p_crew_id uuid, p_member_id uuid, p_nickname text, p_nickname_key text
) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform internal.owned(p_crew_id, p_user_id);
  update public.crew_members set nickname = p_nickname, nickname_key = p_nickname_key
  where id = p_member_id and crew_id = p_crew_id and status = 'active';
  if not found then raise exception 'crew.error.noMember' using errcode = 'P0001'; end if;
exception
  when unique_violation then raise exception 'crew.join.nameTaken' using errcode = 'P0001';
  when check_violation then raise exception 'crew.error.invalid' using errcode = '22023';
end
$$;

create function public.crew_member_remove(p_user_id uuid, p_crew_id uuid, p_member_id uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare v public.crew_members;
begin
  perform internal.owned(p_crew_id, p_user_id);
  select * into v from public.crew_members
  where id = p_member_id and crew_id = p_crew_id and status = 'active';
  if not found or v.user_id = p_user_id then
    raise exception 'crew.error.noMember' using errcode = 'P0001';
  end if;
  perform 1 from public.crowns where crew_id = p_crew_id for update;
  perform internal.end_seat(v, 'removed');
end
$$;

-- A one-time link restoring a member's seat on a new phone: 24 hours, stored as an HMAC made by
-- the server. A new link replaces an unused one.
create function public.crew_rejoin_create(
  p_user_id uuid, p_crew_id uuid, p_member_id uuid, p_token_hash bytea
) returns timestamptz
language plpgsql volatile security definer set search_path = ''
as $$
declare v_expires timestamptz := now() + interval '24 hours';
begin
  perform internal.owned(p_crew_id, p_user_id);
  if not exists (select 1 from public.crew_members
                 where id = p_member_id and crew_id = p_crew_id and status = 'active') then
    raise exception 'crew.error.noMember' using errcode = 'P0001';
  end if;
  delete from public.crew_rejoins where member_id = p_member_id and used_at is null;
  insert into public.crew_rejoins (member_id, token_hash, expires_at)
  values (p_member_id, p_token_hash, v_expires);
  return v_expires;
exception when check_violation or unique_violation then
  raise exception 'crew.error.invalid' using errcode = '22023';
end
$$;

-- The new phone takes the seat: its name, avatar and record move with it.
create function public.crew_rejoin_redeem(p_user_id uuid, p_token_hash bytea) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_link public.crew_rejoins;
  v_member public.crew_members;
begin
  if public.hit_rate_limit('crew-try:' || p_user_id, 20, 3600) then
    raise exception 'crew.error.tooMany' using errcode = 'P0001';
  end if;
  select * into v_link from public.crew_rejoins
  where token_hash = p_token_hash and used_at is null and expires_at > now() for update;
  if not found then raise exception 'crew.rejoin.gone' using errcode = 'P0001'; end if;
  select * into v_member from public.crew_members where id = v_link.member_id and status = 'active';
  if not found then raise exception 'crew.rejoin.gone' using errcode = 'P0001'; end if;
  if exists (select 1 from public.crew_members
             where crew_id = v_member.crew_id and user_id = p_user_id and status = 'active'
               and id <> v_member.id) then
    raise exception 'crew.rejoin.seated' using errcode = 'P0001';
  end if;
  update public.crew_members set user_id = p_user_id where id = v_member.id;
  update public.crew_rejoins set used_at = now() where id = v_link.id;
  return jsonb_build_object('crewId', v_member.crew_id);
end
$$;

-- ── Crown matches ────────────────────────────────────────────────────────────
-- What the engine's canStartCrownMatch needs: a live crown room, and crown games started today
-- (UTC) by the crew.
create function public.crown_match_counts(p_user_id uuid, p_crew_id uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (internal.crew_seat(p_crew_id, p_user_id)).id is null then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'crownsOn', (select crowns_on from public.crews where id = p_crew_id),
    'liveRoomCode', (select r.code from public.rooms r
                     where r.crew_id = p_crew_id and r.crown_match and r.status <> 'closed'),
    'startedToday', (select count(*) from public.games g
                     where g.crew_id = p_crew_id
                       and g.started_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'));
end
$$;

-- create_room gains p_crew_id: a crown room, opened by any member of a crew with crowns on
-- (ADR-0033's note of 2026-12-23). The old signature goes, so there is one way in.
drop function public.create_room(uuid, jsonb, text, text, jsonb, boolean);

create function public.create_room(
  p_user_id uuid, p_settings jsonb, p_nickname text, p_nickname_key text, p_avatar jsonb,
  p_solo boolean default false, p_crew_id uuid default null
) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_room public.rooms;
  v_player public.room_players;
  v_version bigint;
begin
  if p_crew_id is not null then
    if p_solo or (internal.crew_seat(p_crew_id, p_user_id)).id is null then
      raise exception 'not_a_member' using errcode = '42501';
    end if;
    if not (select crowns_on from public.crews where id = p_crew_id) then
      raise exception 'crew.error.crownsOff' using errcode = 'P0001';
    end if;
  end if;
  for attempt in 1..5 loop
    begin
      insert into public.rooms (code, settings, created_by, solo, crew_id, crown_match)
      values (internal.new_room_code(), p_settings, p_user_id, p_solo, p_crew_id, p_crew_id is not null)
      returning * into v_room;
      exit;
    exception when unique_violation then
      if exists (select 1 from public.rooms r
                 where r.crew_id = p_crew_id and r.crown_match and r.status <> 'closed') then
        raise exception 'setup.crown.open' using errcode = 'P0001';
      end if;
      if attempt = 5 then raise; end if;
    end;
  end loop;

  v_player := internal.insert_player(v_room.id, p_user_id, p_nickname, p_nickname_key, p_avatar);
  update public.rooms set host_player_id = v_player.id where id = v_room.id;
  v_version := internal.touch(v_room.id);
  perform internal.log(v_room.id, 'room.created',
    jsonb_build_object('settings', p_settings, 'solo', p_solo, 'crown', p_crew_id is not null), v_version,
    p_player_id => v_player.id);
  return jsonb_build_object('roomId', v_room.id, 'code', v_room.code, 'playerId', v_player.id,
    'stateVersion', v_version);
end
$$;

-- start_game marks a crown match: the server passes `crownMatch` in the plan after the engine's
-- canStartCrownMatch said yes; the room must be a crown room of a crew with crowns on. A rematch
-- past the day's limit plays as an ordinary game.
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
      'settings', v_game.settings, 'players', to_jsonb(v_players), 'seed', v_game.seed,
      'crown', v_crew_id is not null),
    v_version, p_game_id => v_game.id);
  perform internal.broadcast(p_room_id, 'game.started', jsonb_build_object('stateVersion', v_version));
  return jsonb_build_object('gameId', v_game.id, 'stateVersion', v_version);
end
$$;

-- What the engine's settleCrown reads (contracts CrownState and the engine's CrownMatch), and
-- whether the match is already settled. Server only.
create function public.crown_match_input(p_game_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'gameId', g.id, 'crewId', g.crew_id,
    'settled', exists (select 1 from public.crown_history h where h.game_id = g.id),
    'crown', internal.crown_json(c), 'crownVersion', c.version, 'deadlineDays', cr.deadline_days,
    'match', jsonb_build_object(
      'questionCount', g.question_count, 'finished', g.status = 'finished',
      'startedAt', internal.ms(g.started_at),
      'finishedAt', internal.ms(coalesce(g.finished_at, r.last_activity_at, g.started_at)),
      'players', (select coalesce(jsonb_agg(jsonb_build_object(
                    'memberId', p.member_id, 'firstRound', p.first_round, 'rank', p.rank, 'score', p.score,
                    'joinedCrewAt', coalesce(internal.ms(p.joined_at), 0))), '[]')
                  from internal.crown_players(g.id) p)))
  from public.games g
  join public.rooms r on r.id = g.room_id
  join public.crews cr on cr.id = g.crew_id
  join public.crowns c on c.crew_id = g.crew_id
  where g.id = p_game_id and g.status in ('finished', 'abandoned')
$$;

-- Writes the engine's CrownResult for one crown match, in one transaction under the crown's lock.
-- Returns 'settled' when it was already settled (a match settles once) and raises crown.stale when
-- the crown changed since the input was read: the server reads again and reruns the engine.
create function public.crown_settle(
  p_game_id uuid, p_crown_version integer, p_ruleset_version smallint, p_result jsonb
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_game public.games;
  v_crown public.crowns;
  v_state jsonb := p_result -> 'state';
  v_kind text := p_result ->> 'kind';
  v_winner uuid := (p_result ->> 'winner')::uuid;
  v_previous uuid := (p_result ->> 'previousHolder')::uuid;
  v_top smallint;
begin
  select * into v_game from public.games where id = p_game_id;
  if not found or v_game.crew_id is null or v_game.status not in ('finished', 'abandoned') then
    raise exception 'crown.notAMatch' using errcode = '22023';
  end if;
  select * into v_crown from public.crowns where crew_id = v_game.crew_id for update;
  if exists (select 1 from public.crown_history where game_id = p_game_id) then
    return 'settled';
  end if;
  if v_crown.version <> p_crown_version then
    raise exception 'crown.stale' using errcode = '40001';
  end if;
  -- A winner is an eligible member of this match: never a guest, a late joiner or someone else.
  if v_winner is not null and not exists (
       select 1 from internal.crown_players(p_game_id) p where p.member_id = v_winner and p.first_round = 1) then
    raise exception 'crown.notEligible' using errcode = '22023';
  end if;

  insert into public.crown_history (game_id, crew_id, ruleset_version, kind, void_reason, winner_id,
                                    previous_id, up_for_grabs, margin, ended_reign_ms, defences)
  values (p_game_id, v_game.crew_id, p_ruleset_version, v_kind, p_result ->> 'voidReason', v_winner,
          v_previous, (p_result ->> 'upForGrabs')::boolean, (p_result ->> 'margin')::int,
          (p_result ->> 'endedReignMs')::bigint, (v_state ->> 'defences')::int);

  if v_kind in ('claimed', 'stolen', 'defended') then
    update public.crowns set
      holder_id = (v_state ->> 'holder')::uuid,
      held_since = to_timestamp((v_state ->> 'heldSince')::bigint / 1000.0),
      defend_by = to_timestamp((v_state ->> 'defendBy')::bigint / 1000.0),
      defences = (v_state ->> 'defences')::int,
      reign_days = (v_state ->> 'reignDays')::smallint,
      version = version + 1
    where crew_id = v_game.crew_id;
  end if;

  -- The running record of every eligible member of a match that counted.
  if v_kind <> 'void' then
    select min(p.rank) into v_top from internal.crown_players(p_game_id) p
    where p.member_id is not null and p.first_round = 1;
    update public.crew_members m set
      games_played = m.games_played + 1,
      total_points = m.total_points + p.score,
      wins = m.wins + (p.rank = v_top)::int
    from internal.crown_players(p_game_id) p
    where m.id = p.member_id and p.first_round = 1;
    update public.crew_members set
      crowns_won = crowns_won + (v_kind in ('claimed', 'stolen'))::int,
      steals = steals + (v_kind = 'stolen')::int,
      defences = defences + (v_kind = 'defended')::int
    where id = v_winner;
    update public.crew_members
    set longest_reign_ms = greatest(longest_reign_ms, (p_result ->> 'endedReignMs')::bigint)
    where id = v_previous and p_result ->> 'endedReignMs' is not null;
  end if;
  update public.crews set last_game_at = now() where id = v_game.crew_id;

  if v_kind in ('claimed', 'stolen', 'defended') then
    perform internal.track_crew('crown_' || v_kind, null, jsonb_build_object(
      'upForGrabs', (p_result ->> 'upForGrabs')::boolean, 'margin', (p_result ->> 'margin')::int,
      'defences', (v_state ->> 'defences')::int));
  end if;
  return 'ok';
end
$$;

-- Finished crown matches that have no history row, oldest first: the hourly sweep settles them
-- if settling failed when the game ended (ADR-0033).
create function public.crown_unsettled(p_limit integer) returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select g.id from public.games g
  where g.crew_id is not null and g.status in ('finished', 'abandoned')
    and not exists (select 1 from public.crown_history h where h.game_id = g.id)
  order by coalesce(g.finished_at, g.started_at)
  limit least(greatest(p_limit, 1), 100)
$$;

-- The crown moment (C9) as every phone in the room reads it: the result and the names of the
-- crew members it is about. Players of that game only.
create function public.crown_moment(p_user_id uuid, p_game_id uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.game_players gp
                 join public.room_players rp on rp.id = gp.player_id
                 where gp.game_id = p_game_id and rp.user_id = p_user_id) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object(
      'kind', h.kind, 'voidReason', h.void_reason, 'upForGrabs', h.up_for_grabs, 'margin', h.margin,
      'endedReignMs', h.ended_reign_ms, 'defences', h.defences,
      'winner', (select internal.member_json(m) from public.crew_members m where m.id = h.winner_id),
      'previous', (select internal.member_json(m) from public.crew_members m where m.id = h.previous_id))
    from public.crown_history h where h.game_id = p_game_id);
end
$$;

-- ── Shared steals (C10) ──────────────────────────────────────────────────────
-- A player of the match shares it: a claim or a steal, for 30 days. Names are copied only with
-- Show names. The question is that match's last round.
create function public.crown_share_create(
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
          (select r.question_id from public.rounds r where r.game_id = p_game_id order by r.round_no desc limit 1),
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

-- The public steal page: no ids, names only if the sharer allowed them. Null once expired.
create function public.crown_share_load(p_token_hash bytea) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare v public.crown_shares;
begin
  select * into v from public.crown_shares where token_hash = p_token_hash and expires_at > now();
  if not found then return null; end if;
  perform internal.track_crew('crown_share_opened', null, '{}');
  return jsonb_build_object(
    'kind', (select h.kind from public.crown_history h where h.game_id = v.game_id),
    'winnerName', v.winner_name, 'holderName', v.holder_name,
    'questionId', v.question_id, 'expiresAt', internal.ms(v.expires_at));
end
$$;

-- Crew events the screens record: the crown seen up for grabs, a shared steal answered.
create function public.crew_track(p_user_id uuid, p_type text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if p_type not in ('crown_up_for_grabs_seen', 'crown_share_answered') then
    raise exception 'crew.error.invalid' using errcode = '22023';
  end if;
  perform internal.track_crew(p_type, p_user_id, '{}');
end
$$;

-- ── Retention (ADR-0033) ─────────────────────────────────────────────────────
create or replace function internal.delete_old_data() returns void
language sql volatile set search_path = ''
as $$
  delete from public.rooms where last_activity_at < now() - interval '30 days';
  delete from public.daily_attempts where started_at < now() - interval '30 days';
  delete from public.game_events where room_id is null and created_at < now() - interval '30 days';
  delete from public.identity_moves
  where coalesce(used_at, taken_back_at) < now() - interval '24 hours'
     or created_at < now() - interval '30 days';
  -- Crews 12 months after their last game (or their start, if they never played).
  delete from public.crews where coalesce(last_game_at, created_at) < now() - interval '12 months';
  delete from public.crown_shares where expires_at < now();
  delete from public.crew_rejoins
  where expires_at < now() - interval '24 hours' or used_at < now() - interval '24 hours';
  -- Guests nobody has seen for 30 days, unless they hold an active seat in a crew still in use.
  delete from auth.users u
  where u.is_anonymous
    and u.created_at < now() - interval '30 days'
    and coalesce(u.last_sign_in_at, u.created_at) < now() - interval '30 days'
    and not exists (select 1 from public.room_players rp
                    where rp.user_id = u.id and rp.last_seen_at >= now() - interval '30 days')
    and not exists (select 1 from public.rooms r
                    where r.created_by = u.id and r.last_activity_at >= now() - interval '30 days')
    and not exists (select 1 from public.daily_players dp
                    where dp.user_id = u.id and dp.last_seen_at >= now() - interval '30 days')
    and not exists (select 1 from public.identity_moves m
                    where m.user_id = u.id and m.created_at >= now() - interval '30 days')
    and not exists (select 1 from public.crew_members cm join public.crews c on c.id = cm.crew_id
                    where cm.user_id = u.id and cm.status = 'active'
                      and coalesce(c.last_game_at, c.created_at) >= now() - interval '12 months');
  -- Accounts unused for 24 months (ADR-0036).
  delete from auth.users u
  where not u.is_anonymous
    and greatest(u.created_at, u.last_sign_in_at,
                 (select a.last_seen_at from public.accounts a where a.user_id = u.id),
                 (select dp.last_seen_at from public.daily_players dp where dp.user_id = u.id),
                 (select max(rp.last_seen_at) from public.room_players rp where rp.user_id = u.id))
        < now() - interval '24 months';
$$;

-- ── Grants: every function above is for the server alone ────────────────────
do $$
declare f text;
begin
  foreach f in array array[
    'public.crew_create(uuid, text, smallint, text, text, jsonb, uuid)',
    'public.crew_preview(uuid, text)',
    'public.crew_join(uuid, text, uuid, text, text, jsonb)',
    'public.crew_list(uuid)',
    'public.crew_load(uuid, uuid)',
    'public.crew_history(uuid, uuid)',
    'public.crew_leave(uuid, uuid)',
    'public.crew_rename(uuid, uuid, text)',
    'public.crew_set_deadline(uuid, uuid, smallint)',
    'public.crew_reset_code(uuid, uuid)',
    'public.crew_delete(uuid, uuid)',
    'public.crew_member_rename(uuid, uuid, uuid, text, text)',
    'public.crew_member_remove(uuid, uuid, uuid)',
    'public.crew_rejoin_create(uuid, uuid, uuid, bytea)',
    'public.crew_rejoin_redeem(uuid, bytea)',
    'public.crown_match_counts(uuid, uuid)',
    'public.create_room(uuid, jsonb, text, text, jsonb, boolean, uuid)',
    'public.crown_match_input(uuid)',
    'public.crown_settle(uuid, integer, smallint, jsonb)',
    'public.crown_unsettled(integer)',
    'public.crown_moment(uuid, uuid)',
    'public.crown_share_create(uuid, uuid, bytea, boolean)',
    'public.crown_share_load(bytea)',
    'public.crew_track(uuid, text)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end
$$;
revoke all on function internal.track_crew(text, uuid, jsonb) from public, anon, authenticated;
