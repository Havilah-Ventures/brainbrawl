# ADR-0006: Guest identity via Supabase anonymous sign-in

- Status: Accepted; for hosts, the "requiring accounts" rejection is superseded by [ADR-0015](0015-host-accounts.md) (hosts sign in; players stay guests)
- Date: 2026-12-17

## Context
Players must join with just a room code and nickname, with no registration. Still, the server needs a stable identity to enforce RLS, prevent duplicate joins, allow reconnects, and (later) let guests keep their history when they create an account.

## Decision
- Every player gets a **Supabase anonymous auth user** on first visit. The session is kept on the device.
- `room_players` links `auth.uid()` to a room with a nickname and avatar. Rejoining the same room with the same session **reconnects** to the existing player rather than creating a duplicate.
- RLS policies treat anonymous users like any authenticated user, scoped to the rooms they belong to.
- Phase 3: anonymous users can **link** an email or OAuth identity and keep the same user id and history.
- Retention: anonymous users with no linked identity, and their room data, are deleted after **30 days** of inactivity by a `pg_cron` job ([ADR-0009](0009-children-and-privacy.md)).
- Abuse controls: rate-limit room creation and joins; turn on Supabase's CAPTCHA protection for anonymous sign-ins if abuse appears.

## Consequences
- One identity model from MVP through accounts, with no migration of guest data later.
- Anonymous sign-ins count toward auth usage limits, so this needs monitoring.
- Clearing site data on a device creates a new guest, which is acceptable for the MVP.

## Alternatives considered
- **Unauthenticated guests with a random token in localStorage**: RLS can't use it, so ad-hoc checks would be needed everywhere.
- **Requiring accounts**: kills the "grab your phone and play" experience.
