# ADR-0003: Technology stack

- Status: Accepted
- Date: 2026-12-17

## Context
We need a web-first, mobile-first multiplayer stack that one developer working with Claude Code can operate within a $40/month budget, while leaving room for growth.

## Decision

| Layer | Choice |
|---|---|
| Framework | Next.js (App Router), React |
| Language | TypeScript, `strict` mode |
| Styling / UI | Tailwind CSS, shadcn/ui (customized to the BrainBrawl design system) |
| Validation | Zod (shared via `packages/contracts`) |
| Database | Supabase PostgreSQL with Row Level Security |
| Realtime | Supabase Realtime: Broadcast (private channels) + Presence |
| Auth | Supabase Auth: anonymous sign-in for guests, upgradeable to accounts later |
| Storage | Supabase Storage (Phase 3, for avatar uploads) |
| Scheduled jobs | `pg_cron` for SQL-only cleanup |
| Hosting | Vercel |
| Errors | Sentry (free tier) |
| Testing | Vitest (unit), Playwright (end-to-end, multiple browser contexts) |
| Package manager / build | pnpm, Turborepo |
| AI (Phase 2) | OpenAI API ([ADR-0007](0007-ai-question-pipeline.md)) |
| Delivery | Installable PWA first; native (Expo) in Phase 5 |

## Consequences
- No servers or WebSocket infrastructure to run ourselves.
- We depend on Supabase and Vercel free-tier limits and terms ([ADR-0011](0011-cost-policy.md)).
- Vercel serverless functions cannot hold long-running timers. This shapes the game authority design ([ADR-0004](0004-game-authority-boundary.md)).

## Alternatives considered
- **Node + Socket.IO game server** (suggested in the vision document): full control but more operational work and cost; deferred ([ADR-0012](0012-defer-dedicated-room-server.md)).
- **Firebase**: viable, but Postgres suits our relational and analytics needs (and our data-engineering strengths) better.
- **Three.js / React Three Fiber now**: deferred to the 3D-arena phase.
