# ADR-0005: Scoring ruleset `classic@v1`

- Status: Accepted (supersedes the brief's fixed "+250 at 3 / +500 at 5" streak rule); `classic@v2` adds pace presets and a host Next ([ADR-0034](0034-faster-pace-and-launch-basics.md)); new rounds and modifiers in [ADR-0037](0037-rounds-teams-and-reactions.md)
- Date: 2026-12-17

## Context
Scoring must be standard (familiar to players of timed quiz games), deterministic, fair across network conditions, and adjustable for future modes without code rewrites.

## Decision
Scoring is a **versioned, data-driven ruleset** interpreted by `packages/game-engine`. Each game stores the ruleset id and version it was played with. A published ruleset version is never changed; a change means a new version.

### `classic@v1`

| Parameter | Value |
|---|---|
| Questions | 10 (host may choose 5–20) |
| Time limit `T` | 20 s (host presets: 10 / 15 / 20 / 30 s) |
| Base points (correct) | 1000 |
| Speed bonus max | 500 |
| Speed grace `g` | 250 ms |
| Acceptance grace | 500 ms after `ends_at` |
| Streak step / cap | +100 / +500 |

All times are **server-measured** ([ADR-0004](0004-game-authority-boundary.md)).

```
t        = clamp(received_at − revealed_at − g, 0, T)          // response time
accepted = received_at ≤ ends_at + 500ms

if correct:
  speed  = round(500 × (T − t) / T)
  s      = consecutive correct answers including this one
  streak = min(100 × (s − 1), 500)
  points = 1000 + speed + streak
else (wrong, missed, or not accepted):
  points = 0
  s      = 0                                                    // streak resets
```

- Maximum per question: 2000 (1000 + 500 + 500).
- Streak examples: 1st correct +0, 2nd +100, 3rd +200, 4th +300, 5th +400, 6th onward +500.
- **Missed questions reset the streak.**

### Ranking and ties
1. Total points, highest first.
2. Tie-break: the sum of `t` over **correct answers only**, lowest first. Fast wrong guesses earn no advantage.
3. Players still tied share the rank.

### Awards (computed from the game event log)
- **Brainiac**: highest score.
- **Speed Demon**: lowest average `t` on correct answers (needs at least 3 correct).
- **Comeback King**: biggest rank improvement between the midpoint and the end.
- **Unlucky Genius**: most correct answers among players who didn't finish in the top 3, or the lowest speed points per correct answer. The exact rule is chosen during the design review and stored in the ruleset.

### Making it dynamic
Future modes are new rulesets or round modifiers, not code forks. Examples:
- `doublePoints` round multiplier
- `powerRound` (harder question, higher base)
- `suddenDeath`
- Chaos Mode random modifiers, generated from a seed stored with the game so the game can be replayed exactly

Hosts choose from **presets**; arbitrary numeric tuning is not exposed in the MVP.

## Consequences
- The engine needs table-driven unit tests **before** UI integration. They must cover:
  - an answer exactly at `g`, exactly at `T`, and just after `ends_at` within and beyond the grace window
  - a streak building up, hitting the cap and resetting on a miss
  - all-wrong games
  - ties, and ties that survive the tie-break
  - a player who joins late (questions they missed count as misses for streaks but don't penalize their score)
- Old games can always be rescored exactly with the ruleset version they used.

## Alternatives considered
- **Fixed bonuses at streaks of 3 and 5** (original brief): coarse, and gives little reason to keep a streak going past 5.
- **Client-measured response time or per-player latency compensation**: open to cheating. Rejected in favour of a fixed, shared grace window.
