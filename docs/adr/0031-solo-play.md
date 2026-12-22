# ADR-0031: Solo play beside the Daily

- Status: Accepted
- Date: 2026-12-22
- Changes: [ADR-0024](0024-daily-challenge.md), which superseded [ADR-0020](0020-solo-mode.md) and listed "keep the solo mode of ADR-0020 instead" as a rejected alternative. The Daily stays first; this ADR adds free solo play beside it, as ADR-0024 allowed ("a free-play solo mode can return later on top of it"). It brings back ADR-0020's room of one, with changes for a Daily-first Home. It also adds to [ADR-0025](0025-answer-stats-and-analytics.md): two events, and a `solo` mode for world stats.

## Context
In Playtest 1, three people asked without being prompted how to play alone: "Can you play this game alone?", "Can we play with random people", "Where can u play with other people" ([findings](../playtest/playtest-1-findings.md)). The Daily answers part of that: one set of seven questions a day, the same for everyone. After it, a player on their own has nothing to play until tomorrow, unless they gather a group.

That gap costs us at the best moment. Someone who just finished the Daily and wants more is the most engaged player we have. Today the only next steps need other people. Every quiz game players compare us with lets them keep playing alone: Trivia Crack, QuizUp in its day, Kahoot's practice games, Duolingo's practice.

How we beat them on this moment:
- **Trivia Crack, Kahoot practice:** after every answer, we show how the world answered the same question, and explain the answer every time.
- **Duolingo practice:** one tap from Home with no sign-up, and a solo game leads back to the Daily, a room or (later) a challenge for a friend.

## Decision
**Four ways in.** Home offers, in this order:
1. *Play today's Daily*: gold, still the one primary action (ADR-0024).
2. *Play solo*: purple, full width.
3. "Playing with friends?" *Create a room* and *Join a room*: outline, side by side.

With the Daily switched off, Home shows the last three. The Daily result adds *Keep playing solo* under *3 things you learned*.

**A room of one.** A solo game runs on the room server loop with one player:
- the database clock, the same question selection and `classic@v1` scoring ([ADR-0004](0004-game-authority-boundary.md), [ADR-0005](0005-scoring-ruleset.md));
- answer keys still never reach the phone before a question closes;
- questions of a Daily that is still live somewhere stay out, as in every room, so solo can't spoil the Daily ([ADR-0024](0024-daily-challenge.md));
- questions the player has already seen are avoided, as in rooms.

**Private.** A solo room is marked solo when it's created:
- it shows no code, no QR and no invite link;
- the join function refuses anyone else;
- the start check allows one player only in a solo room; every other room still needs two.

**One tap to start.** *Quick game* starts at once: 10 mixed questions, 20 seconds each, family-friendly. *Choose* opens the usual settings (categories, difficulty, length, time, family-friendly) before *Start*.

**Play.** The question and reveal screens are the room's, including the points breakdown, the explanation and the world's answer split. There is no leaderboard, podium or award between players.

**Results:**
- points, correct answers and best streak, with the explanation for each question;
- "New best!" or "Your best: N", kept on the phone only (`qc.*` storage, like the sound setting); nothing new is stored on the server, and there is no public leaderboard;
- *Play again*: a new game in the same room with the same settings, and new questions;
- *Play with friends*: a normal room with the same settings, ready to share;
- *Play today's Daily*, when it's on and not yet played.

**Measured** ([ADR-0025](0025-answer-stats-and-analytics.md)):
- two new events: `solo_started` and `solo_finished` (with score and length);
- a solo game is a game like any other in `game_finished`, marked solo, so the room metrics stay comparable;
- solo answers count in world stats as first answers, under a new mode `solo`, so stats reach 50 answers sooner;
- what we watch: solo games per Daily player, and solo players who later host or join a room.

**Unchanged:** no accounts, no new personal data, no chat, and no strangers. `/privacy` needs no change: a solo game stores what a room stores.

## Consequences
- One migration: a `solo` flag on rooms; the join function refusing solo rooms; the start check allowing one player only there; the two events and the `solo` stats mode. pgTAP tests cover each.
- The engine needs no new rules: scoring is per player. Engine tests confirm a one-player game scores and finishes as normal.
- The design guide gets a §17 Solo first, with a mockup, for approval: Home with four ways in, the quick start, and the solo results.
- New screens and copy through `t()`: the Home button, the quick start, the solo results. The rooms' question and reveal screens are reused.
- The `create` rate limit (5 rooms an hour per user) is enough, because *Play again* reuses the room.
- Load and cost: one phone per game, the same database work as a two-player room; no new service ([ADR-0011](0011-cost-policy.md)).
- An end-to-end test plays a full solo game on one phone and checks that a second phone can't join it.
- A challenge link from a solo game (a friend plays the same set) comes with challenge links for rounds (Phase C, feature specs).

## Alternatives considered
- **The Daily as the only way to play alone (ADR-0024 as it stands):** builds the habit, but leaves an engaged player with nothing to do after seven questions.
- **Matchmaking with strangers:** rejected. Children play, and putting strangers together needs moderation, reporting and safety design we don't have. It needs its own ADR.
- **Computer opponents:** fun, but their answers would be simulated, a new ruleset to design and test. It can come later, on top of this.
- **A public solo leaderboard:** needs accounts to be fair and nicknames moderated in public. It waits for optional accounts.
- **Solo in the browser only:** rejected. The phone would hold the answers and decide the score, which breaks server authority (ADR-0004), and bests would be trivial to fake.
- **Unlimited Dailies, or a "Daily practice" of past Dailies:** past Dailies already return as catch-ups; making them unlimited would weaken the one-a-day moment.
