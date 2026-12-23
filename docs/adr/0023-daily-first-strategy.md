# ADR-0023: Daily-first strategy: a habit, a party, and curiosity

- Status: Accepted; the roadmap table and phase gates superseded by [ADR-0032](0032-build-complete-then-prove.md)
- Date: 2026-12-21
- Supersedes:
  - the phased roadmap and success metrics in [`docs/strategy.md`](../strategy.md) §3 and §10;
  - the Playtest 1 kill rule ([`docs/playtest/playtest-1.md`](../playtest/playtest-1.md)).
- Resequences, without cancelling:
  - [ADR-0015](0015-host-accounts.md) host accounts;
  - [ADR-0016](0016-school-subject-categories.md) Maths and Words;
  - [ADR-0019](0019-tester-mailing-list.md) mailing list;
  - [ADR-0021](0021-crews.md) Crews.
- Replaced: [ADR-0020](0020-solo-mode.md) solo mode, by the Daily ([ADR-0024](0024-daily-challenge.md)).

## Context
A product review and investor critique (20 December 2026) reached a hard verdict.

**The verdict.** The game is polished, but it's an **event tool, not a habit**. People play only when a group gathers and someone thinks to host. Nothing pulls a player back alone, and the last thing on screen is a feedback form. Kahoot, Jackbox, Quizizz and Trivia Crack already own "trivia with friends", and polish alone isn't a moat.

**What the best in the genre teach us.**
- **Wordle** became a daily ritual with one puzzle a day and a spoiler-free share grid.
- **Duolingo** made streaks (and streak freezes) the spine of retention.
- **Kahoot** and **Jackbox** proved that a room anyone joins in seconds, with the host paying, is a business.
- **HQ Trivia** proved the opposite lesson: cash prizes and live-only scheduling burn money and invite cheating.
- **No one yet combines** a daily world challenge, an instant party room, and real global answer data that makes every question a "wait, really?" moment.

That gap is our position.

Playtest 1 supports it. Groups finish games (27 of 27) and rematch (7 of 13 rooms). The most common request was to play without a group ([findings](../playtest/playtest-1-findings.md)).

## Decision

### Positioning
**Quiz Crown is the daily trivia game the whole world plays, and the party game your friends join in ten seconds.** It's for anyone, anywhere: content, language and fairness are designed for a room on any continent, never for one country by default.

### Five product pillars
Every feature serves at least one. A feature that serves none isn't built.
1. **Daily habit:** a reason to open the game every day, alone.
2. **Instant party:** a room anyone can join in seconds, with no app and no sign-up.
3. **Curiosity:** surprising facts, real world statistics and "go deeper" moments.
4. **Fair for the world:** questions, units and language that work for any room on Earth.
5. **Crown-worthy polish:** it feels like a premium game show, never a web form.

### Non-goals
- **No cash prizes, wagering or real-money rewards.** Cost per game stays near zero.
- **No pay-to-win.** Money never buys points, answers, time or rank.
- **No mandatory player accounts.** Players join with a nickname. Optional accounts, when they come, only save progress, under their own ADR.
- **No personal data from players** beyond what an optional account needs ([ADR-0009](0009-children-and-privacy.md) stands).

### Roadmap: four phases, two gates
Phases are gated by evidence, not by calendar. The week counts are a target.

| Phase | Target | Scope | Gate to pass before the next phase's big work |
|---|---|---|---|
| **A · Fix and rebrand** | weeks 1–2 | Playtest bug fixes, link previews (Open Graph), the Quiz Crown rename ([ADR-0022](0022-rename-to-quiz-crown.md)), analytics events ([ADR-0025](0025-answer-stats-and-analytics.md)), mailing list ([ADR-0019](0019-tester-mailing-list.md)) | A clean playtest on phone and desktop |
| **B · Daily and world stats** | weeks 3–6 | Daily challenge ([ADR-0024](0024-daily-challenge.md)), global answer stats and calibrated difficulty ([ADR-0025](0025-answer-stats-and-analytics.md)), streaks, share grid, content rules ([ADR-0026](0026-content-standard.md)) | **Habit proven:** players return the next day without reminders, and the trend rises |
| **C · Curiosity and reach** | weeks 7–10 | Go deeper and the fact collection, challenge links, knowledge profile, host accounts ([ADR-0015](0015-host-accounts.md)), Crews ([ADR-0021](0021-crews.md)), translation layer ([ADR-0027](0027-translation-layer.md)) | Shares bring in new players; Daily players start hosting rooms |
| **D · Monetise** | weeks 11–13 | TV / big-screen mode, the Pro plan, the first new languages | **Ready to raise:** real retention data and first paying hosts |
| **Later** | | Creator and AI packs, modes and power-ups, schools and events, Maths and Words ([ADR-0016](0016-school-subject-categories.md)) | |

Features in Phases C, D and Later that touch accounts, payments, ads, uploads or AI each need **their own ADR** before they're built. This ADR sets the direction, not those designs.

### Business model (direction; each part decided by its own ADR)
Players never pay to play. Hosts, schools, businesses and brands pay.

**Paid tiers:**
- **Pro**, for hosts: bigger rooms, all packs, custom and AI quizzes, TV-mode extras, no ads.
- **Schools and events**: 100+ players, branding, reports.
- **Sponsored packs**: always labelled, and they pass the content standard.
- **Cosmetics**: never pay-to-win.

**Advertising**, if any:
- only outside games, never during a question, reveal or podium;
- because children play, only contextual (non-personalised) ads, and only after the legal review [ADR-0009](0009-children-and-privacy.md) requires.

**Rules for every tier:**
- Prices follow purchasing power by region.
- A paywall never blocks joining a friend's room.

### What makes it valuable to a buyer or an advertiser
These are built in from the first Daily, not bolted on:
- **Retention data:** next-day, day-7 and day-30 return without reminders; streak lengths.
- **Viral data:** new players per room and per shared Daily.
- **A question bank calibrated by real global answer rates.** This is the data moat: competitors can copy screens, not millions of answers.
- **A brand-safe, family-safe audience** across countries.

## Consequences
- `docs/strategy.md` is rewritten around this ADR; the CLAUDE.md status and scope sections follow.
- Playtest 1 continues to its four-week mark as a baseline. Its kill rule is replaced by the Phase B gate.
- The $40/month budget ([ADR-0011](0011-cost-policy.md)) still holds until revenue or investment changes it. Every paid service is asked for first.
- Vercel's Hobby plan is non-commercial. Moving to Pro (about $20/month) must happen before any revenue (Phase D), and is asked for first.

## Alternatives considered
- **Stay party-only and polish further**: rejected. It doesn't answer "why come back tomorrow?", and it competes head-on with Kahoot and Jackbox.
- **Daily-only, dropping rooms**: rejected. Rooms are our acquisition engine: every room brings new players, for free.
- **Cash-prize live shows (the HQ model)**: rejected. Costs scale with success, and prizes invite cheating.
