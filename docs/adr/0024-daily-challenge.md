# ADR-0024: The Daily challenge

- Status: Proposed
- Date: 2026-12-21
- Supersedes: [ADR-0020](0020-solo-mode.md) (solo mode). The Daily is how one person plays alone; a free-play solo mode can return later on top of it.
- Builds on:
  - [ADR-0004](0004-game-authority-boundary.md): the server decides time, correctness and score;
  - [ADR-0005](0005-scoring-ruleset.md): `classic@v1` per-question scoring;
  - [ADR-0025](0025-answer-stats-and-analytics.md): world answer stats;
  - [ADR-0026](0026-content-standard.md): content standard.

## Context
The Daily is the habit loop ([ADR-0023](0023-daily-first-strategy.md)): **question → world stat surprise → go deeper → share → friend plays → tomorrow's tease → back tomorrow.** It must be the best daily game in its class.

| Benchmark | What it gets right | What it lacks |
|---|---|---|
| Wordle | One shared puzzle, a spoiler-free grid, two minutes | Nothing learned, no sense of the world beyond friends |
| Duolingo | Streaks and streak freezes as the spine of retention | Not a game you share for fun |
| Trivia Crack, Quizizz | Volume of questions | No shared daily moment; nothing to talk about tomorrow |
| GeoGuessr, Framed | Daily themed challenges | Narrow subjects |

Quiz Crown's Daily combines all of the strengths:
- the shared daily moment;
- a streak that's protected and forgiving;
- a real world answer rate on every question;
- a fact worth retelling;
- a tease for tomorrow.

## Decision

### The round
- **7 questions, about 2 minutes, the same set for everyone on Earth** on their own calendar day.
- **A theme a day** ("The deep ocean", "The human brain"), written to spark curiosity, not to test a syllabus.
- **A fixed difficulty curve:** 2 easy, 3 medium, 2 hard. Question 7 is the **world stumper**, the one most of the world gets wrong. Labels come from measured answer rates once a question has them ([ADR-0025](0025-answer-stats-and-analytics.md)), otherwise from the author.
- **Timer and points as in live games:** 20 seconds a question, and `classic@v1` points (1,000 for correct, up to 500 for speed, up to 500 for a streak). The server clock is the only clock.
- **The reveal waits for the player.** After each answer:
  - right or wrong;
  - the points breakdown;
  - "Only 18% got this" with the world's answer split (once 50 people have answered);
  - the one-line fact, with **Go deeper** to the longer fact.

  The next question starts when the player taps Next. This fixes the biggest curiosity complaint: facts that vanished after 5 seconds.
- **Always family-safe and world-fair:** every Daily question passes the content standard, and no Daily leans on one country.

### Fairness and integrity
- **Local midnight.** The Daily changes at midnight in the player's own time zone. Daily #1 is launch day; the number goes up by one each day.
  - The phone reports its time zone, and the server checks it: a player can only be given a Daily whose date is today somewhere on Earth (UTC−12 to UTC+14).
  - The first time zone a player uses on a day is recorded, so moving the clock forward doesn't unlock tomorrow twice.
- **One scored attempt per Daily per player.** Only the first attempt counts for streaks, percentiles and world stats. Answer keys never reach the phone before the player locks in ([ADR-0004](0004-game-authority-boundary.md)). Attempts are rate-limited by player and by network address, so farming new identities to skew stats is expensive.
- **Daily questions are exclusive.** They're written for the Daily and held out of rooms until their day has passed everywhere, so a room can't spoil tomorrow's Daily. Afterwards they join the room pool, already calibrated.

### Streaks
- **The streak lives on our server, tied to the player's anonymous id** ([ADR-0006](0006-guest-identity.md)), not in the browser's storage. That makes it tamper-proof and lets it count toward world percentiles. Clearing the browser loses it, until optional accounts arrive (their own ADR).
- **One free streak freeze a week**, used automatically on a missed day. Invite rewards can add freezes later, never cash.
- **Catch-up:** yesterday's Daily can be played once. It scores and teaches, but doesn't extend the streak.
- **The 30-day clean-up** ([ADR-0009](0009-children-and-privacy.md)) still deletes an anonymous player after 30 days of inactivity. By then, any streak has long ended.

