# ADR-0037: New rounds, team play, reactions and more awards

- Status: Accepted
- Date: 2026-12-22
- Brings forward: "Modes and power-ups" and "Content depth" from the [feature specs](../product/feature-specs.md), as [ADR-0032](0032-build-complete-then-prove.md) decided.
- Adds to: [ADR-0005](0005-scoring-ruleset.md). Every new rule is a versioned ruleset or round modifier in the engine.

## Context
The review scored party excitement at 5 out of 10:
- "Today it plays much like Kahoot."
- Every question is four text answers.
- There are no surprises.
- A two-player match showed one award.

People remember the round where everything changed, the guess that was nearly right, and the team that came back.

**Benchmarks, and how we beat them:**
- **Trivia Crack:** variety in each session.
- **Jackbox:** surprise and emotion.
- **Pub quizzes:** picture rounds, closest-number tie-breakers and teams.
- **Kahoot:** team mode.
- **Ours:** we add the world's answers and an explanation to every new round type. Every surprise stays fair: it's announced before the question and decided by the server.

## Decision

### New round types
Each is a question format in the content pipeline. Each passes the content standard ([ADR-0026](0026-content-standard.md)) and records world stats like any question ([ADR-0025](0025-answer-stats-and-analytics.md)).

| Type | Play | Scoring |
|---|---|---|
| **True or false** | Two answers | As `classic@v2` |
| **Closest number** | A number pad (for example "How tall is Mount Kilimanjaro, in metres?"). The answer and units are shown both ways where it matters | Ruleset `closest@v1`: the closest players earn 1,000, others less the further they are, never below zero; an exact answer earns a bonus. Answers are compared on the server only |
| **Picture** | An image and four answers | As `classic@v2` |
| **Sound** | A short sound and four answers | As `classic@v2` |

- **Picture and sound assets** are our own or licensed for this use, with their licence recorded ([ADR-0010](0010-visual-identity-and-assets.md)): public-domain or CC0 images, illustrations we make, and sounds we generate.
  - Stored in a public bucket.
  - The file name never gives the answer away.
  - Each picture has alt text, and each sound has a text description, so blind and deaf players aren't shut out. A sound question also shows "Sound question" on screen.
- **Hosts choose which types appear** in the room settings. A quick game mixes in a few by default.
- **The Daily** stays four answers for now ([ADR-0024](0024-daily-challenge.md)).

### Surprises
- **Double points:** with *Surprises* on (the default in quick games), the server picks one or two questions per game for double points.
  - The pick comes from the game's stored seed, so the game can be replayed exactly.
  - Each is announced on the intro: "Double points!"
- **The Crown Round:** the last question can be the Crown Round, also announced, worth double. It gives a trailing player a real chance.
- **Live crown:** during a game, the current leader wears a small crown on the standings and the TV. Passing them takes the crown off their head.
- **Crown matches** ([ADR-0033](0033-crews-and-the-traveling-crown.md)) play without surprises in version 1, so the crown is settled on standard scoring.

### Team play
- The host turns on **Teams**: 2 to 4 teams, picked by players in the lobby or balanced by the server.
- **Team score:** the average of its members' points on each question, so a team of 3 can beat a team of 5.
- Individual points and awards still count. The finale shows the team podium first, then the top players.
- Team names are chosen from a preset list of our own, not typed, so they need no filter.

### Reactions
- On the reveal and the standings, players can tap one of 6 preset reactions, drawn as our own icons. No emoji, no text and no chat.
- Reactions float up on the other phones and the TV.
- Limited to one every 2 seconds per player.
- Sent as realtime messages and never stored. Only a count per game is recorded.

### More awards, and near misses
- **New awards,** computed by the engine from the event log, with warm copy that never mocks:
  - **Photo Finish:** the closest second place;
  - **Lightning:** the fastest single correct answer;
  - **Steady Hand:** no missed question;
  - **Late Bloomer:** the best second half;
  - **Bold Guess:** the most correct answers on questions most of the room missed.
- **At least 3 awards** in every game of 2 or more, each to a different player where possible.
- **Near misses** on results: "You were 40 points from the crown. Rematch?"

## Consequences
- **Engine:**
  - `closest@v1` and the round modifiers (double points, Crown Round);
  - team scoring;
  - the new awards;
  - each with table-driven tests before any UI.
- **Contracts and database:**
  - a question `type` column;
  - number answers;
  - asset references and licences;
  - the room's teams and surprise settings;
  - modifiers in the game's stored settings;
  - all answer keys still hidden until the round closes.
- **Content:** a first batch per new type, about 100 true or false, 100 closest number, 100 picture and 50 sound, drafted and approved as usual ([ADR-0007](0007-ai-question-pipeline.md)).
- **Storage:** assets in Supabase Storage on the free plan (1 GB). Images are compressed and sized for phones, within the bundle and network budgets.
- **The design guide** gets each format, the surprise intros, teams, reactions and the new awards first.
- **Measured:**
  - `reaction_sent` counts;
  - games with teams and surprises;
  - whether those games rematch more.

## Alternatives considered
- **Power-ups that players spend,** such as 50/50 or freeze: kept for later. They must be earned in the game, never sold (ADR-0023). They also add rules to learn, while surprises add drama with none.
- **Free-text answers:** spelling and language make fair marking hard across the world. Closest number covers the open-answer moment.
- **Typed team names or emoji reactions:** need moderation and break the no-emoji rule.
- **Betting points on the answer:** left out. It shades toward wagering.
