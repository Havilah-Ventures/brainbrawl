# ADR-0012: Defer a dedicated room server

- Status: Accepted
- Date: 2026-12-17

## Context
The deadline-based, database-authoritative design ([ADR-0004](0004-game-authority-boundary.md)) suits turn-based trivia. Some future features may need one continuously running process per room: sub-second live effects, Chaos Mode events, large spectator audiences, or a real-time 3D arena.

## Decision
Do **not** build a dedicated room server now. Keep the upgrade path open by:
- keeping all rules in the infrastructure-free `packages/game-engine`
- defining room actions and events as `contracts` schemas that don't depend on how they're transported
- keeping clients able to rebuild their view from authoritative snapshots

Revisit **only** when a planned feature concretely needs one of these:
- server-driven events between rounds more often than about once per second
- rooms or spectator counts beyond what Supabase Realtime limits allow
- continuous simulation (3D arena, physics)
- measured round-close latency problems under real load

The likely candidates then are Cloudflare Durable Objects (one stateful object per room, with built-in alarms) or Colyseus. The choice will be recorded in a new ADR.

## Consequences
- Lowest cost and least operational work now.
- Migrating later means swapping the transport and authority layer; the rules stay as they are.

## Alternatives considered
- **Build a room server now**: rejected as premature, because there is no feature yet that needs it.
