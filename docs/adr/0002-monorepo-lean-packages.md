# ADR-0002: Monorepo with a lean initial package set

- Status: Accepted
- Date: 2026-12-17

## Context
The long-term vision includes a web app, later a native app, an AI question pipeline and possibly a dedicated room server, all of which need the same game rules and data contracts. The first release, however, must stay small enough to finish and play.

## Decision
Use a **pnpm workspaces + Turborepo** monorepo. Create only what Phase 1 needs:

```
apps/
  web/                 Next.js app (UI + server actions)
packages/
  game-engine/         Pure TypeScript rules: state machine, scoring, awards. No I/O, no framework imports.
  contracts/           Zod schemas + inferred types for events, actions and DTOs shared by client and server
supabase/
  migrations/          SQL migrations (source of truth for the schema)
  seed/                Curated question bank
docs/
```

Packages planned but **not created until needed**: `packages/ai` (Phase 2), `packages/ui` (when a second app exists), `apps/mobile` (Phase 5), `apps/room-server` ([ADR-0012](0012-defer-dedicated-room-server.md)).

Rules:
- `game-engine` depends only on `contracts`. It must stay framework-free and deterministic: no `Date.now()`, no random numbers, no network calls; time and randomness are passed in as inputs.
- `apps/*` may depend on `packages/*`, never the reverse.

## Consequences
- The engine can be unit-tested in isolation and later reused by Expo or a room server unchanged.
- Generated Supabase types live in `apps/web` (or `contracts` if shared), regenerated from migrations.
- Turborepo caching keeps CI fast as the repo grows.

## Alternatives considered
- **Single Next.js app**: simplest now, but the engine would gradually take on dependencies on Next.js and Supabase, and later extraction would be costly.
- **Six packages from day one** (original proposal): rejected as premature; it adds setup with no Phase 1 benefit.
- **Nx**: capable but heavier than needed; Turborepo is enough.
