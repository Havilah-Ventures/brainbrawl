# ADR-0034: A faster pace, a spoiler-free ending, and launch basics

- Status: Accepted; the Daily category rule applies to classic mixes only ([ADR-0041](0041-one-category-rule-for-mixes.md))
- Date: 2026-12-22
- Adds to: [ADR-0005](0005-scoring-ruleset.md), with a new ruleset version `classic@v2` (`classic@v1` is never edited), and to [ADR-0024](0024-daily-challenge.md), with a per-category limit on the Daily.
- Builds on: [ADR-0028](0028-game-show-polish-and-sharing.md), where the winner is revealed last.

## Context
The review played a real match and timed it. Each question adds 13 seconds of fixed screens:
- a 3-second intro;
- a 5-second reveal;
- a 5-second standings board.

That's about 40% of a match spent waiting. Other findings:
- After the last question, the full standings show for 5 seconds before the podium, so the winner is known before the drumroll.
- The QR code, the main way to join, is cut off on a 375 px phone and barely fits at 393 px.
- One Daily had two questions on the same theme.
- The basics of a public site are missing: a terms page, a sitemap, robots rules and a content security policy.

**Benchmarks:**
- **Kahoot** lets the host press Next.
- **Jackbox** keeps every beat short and skippable.
- **Wordle** never spoils the answer of the day.

## Decision

### `classic@v2`: same points, a quicker pace, and a host Next button
- **Points:** exactly those of `classic@v1`: 1,000 for a correct answer, up to 500 for speed, up to 500 for a streak, and the same ranking and awards.
- **Pace,** chosen by the host:

  | Pace | Intro | Reveal | Standings | Fixed time per question |
  |---|---|---|---|---|
  | **Quick** (default) | 1.5 s | 3.5 s | 2 s | 7 s |
  | **Relaxed** | 3 s | 5 s | 5 s | 13 s, as today |

  Relaxed suits younger players and anyone who likes to read every explanation.
- **Next button:** the host sees *Next* on the reveal and the standings. Their tap moves everyone on at once.
  - The server checks that it's the host and that the screen has shown for at least 1 second, then sets the next deadline.
  - The database clock stays the only clock ([ADR-0004](0004-game-authority-boundary.md)).
  - In solo, the player has *Next*.
- **Old games:** they keep `classic@v1` and are rescored with it. New rooms use `classic@v2`.
- **Pace data:** the pace values are ruleset data, tested in the engine like the points.

### An ending with no spoiler
After the last question:
- The reveal is shown, with no standings board.
- Then the finale: a drumroll on "And the crown goes to…", then third place, second place, and the crown (ADR-0028).
- In a crown match, the steal scene of [ADR-0033](0033-crews-and-the-traveling-crown.md) takes this place.
- The results list follows the finale.

### A QR code that fits every phone
- The lobby QR code fits a 320 px-wide screen beside the code.
- A tap opens it full screen, at the largest size the screen allows, for passing a phone around a table.
- An end-to-end check runs at 320, 375 and 390 px.

### A fairer Daily mix
- At most **one question per category** in a Daily, whether written or assembled.
- The checks that already guard the Daily enforce this: the seed build for written Dailies, and the selector for classic mixes.
- Written Dailies that break the rule are fixed in the same PR.

### Launch basics
- **`/terms`:** plain-language terms of service from Havilah Technologies LLC, with contact info@havilahtec.com.
  - Linked from the footer, `/privacy` and sign-in.
  - Marked for legal review before the public launch.
- **`/sitemap.xml` and `/robots.txt`:** listing the public pages only. Rooms, crews, shared steals and challenge links are kept out of search.
- **A content security policy**, plus the usual security headers (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`).
  - Scripts from our own address only, with nonces where Next.js needs them.
  - Connections to our Supabase project only.
  - Tested so that no page breaks and no console error appears.

## Consequences
- **Engine:**
  - `classic@v2` with pace presets and tests;
  - the Next command and its 1-second minimum;
  - no change to scoring tests, which run against both versions.
- **Database:**
  - the room stores the pace;
  - a `next` function for the host moves the round deadline forward;
  - pgTAP tests check that only the host can call it, and only after the minimum.
- **Design guide updates:** the Next button, the pace choice in settings, and the full-screen QR code.
- **Measured** ([ADR-0025](0025-answer-stats-and-analytics.md)): a `host_next` count per game, and the time per game, so we can see whether games got snappier and whether rematches rose.
- None of this costs anything.

## Alternatives considered
- **Edit `classic@v1`'s pace:** rejected. Published rulesets are never edited (ADR-0005).
- **One fixed fast pace for everyone:** rejected. Families with young readers need time for the explanation.
- **Next for every player, with a majority vote:** slower to reach agreement than one host tap, and it invites arguments. Solo is the exception.
- **Keep the final standings and shorten them:** any glimpse spoils the podium.