### The result screen
- Score (6/7), points, and **world standing** ("Top 9% worldwide today"), shown once 50 people have played that Daily. Before that: "You're one of the first 50 to play today".
- The streak, with "a new best" when it is one.
- **A 7-square result grid:** right, wrong, and a bolt for a very fast right answer. Each square has a shape as well as a colour, plus a text alternative for screen readers.
- **"3 things you learned today":** the three facts the player is least likely to have known, chosen from their wrong answers and the lowest world answer rates. Each can be saved to their fact collection on the device.
- **Tomorrow's theme**, with **Remind me**:
  - where supported, a web push notification (free, no provider, opt-in);
  - otherwise, a prompt to add Quiz Crown to the home screen.
- **Share my grid** and **Challenge a friend** come first. Create a room and Join a room sit under them.

### Sharing
- One tap copies a spoiler-free result: `Quiz Crown Daily #142 · 6/7`, the grid (as emoji in the shared text only, the way Wordle does), the streak, and a link.
- The link opens the same Daily for the friend, with "Can you beat 6/7?" above it.
  - The challenger's score in the link is signed by the server, so it can't be faked.
  - The friend plays with no sign-up. At the end, both scores show side by side.
- The link has a rich preview image (Open Graph): the day's theme and "Can you beat 6/7?". Never the questions.

### Home
**Today's Daily leads the home screen:**
- the theme;
- the time until it resets;
- how many have played today (shown once it's a real number worth showing);
- "Yesterday's stumper";
- Create a room and Join a room below it.

### Content supply
- Dailies are written and human-reviewed **at least 14 days ahead**.
- A guard raises an alert when fewer than 14 are scheduled.
- If the schedule ever runs dry, a **classic mix** is assembled automatically from calibrated, family-safe, world-fair pool questions on the 2/3/2 curve. **There's never a day without a Daily.**

### Where the rules live
- The streak rules (extend, freeze, catch-up, time-zone checks) and the selection of "3 things you learned" go in `packages/game-engine` as a pure, versioned ruleset, `daily@v1`, with time passed in. It's tested to the 95% coverage gate before any screen is built, including time-zone rollover, daylight-saving changes and the date line.
- Postgres stores Dailies, attempts and streaks under RLS, and accepts answers through `security definer` functions with locking and uniqueness, as rooms do.

## Consequences
- New schema by migration:
  - the Daily schedule;
  - attempts (one scored per player per Daily);
  - per-question answers;
  - streaks.

  pgTAP tests cover: no answer key before lock-in; one scored attempt; time-zone bounds; the exclusivity of upcoming Daily questions.
- End-to-end tests:
  - a full Daily on a 390 px phone;
  - the share link opening a friend's Daily with the score on top;
  - a second attempt not counting;
  - keyboard play (keys 1–4).
- **Performance budget:** the first question is on screen within 1 second of tapping Play on a mid-range Android over slow 4G. The Daily route stays as light as the home page is today (about 32 KB).
- The design guide gets the four approved screens (Home, Question, Reveal, Result) as a section, matched to our tokens, before any code.
- **Content load:** 7 new questions a day, about 50 a week, reviewed. The question pipeline ([ADR-0007](0007-ai-question-pipeline.md)) can draft them, but a human always approves.
- Analytics events `daily_started`, `daily_finished` and `daily_shared` fire ([ADR-0025](0025-answer-stats-and-analytics.md)).

## Alternatives considered
- **One global release time** (midnight UTC): simpler, but the Daily would change mid-afternoon in the Americas and in the morning in Asia. Wordle's local-midnight model is proven.
- **Streak kept in the browser only**: simpler, but trivially edited, and it can't count toward world standings.
- **Unlimited attempts**: kills the shared moment and pollutes the world stats.
- **10 or more questions**: too long for a daily habit. Seven questions take about two minutes.
- **Keep the solo mode of ADR-0020 instead**: it answers "play alone" but builds no shared moment or habit. The Daily does both.
