-- Build 2 · sign-in and moving phones (ADR-0036, design guide §19).
--
-- - accounts: a display name, country and birth year for a user who linked Google. The email stays
--   in auth.users only, never copied here. Read only by its owner, through the server.
-- - identity_moves: a move code hands the old phone's session to a new one (ADR-0036's note). The
--   code and the take-back secret are stored as HMACs made by the server; the refresh token is
--   encrypted by the server with a key the database never sees. No direct access for anyone.
-- - Server-only functions, the new analytics events, and the clean-up: used moves after 24 hours,
--   unused ones after 30 days, and accounts unused for 24 months.

-- ── Accounts ─────────────────────────────────────────────────────────────────
create table public.accounts (
  user_id       uuid primary key references auth.users on delete cascade,
  display_name  text not null check (char_length(display_name) between 2 and 16),
  country       text not null check (country ~ '^[A-Z]{2}$'),
  birth_year    smallint not null check (birth_year between 1900 and 2100),
  created_at    timestamptz not null default now(),
  last_seen_at  timestamptz not null default now()
);
alter table public.accounts enable row level security;
-- As every table here (docs/tech/06): no direct access from phones; the owner reads their own
-- account through the server (account_load).
revoke all on public.accounts from anon, authenticated;
grant all on public.accounts to service_role;

-- ── Move codes ───────────────────────────────────────────────────────────────
create table public.identity_moves (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users on delete cascade,
  code_hash       bytea not null unique check (octet_length(code_hash) = 32),
  take_back_hash  bytea not null unique check (octet_length(take_back_hash) = 32),
  -- The encrypted refresh token; null once the move is used or taken back.
  token           text check (char_length(token) between 16 and 4096),
  created_at      timestamptz not null default now(),
  expires_at      timestamptz not null,
  used_at         timestamptz,
  taken_back_at   timestamptz,
  check (used_at is null or taken_back_at is null),
  check ((token is null) = (used_at is not null or taken_back_at is not null))
);
create index identity_moves_user on public.identity_moves (user_id);
alter table public.identity_moves enable row level security;
-- Only the functions below touch it: not the phones, and not the server's key directly.
revoke all on public.identity_moves from anon, authenticated, service_role;

-- ── Analytics (ADR-0025, ADR-0036) ───────────────────────────────────────────
alter table public.game_events drop constraint game_events_mode_check;
alter table public.game_events add constraint game_events_mode_check
  check (mode in ('room', 'daily', 'challenge', 'solo', 'account'));
alter table public.game_events drop constraint game_events_room_or_daily;
alter table public.game_events add constraint game_events_room_or_daily
  check (room_id is not null or mode in ('daily', 'challenge', 'account'));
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
    'account_linked', 'identity_moved', 'move_started', 'account_deleted'
  )
);

-- Appends one account event with the request's language and country. Never carries an email, a
-- name or a code. Never breaks the action it records.
create function internal.track_account(p_type text, p_user_id uuid, p_payload jsonb) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  insert into public.game_events (type, payload, state_version, user_id, lang, country, mode)
  values (p_type, p_payload, 0, p_user_id,
    internal.header('x-qc-lang', '^[a-z]{2,3}(-([A-Z]{2}|[A-Z][a-z]{3}|[0-9]{3}))?$'),
    internal.header('x-qc-country', '^[A-Z]{2}$'),
    'account');
exception when others then
  raise warning 'analytics event % not recorded: %', p_type, sqlerrm;
end
$$;

