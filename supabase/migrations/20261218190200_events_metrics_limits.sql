-- Phase 1 · milestone 1.2a: the event log, daily metrics and rate limits (docs/tech/04#event-log).

-- Append-only: written by the write functions in the same transaction as the change they record.
create table public.game_events (
  id             bigint generated always as identity primary key,
  room_id        uuid not null references public.rooms on delete cascade,
  game_id        uuid references public.games on delete cascade,
  round_id       uuid references public.rounds on delete cascade,
  player_id      uuid references public.room_players on delete cascade,
  type           text not null check (type ~ '^[a-z]+\.[a-z_]+$'),
  payload        jsonb not null default '{}',
  state_version  bigint not null,
  created_at     timestamptz not null default now()
);
create index game_events_room on public.game_events (room_id, id);
create index game_events_game on public.game_events (game_id) where game_id is not null;
create index game_events_round on public.game_events (round_id) where round_id is not null;
create index game_events_player on public.game_events (player_id) where player_id is not null;

-- Anonymous totals that outlive the 30-day retention (strategy §10). No personal data.
create table public.metrics_daily (
  day                 date primary key,
  rooms_created       integer not null,
  games_started       integer not null,
  games_finished      integer not null,
  players_total       integer not null,     -- player-games
  players_per_game    real,
  median_game_s       integer,
  rematch_votes       integer not null,
  rematches_started   integer not null,
  returning_players   integer not null      -- users seen again within 7 days of a previous game
);

-- Fixed-window counters. Keys hold a user id or an HMAC of an IP address, never a raw IP.
-- Logged (not unlogged): a crash should not reset everyone's limits.
create table public.rate_limits (
  key           text not null,
  window_start  timestamptz not null,
  hits          integer not null default 1 check (hits >= 1),
  primary key (key, window_start)
);

alter table public.game_events   enable row level security;
alter table public.metrics_daily enable row level security;
alter table public.rate_limits   enable row level security;
revoke all on public.game_events, public.metrics_daily, public.rate_limits from anon, authenticated;

-- Nobody, not even the server, may change or delete an event. Retention removes events only by
-- deleting their room, and the cascade runs with the table owner's rights.
revoke all on public.game_events from service_role;
grant select, insert on public.game_events to service_role;
grant all on public.metrics_daily, public.rate_limits to service_role;
