# ADR-0038: Host-made quizzes

- Status: Accepted
- Date: 2026-12-22
- Brings forward: "Creator and AI packs" from the [feature specs](../product/feature-specs.md), as [ADR-0032](0032-build-complete-then-prove.md) decided, without uploads and without public sharing in version 1.
- Changes: [ADR-0007](0007-ai-question-pipeline.md). AI may draft questions for a host in the quiz maker, never during a game, behind a switch that stays off until the owner approves the cost.

## Context
"How well do you know Grandma?" is a quiz no rival can copy. Birthdays, weddings, churches, classrooms and offices want their own questions. The review lists personal quizzes as a reason to return and as the most likely thing a host would pay for.

**Benchmarks, and how we beat them:**
- **Kahoot** and **Quizizz** have big creator libraries.
- Our quizzes play in the same instant room, with the same drama, crown and TV mode.
- Templates make a personal quiz quick to write on a phone.

## Decision

### Making a quiz
- **Who:** a signed-in host at the account age ([ADR-0036](0036-host-sign-in-and-moving-phones.md)).
- **Where:** `/make` opens the quiz maker, on a phone or a laptop.
- **What a quiz holds:**
  - a title;
  - 5 to 30 questions;
  - per question: four answers, two for true or false, or a number for closest number ([ADR-0037](0037-rounds-teams-and-reactions.md));
  - the correct answer;
  - an optional explanation.
- **Pictures** come only from our own licensed library in version 1. **No uploads**, which need their own privacy and consent design ([ADR-0009](0009-children-and-privacy.md)).
- **Templates** to start from: "How well do you know…", birthday, team building, Bible study, class revision.
- **Answer positions** are shuffled on play, so a host's habit doesn't give answers away.

### Playing it
- In room settings, the host picks **My quizzes** instead of categories.
- **The host is the quizmaster:** they know the answers, so they run the game without a score. On TV mode, their phone holds the controls.
- **Answer keys** are kept on the server and reach phones only when each round closes, as for any question ([ADR-0004](0004-game-authority-boundary.md)).
- **Crown matches** can use a host-made quiz. The quizmaster is never eligible for the crown.
- **Stats:** answers to host-made questions never enter world stats, the public pool or calibration ([ADR-0025](0025-answer-stats-and-analytics.md)). The host sees how their room answered.

### Safety
- **Text checks:** every title, question and answer passes the filter used for nicknames and crew names, plus a stricter word list.
- **Family-friendly:** hosts under 18 have it forced on.
- **Reports:** players can report a question after the game ([ADR-0030](0030-reports-after-the-game.md)). Reports reach the host and us. We can hide a quiz or suspend a maker.
- **Private:** a quiz is played only in its maker's rooms. Sharing quizzes with other hosts, and a public library, need moderation at scale and wait for their own ADR.

### AI drafts, off until approved
- Behind a switch: **Draft with AI** writes questions from a topic the host types. It doesn't accept files or links.
- Each draft is marked as a draft, and the host must approve every question before the quiz can be played.
- **Spending limits:**
  - a hard limit on spend (ADR-0011's prepaid limit, with auto-recharge off);
  - a daily cap per host;
  - the host pass may raise the cap ([ADR-0039](0039-host-pass.md)).
- Never during a game, and drafts never reach the public pool ([ADR-0007](0007-ai-question-pipeline.md)).
- Turned on only after the owner approves the cost.

### Limits and data
- **Free:** 3 quizzes per host. With the host pass, up to 100.
- **Deleted** with the account, or after 24 months unused.
- **Stored:** quizzes and their questions, owned by the host's account, readable only by them, and through rooms they host. `/privacy` describes this before testers use it.

## Consequences
- **Migrations:**
  - host quizzes and their questions, with RLS;
  - room settings that point to a quiz;
  - selection that serves those questions with keys hidden;
  - world stats that skip them;
  - pgTAP tests for each.
- **Engine:** the quizmaster role, with no score and not in the ranking, and its tests.
- **The design guide** gets the quiz maker, the templates and the room picker first, approved before code.
- **End-to-end:** a host makes a 5-question quiz and two players play it. The host isn't ranked, and no answer key reaches a phone early.
- **Measured:**
  - `quiz_created` and `quiz_played`;
  - with the AI switch on, `quiz_ai_drafted`.
- **Cost:** none without AI. AI drafting is asked for first, with its monthly cap.

## Alternatives considered
- **Public sharing and a library now:** a public library needs moderation at scale, and children play. It waits.
- **Uploads now:** need consent and moderation design (ADR-0009).
- **AI that writes and plays without review:** rejected, as in ADR-0007.
- **The host plays and scores:** unfair, because they wrote the answers.
