# ADR-0004: Game authority: engine, database and realtime boundary

- Status: Accepted
- Date: 2026-12-17

## Context
The server must own timing, answer validity and scoring, or players can cheat. Vercel serverless functions cannot run a ticking game loop. The earlier proposal let both the TypeScript engine and Postgres functions "own" parts of the game, which risks two implementations of the same rules drifting apart.

## Decision

### Ownership

| Concern | Owner | Never |
|---|---|---|
| Rules: state transitions, scoring, streaks, ranking, awards | `packages/game-engine` (TypeScript, runs in server actions) | in SQL or in the browser |
| Durable state, answer acceptance, one answer per player per round, deadline check, atomic writes | Postgres (tables, constraints, RPC functions) | computes scores |
| Delivering updates | Supabase Realtime Broadcast on private room channels | is the source of truth |

### The clock
- **The database clock (`now()`) is the only clock.** It is used for `revealed_at`, `ends_at` and `received_at`.
- When a round opens, the engine sets `ends_at = revealed_at + timeLimit`, using values from the ruleset.
- Clients estimate their offset from the server clock and use it to *display* the countdown. The displayed countdown has no authority.

### Submitting an answer
1. The client calls a server action. The input is validated with Zod.
2. The server action calls the RPC `submit_answer`. The RPC checks room membership, `round.status = 'open'` and `now() <= ends_at + grace`, then inserts the answer. A unique constraint on `(round_id, player_id)` rejects duplicates. It returns `received_at`.
3. If every active player has now answered, the server action triggers a round close.

### Closing a round (deadline-based, idempotent)
1. A close can be triggered by **any room member's client** once `ends_at` passes, or by the all-answered check above. It goes through the server action `closeRound(roundId)`.
2. The server action loads the accepted answers and the ruleset, and **the engine computes** the results: scores, streaks and the next state.
3. It persists everything through **one** RPC, `apply_round_result(round_id, payload)`. Inside a single transaction, that RPC:
   - updates the round only `WHERE status = 'open'`; if no row matches, it exits as a no-op, so a duplicate close is harmless
   - writes scores and the answer reveal
   - appends to `game_events`
   - broadcasts the new state with `realtime.send`, so no message goes out for a change that was rolled back
4. If every player has left, nobody triggers a close and the game simply stalls; room cleanup handles it later.
5. `pg_cron` runs **SQL-only** maintenance (room expiry, anonymous-user retention). It never runs game rules.

### Answer key protection
- Clients cannot `SELECT` from `questions`.
- Open rounds are served through a view or RPC that leaves out the correct answer.
- The correct answer is published only by `apply_round_result`.

### Realtime model
- Broadcast messages are **hints**. Clients must always be able to rebuild their view from an authoritative snapshot RPC, on join, on reconnect, and whenever they detect a gap.
- Channel access is controlled by RLS on `realtime.messages`, restricted to members of the room.
- Presence is used for lobby and connection status only.

## Consequences
- The rules exist in one place, are unit-tested, and can move to a room server later unchanged ([ADR-0012](0012-defer-dedicated-room-server.md)).
- Closing a round needs a connected client. That's acceptable for party play, but reconnect and late-join handling must be solid.
- Expect two network hops per close (load the answers, then apply the result). That's fine at trivia pace.
- RPC functions must be reviewed carefully: `security definer` where needed, with an explicit `search_path`.

## Alternatives considered
- **Scoring inside Postgres functions**: atomic, but duplicates or replaces the engine and is hard to test and evolve. Rejected.
- **Server writes through a direct Postgres connection (Drizzle/postgres.js)**: gives full transactions, but adds a second data-access path and an ORM. Reconsider if the RPC surface grows unwieldy.
- **Vercel Cron to close rounds**: too coarse (and limited on Hobby).
- **Host client as authority**: cheatable. Rejected.
