# ADR-0020: Solo mode

- Status: Superseded by [ADR-0024](0024-daily-challenge.md) (the Daily challenge is how one person plays alone)
- Date: 2026-12-20
- Changes: in [`docs/strategy.md`](../strategy.md#4-product-scope-phase-1-classic-brawl), "extra modes" are out of scope until Phase 4; this ADR brings one, solo play, into Phase 1. The two-player minimum to start a game stays for every room except solo rooms.

## Context
In Playtest 1, three people asked unprompted how to play without their group: "Can you play this game alone?", "Can we play with random people", "Where can u play with other people" ([findings](../playtest/playtest-1-findings.md)).

Today a game needs a host and at least one other phone. Someone who enjoyed a game night has no way to play again until the group meets. A way to play alone gives a reason to open the game between group nights, which is what the playtest's comeback number measures. It also lets a new person try the game before inviting anyone.

## Decision
- **"Play solo" on the home page**, beside creating and joining a game.
- **The same game, with one player.** A solo game is a room of one, run by the same server loop: the database clock, the same questions and categories, the same settings (categories, difficulty, number of questions, time per question, family-friendly), and `classic@v1` scoring unchanged ([ADR-0004](0004-game-authority-boundary.md), [ADR-0005](0005-scoring-ruleset.md)). Answer keys still never reach the phone before a question closes.
- **Solo rooms are private.** They're marked as solo when created. No code or invite link is shown, and the join function refuses anyone else. The start check allows one player only in a solo room; every other room still needs two.
- **The results screen** shows your score, correct answers, best streak and the explanation for each question, with no podium or awards that compare players. Two buttons:
  - **Play again**, a new game in the same room with the same settings;
  - **Play with friends**, which opens a normal room with the same settings, ready to share.
- **Your best score** is kept on the phone only (local storage, like the sound setting), and shown on the results screen as "New best!" or "Your best: N". Nothing new is stored on the server, and there's no public leaderboard.
- The rating after each game stays, and solo games are counted separately in the daily metrics, so playtest numbers for groups stay clean.

## Consequences
- One migration: a solo flag on rooms, the join function refusing solo rooms, and the start check allowing one player in them. pgTAP tests cover all three.
- The engine needs no new rules: scoring is per player. Engine tests confirm a one-player game scores and finishes as normal.
- New screens and copy: the home button, a solo lobby (settings and Start, no code), and the solo results. The design guide gets a short section first, for approval.
- The `create` rate limit (5 rooms an hour per user) is enough, because "Play again" reuses the room.
- Load is small: one phone per solo game, the same database work as a two-player game. No extra cost ([ADR-0011](0011-cost-policy.md)).
- An end-to-end test plays a full solo game on one phone and checks that a second phone can't join it.

## Alternatives considered
- **Play with strangers (public matchmaking)**: rejected for now. Children play, and putting strangers together needs moderation, reporting and safety design that Phase 1 doesn't have. Solo covers "I want to play now" without that risk.
- **Solo against computer opponents**: fun, but the opponents' answers would have to be simulated, and that's a new rule set to design and test. It can come later on top of this.
- **A global leaderboard for solo scores**: needs accounts to be fair and nicknames to be moderated in public. It waits for Phase 3 (identity).
- **Run solo games entirely in the browser**: rejected. The phone would hold the answers and decide the score, which breaks server authority ([ADR-0004](0004-game-authority-boundary.md)), and personal bests would be trivial to fake.
