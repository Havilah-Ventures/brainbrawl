-- Phase 1 · milestone 1.2a: rooms and the people in them (docs/tech/04-data-model.md#rooms-and-players).
-- Players never touch these tables: they read through the functions in the read_functions migration,
-- and the server writes through the functions added in milestone 1.2b.

-- Helpers the functions share. Not exposed through the API (only public is), and nobody may call them
-- directly; security-definer functions use them as their owner.
create schema internal;
revoke all on schema internal from public, anon, authenticated, service_role;

-- Epoch milliseconds: how every time leaves the database (contracts use numbers, not strings).
create function internal.ms(t timestamptz) returns bigint
language sql immutable set search_path = ''
as $$ select floor(extract(epoch from t) * 1000)::bigint $$;

create table public.rooms (
  id                uuid primary key default gen_random_uuid(),
  -- 30 symbols: no 0/O/Q, 1/I/L (contracts ROOM_CODE_ALPHABET)
  code              text not null check (code ~ '^[2-9A-HJKMNPR-Z]{6}$'),
  status            text not null default 'lobby' check (status in ('lobby', 'playing', 'results', 'closed')),
  host_player_id    uuid,
  -- contracts GameSettings, validated whole by the server; the check is a second line of defence
  settings          jsonb not null check (
                      jsonb_typeof(settings) = 'object'
                      and settings ?& array['categories', 'difficulty', 'questionCount', 'timeLimitMs', 'familyFriendly']
                    ),
  current_game_id   uuid,
  -- +1 on every change; carried by snapshots and broadcasts so phones can spot a missed message
  state_version     bigint not null default 0,
  created_by        uuid not null references auth.users on delete cascade,
  created_at        timestamptz not null default now(),
  last_activity_at  timestamptz not null default now(),
  closed_at         timestamptz,
  check ((status = 'closed') = (closed_at is not null))
);
-- Codes are unique among open rooms only, so a closed room's code can come back later.
create unique index rooms_code_live on public.rooms (code) where status <> 'closed';
create index rooms_idle on public.rooms (last_activity_at) where status <> 'closed';

create table public.room_players (
  id                uuid primary key default gen_random_uuid(),
  room_id           uuid not null references public.rooms on delete cascade,
  user_id           uuid not null references auth.users on delete cascade,
  nickname          text not null check (char_length(nickname) between 2 and 16),
  -- normalised by the server for uniqueness: NFKC, lower case, single spaces
  nickname_key      text not null check (char_length(nickname_key) between 2 and 16),
  -- ADR-0008 Avatar; Phase 1 accepts only { kind: 'preset', presetId }
  avatar            jsonb not null check (avatar ->> 'kind' = 'preset' and avatar ? 'presetId'),
  avatar_preset_id  text generated always as (avatar ->> 'presetId') stored,
  status            text not null default 'active' check (status in ('active', 'left', 'removed')),
  joined_at         timestamptz not null default now(),
  last_seen_at      timestamptz not null default now(),
  left_at           timestamptz,
  removed_at        timestamptz,
  -- one row per person per room: rejoining is a reconnect, never a duplicate (ADR-0006)
  unique (room_id, user_id)
);
-- Names and Brawlers are unique among active players; partial indexes make that race-free.
create unique index room_players_name on public.room_players (room_id, nickname_key) where status = 'active';
create unique index room_players_avatar on public.room_players (room_id, avatar_preset_id) where status = 'active';
create index room_players_user on public.room_players (user_id);

alter table public.rooms
  add constraint rooms_host_player_fk foreign key (host_player_id)
  references public.room_players deferrable initially deferred;

alter table public.rooms        enable row level security;
alter table public.room_players enable row level security;
revoke all on public.rooms, public.room_players from anon, authenticated;
grant all on public.rooms, public.room_players to service_role;