-- ── Account functions (server only; p_user_id comes from the verified session) ──
-- Creates the account once Google is linked: the user must no longer be anonymous. The age rule is
-- checked by the server before Google opens (ADR-0015); the database keeps what was given.
create function public.account_create(
  p_user_id uuid, p_display_name text, p_country text, p_birth_year smallint, p_purpose text
) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if p_purpose is null or p_purpose not in ('crew', 'quiz', 'pass', 'keep') then
    raise exception 'account.error.invalid' using errcode = '22023';
  end if;
  if not exists (select 1 from auth.users u where u.id = p_user_id and not u.is_anonymous) then
    raise exception 'account.error.notLinked' using errcode = 'P0001';
  end if;
  insert into public.accounts (user_id, display_name, country, birth_year)
  values (p_user_id, p_display_name, p_country, p_birth_year);
  perform internal.track_account('account_linked', p_user_id, jsonb_build_object('purpose', p_purpose));
exception when unique_violation then
  raise exception 'account.error.exists' using errcode = 'P0001';
end
$$;

-- The owner's account (null when there is none), and a note that they were seen.
create function public.account_load(p_user_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare v public.accounts;
begin
  update public.accounts set last_seen_at = now() where user_id = p_user_id returning * into v;
  if not found then return null; end if;
  return jsonb_build_object('displayName', v.display_name, 'country', v.country,
                            'birthYear', v.birth_year, 'createdAt', v.created_at);
end
$$;

create function public.account_rename(p_user_id uuid, p_display_name text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  update public.accounts set display_name = p_display_name where user_id = p_user_id;
  if not found then raise exception 'account.error.none' using errcode = 'P0001'; end if;
end
$$;

-- Deletes the account and everything of its user, now (ADR-0036). The event keeps no user id.
create function public.account_delete(p_user_id uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.accounts where user_id = p_user_id) then
    raise exception 'account.error.none' using errcode = 'P0001';
  end if;
  delete from auth.users where id = p_user_id;
  perform internal.track_account('account_deleted', null, '{}');
end
$$;

-- ── Move functions ───────────────────────────────────────────────────────────
-- Starts a move: stores the old phone's encrypted session for 15 minutes. At most 3 an hour per
-- player. An earlier move not yet used is dropped: its token is stale once the phone has its
-- session back. Returns when the code runs out.
create function public.move_start(
  p_user_id uuid, p_code_hash bytea, p_take_back_hash bytea, p_token text
) returns timestamptz
language plpgsql volatile security definer set search_path = ''
as $$
declare v_expires timestamptz := now() + interval '15 minutes';
begin
  if not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'move.error.invalid' using errcode = '22023';
  end if;
  if public.hit_rate_limit('move:' || p_user_id, 3, 3600) then
    raise exception 'move.error.tooMany' using errcode = 'P0001';
  end if;
  delete from public.identity_moves where user_id = p_user_id and used_at is null;
  insert into public.identity_moves (user_id, code_hash, take_back_hash, token, expires_at)
  values (p_user_id, p_code_hash, p_take_back_hash, p_token, v_expires);
  perform internal.track_account('move_started', p_user_id, '{}');
  return v_expires;
exception when check_violation or unique_violation then
  raise exception 'move.error.invalid' using errcode = '22023';
end
$$;

-- Uses a code on the new phone (p_user_id: the new phone's own user, for the 10-tries limit).
-- Returns the moved user's id and encrypted token, once; the server turns it into a session.
-- A wrong code returns null rather than raising, so the try still counts against the limit.
create function public.move_redeem(p_user_id uuid, p_code_hash bytea) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare v public.identity_moves;
begin
  if public.hit_rate_limit('move-try:' || p_user_id, 10, 3600) then
    raise exception 'move.error.tooMany' using errcode = 'P0001';
  end if;
  select * into v from public.identity_moves
  where code_hash = p_code_hash and used_at is null and taken_back_at is null and expires_at > now()
  for update;
  if not found or v.user_id = p_user_id then return null; end if;
  update public.identity_moves set used_at = now(), token = null where id = v.id;
  perform internal.track_account('identity_moved', v.user_id, '{}');
  return jsonb_build_object('userId', v.user_id, 'token', v.token);
end
$$;

-- The old phone takes its session back, at any time until the code is used.
create function public.move_take_back(p_take_back_hash bytea) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare v public.identity_moves;
begin
  select * into v from public.identity_moves
  where take_back_hash = p_take_back_hash and used_at is null and taken_back_at is null
  for update;
  if not found then raise exception 'move.error.gone' using errcode = 'P0001'; end if;
  update public.identity_moves set taken_back_at = now(), token = null where id = v.id;
  return jsonb_build_object('userId', v.user_id, 'token', v.token);
end
$$;

-- What the old phone sees while it waits: waiting, expired (still yours to take back), used or gone.
create function public.move_status(p_take_back_hash bytea) returns text
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select case when m.used_at is not null then 'used'
                when m.taken_back_at is not null then 'gone'
                when m.expires_at > now() then 'waiting'
                else 'expired' end
    from public.identity_moves m where m.take_back_hash = p_take_back_hash), 'gone')
$$;

-- After a move, the new phone's own guest identity is replaced (design guide §19, A4). Deletes a
-- guest only: never a user with an account or a linked sign-in.
create function public.discard_guest(p_user_id uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
begin
  delete from auth.users u
  where u.id = p_user_id and u.is_anonymous
    and not exists (select 1 from public.accounts a where a.user_id = u.id);
  return found;
end
$$;

-- ── Retention (ADR-0009, ADR-0036) ───────────────────────────────────────────
create or replace function internal.delete_old_data() returns void
language sql volatile set search_path = ''
as $$
  delete from public.rooms where last_activity_at < now() - interval '30 days';
  delete from public.daily_attempts where started_at < now() - interval '30 days';
  delete from public.game_events where room_id is null and created_at < now() - interval '30 days';
  -- A used or taken-back move after 24 hours; one never used after 30 days.
  delete from public.identity_moves
  where coalesce(used_at, taken_back_at) < now() - interval '24 hours'
     or created_at < now() - interval '30 days';
  -- Guests nobody has seen for 30 days.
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
                    where m.user_id = u.id and m.created_at >= now() - interval '30 days');
  -- Accounts unused for 24 months (ADR-0036).
  delete from auth.users u
  where not u.is_anonymous
    and greatest(u.created_at, u.last_sign_in_at,
                 (select a.last_seen_at from public.accounts a where a.user_id = u.id),
                 (select dp.last_seen_at from public.daily_players dp where dp.user_id = u.id),
                 (select max(rp.last_seen_at) from public.room_players rp where rp.user_id = u.id))
        < now() - interval '24 months';
$$;

-- ── Grants ───────────────────────────────────────────────────────────────────
revoke all on function public.account_create(uuid, text, text, smallint, text) from public, anon, authenticated;
revoke all on function public.account_load(uuid) from public, anon, authenticated;
revoke all on function public.account_rename(uuid, text) from public, anon, authenticated;
revoke all on function public.account_delete(uuid) from public, anon, authenticated;
revoke all on function public.move_start(uuid, bytea, bytea, text) from public, anon, authenticated;
revoke all on function public.move_redeem(uuid, bytea) from public, anon, authenticated;
revoke all on function public.move_take_back(bytea) from public, anon, authenticated;
revoke all on function public.move_status(bytea) from public, anon, authenticated;
revoke all on function public.discard_guest(uuid) from public, anon, authenticated;
revoke all on function internal.track_account(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.account_create(uuid, text, text, smallint, text) to service_role;
grant execute on function public.account_load(uuid) to service_role;
grant execute on function public.account_rename(uuid, text) to service_role;
grant execute on function public.account_delete(uuid) to service_role;
grant execute on function public.move_start(uuid, bytea, bytea, text) to service_role;
grant execute on function public.move_redeem(uuid, bytea) to service_role;
grant execute on function public.move_take_back(bytea) to service_role;
grant execute on function public.move_status(bytea) to service_role;
grant execute on function public.discard_guest(uuid) to service_role;
