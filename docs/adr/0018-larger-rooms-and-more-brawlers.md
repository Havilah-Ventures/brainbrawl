# ADR-0018: Rooms of up to 30 players, and 36 Brawlers

- Status: Proposed
- Date: 2026-12-19
- Changes: the Phase 1 room size in [`docs/strategy.md`](../strategy.md#4-product-scope-phase-1-classic-brawl), from 2–12 players to 2–30; the Phase 1 preset count in [ADR-0008](0008-avatar-model.md), from "about 16–24" to 36.

## Context
Playtest 1 groups asked for bigger games: classrooms, youth groups, church and office socials, and family gatherings regularly have more than 12 people. They also asked for more Brawlers to choose from.

The two are linked. Two players in a room can't hold the same Brawler at once (design guide §11), so a room can never hold more players than there are Brawlers. With 24 Brawlers, a 30-player room would leave the 25th player with nothing to pick.

Big groups usually share one Wi-Fi network, so every phone reaches the servers from the same address. Two per-address limits were sized for a family of up to 12:
- Supabase Auth allows 30 anonymous sign-ins per hour from one address.
- Our own `join` limit allows 60 hits per 10 minutes from one address, and each player uses two (look up the room, then join).

## Decision
- **Rooms hold 2–30 players.** The database's join function enforces 30 (a new migration); the app's `MAX_PLAYERS` and the copy follow it. The minimum stays 2.
- **36 Brawlers.** Twelve new ones, drawn by the existing generator (`docs/design/scripts/build-avatars.mjs`) in the same style, so they are original by construction ([ADR-0010](0010-visual-identity-and-assets.md)). The rule stays: the number of Brawlers must always exceed the room size, so the picker always has a choice.
- **Per-address limits sized for a full room on one network:**
  - Supabase anonymous sign-ins: 30 → 100 an hour per address, in local config and in production. CAPTCHA stays on standby, as before.
  - Our `join` limit per address: 60 → 150 per 10 minutes. `create`, the per-user limits and `command` stay as they are; `command` (600 a minute per address) already covers 30 players answering.
- **Screens are checked at 30:** the lobby grid, the live leaderboard and the results list must stay readable and scroll; an end-to-end test fills a room to the limit and confirms the 31st player is turned away.
- **Scoring is unchanged** (`classic@v1`). Room size doesn't affect points.

## Consequences
- No extra cost. Supabase Realtime on the free plan allows 200 concurrent connections, so a 31-phone room fits, with headroom for a few rooms at once ([ADR-0011](0011-cost-policy.md)). If several full rooms play at the same time, that ceiling is the first thing to watch.
- Every answer, reveal and leaderboard refresh fans out to up to 30 phones. Messages are already hints that trigger a snapshot reload, so load grows linearly; the playtest will show whether it needs tuning.
- The production auth setting is changed through Supabase's management settings, not the dashboard's SQL editor; it is recorded in `docs/tech/06-security-model.md`.
- Strategy, design guide (player card, picker rule, home fine print "2–30 players"), security model and the test plan are updated to match.

## Alternatives considered
- **Let Brawlers repeat in big rooms**: rejected. Unique Brawlers are how players find themselves on the leaderboard at a glance.
- **A cap of 20**: possible, but classrooms and youth groups often exceed it; 30 covers a typical class and still fits the free plan.
- **No cap**: rejected. Screens, rate limits and Realtime connections all need a known ceiling.
