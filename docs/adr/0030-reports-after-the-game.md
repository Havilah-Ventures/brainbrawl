# ADR-0030: Question reports after the game, not on the reveal

- Status: Accepted
- Date: 2026-12-22
- Supersedes: in [ADR-0025](0025-answer-stats-and-analytics.md), where "Report this question" is shown ("on every reveal"). The rest of ADR-0025's question health and reports stands: the four reasons, the flag at 3 reports, the hold on an offensive report, the review queue, anonymity, rate limits and Zod validation.

## Context
ADR-0025 put a "Report this question" link on every reveal. Every question in the bank is checked against a source before it goes live ([ADR-0026](0026-content-standard.md)). The owner's concern is that a report link on every reveal suggests we expect mistakes, at the moment a player is judging whether to trust the game. That costs credibility.

Reports are still needed. Facts go out of date, a source can be wrong, and a wording that reads clearly in one country can confuse another. When a Daily goes to everyone on the same day, the team should hear about a problem within hours, from a quiet channel, before it turns into screenshots on social media.

How others do it:

| Game | Where reports go | What we take |
|---|---|---|
| Duolingo | A flag on every exercise | Reports work; a flag on every screen is the part we avoid |
| Kahoot | Reports on a quiz's page, not during play | Play stays clean |
| Trivia Crack | Rate or report each question after the round | Ask once the moment has passed, with the questions listed |

## Decision
- **The reveal stays clean.** No report link on the room reveal or the Daily reveal: the answer, the explanation, the points and Go deeper only.
- **Rooms:** the rating card after a game ("Quick question") ends with a quiet line, *Was any question wrong or unclear?* It opens the game's questions as a list. The player picks one, then a reason (The answer is wrong · It's unclear · It's out of date · It's offensive), and one tap sends it. The thanks show in place. The card stays optional; a report can be sent with or without a rating.
- **The Daily:** it has no rating card, so the same line goes on the result screen, below the day's questions, and works the same way. A catch-up Daily can report too.
- **What can be reported:** only questions the player was shown in that game, or in their own Daily, after their answers are out. That's the same check as ADR-0025: the report names the round or the Daily question, never the question itself, and the server decides.
- **Unchanged from ADR-0025:** one report per player per question; three reports put a question in the review queue; one offensive report holds it out of rooms and new classic mixes at once; raw reports are deleted after 30 days and only totals with no ids are kept.
- **Wording:** the line asks; it doesn't apologise. No "Report" button, no flag icon, no red. It follows the brand voice ([ADR-0022](0022-rename-to-quiz-crown.md)): warm and plain.

## Consequences
- Fewer reports: some players won't remember a problem by the end of the game. The list of the game's questions jogs their memory, and the reports that come in are more deliberate.
- An offensive question is held a few minutes later than from the reveal: at the end of the game rather than at once. The review queue still lists it first.
- The server work from ADR-0025 doesn't change (`report_question`, the review queue, retention). The phone needs the game's question texts at the end: the results snapshot lists each round's question with its round id, which is safe because every answer is out by then. The Daily result gets the same list for its seven questions.
- The design guide moves the report link from §13.8–9 and §16 D3 to the rating card (§13) and the Daily result (§16 D4).
- Tests: the end-to-end tests report from the rating card and the Daily result, and check that no reveal shows a report link.

## Alternatives considered
- **Keep the link on every reveal (ADR-0025):** the most reports, but it puts doubt on every question at the moment of play.
- **No reports at all:** the cleanest screens, but mistakes would surface only on social media, and the team would have no quiet way to hear about an outdated fact or an offensive question.
- **A report link only on the Daily:** rooms move fast and few would use it there, but a wrong question in a room still needs a way back to us.
