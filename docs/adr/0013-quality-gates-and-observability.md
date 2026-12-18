# ADR-0013: Quality gates and observability

- Status: Accepted; the repository-visibility line is superseded by [ADR-0014](0014-public-repository-for-now.md)
- Date: 2026-12-17

## Context
We want industry-standard engineering without letting infrastructure crowd out the first playable game.

## Decision

### Workflow
- Private GitHub repository. `main` is protected, and all changes go through PRs that pass CI.
- Small, focused PRs, one milestone slice at a time, using Conventional Commit messages.
- New or changed decisions get an ADR ([ADR-0001](0001-record-architecture-decisions.md)).

### CI (GitHub Actions), Phase 0–1
- Install with pnpm, then type-check, lint and run Vitest unit tests across the workspace.
- **One Playwright end-to-end test**: a host and at least two players in separate browser contexts create, join, play a short game, finish and rematch. Runs against local Supabase.
- Migration check: migrations apply cleanly to an empty database.

### Testing priorities
1. `game-engine`: table-driven unit tests for scoring, streaks, ties, timing edges and state transitions, written **before** UI integration ([ADR-0005](0005-scoring-ruleset.md)).
2. RPC functions: tests for duplicate answers, late answers, non-member access and calling round close twice.
3. RLS: tests showing that an outsider cannot read or join rooms, and that a client can never read answer keys.

### Observability
- **Sentry (free tier)** is added before the first family test.
- Structured server logs that include room and round ids.
- The `game_events` log doubles as an audit trail.

### Done means
After each milestone: run the app, type-check, lint, test, fix, and report what's done and what remains.

### Deferred until needed
PostHog analytics and feature flags · Vercel preview + Supabase branching pipelines · a full i18n library (UI copy is still kept in centralized modules, not scattered literals) · Rive · visual regression tests · load testing (required before any large public event).

## Consequences
- The checks that guard the game's correctness and security exist from the start; the convenience tooling arrives later.
- Some regressions in look or feel won't be caught automatically. Manual device testing covers them in Phase 1.

## Alternatives considered
- **Full platform tooling from the first commit** (original proposal): rejected as sequencing overreach.
- **No end-to-end tests until later**: rejected; multiplayer bugs are exactly what unit tests miss.
