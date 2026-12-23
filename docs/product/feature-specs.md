# Feature specs and backlog

Every feature in the Quiz Crown plan, so nothing is lost between decisions. Specs here describe *what* and *why*. Anything that touches data, accounts, payments, ads, uploads or AI needs **its own ADR** before it's built ([ADR-0023](../adr/0023-daily-first-strategy.md)). Build order and the gate: [ADR-0032](../adr/0032-build-complete-then-prove.md).

Each feature names the best game that does something similar and the moment we must beat it on.

## Decided by ADR
| Feature | Phase | Decision |
|---|---|---|
| Rename to Quiz Crown | A | [ADR-0022](../adr/0022-rename-to-quiz-crown.md) |
| Playtest fixes, link previews | A | [Phase A](phase-a.md) |
| Opt-in mailing list | A | [ADR-0019](../adr/0019-tester-mailing-list.md) |
| Analytics events, world answer stats, calibrated difficulty | A–B | [ADR-0025](../adr/0025-answer-stats-and-analytics.md) |
| Content standard and world-fair bank | A–B | [ADR-0026](../adr/0026-content-standard.md) |
| Daily challenge, streaks, share grid | B | [ADR-0024](../adr/0024-daily-challenge.md) |
| Solo play beside the Daily | B | [ADR-0031](../adr/0031-solo-play.md) |
| Game-show polish, share images, every room recruits | A–C | [ADR-0028](../adr/0028-game-show-polish-and-sharing.md) |
| Translation layer | B–C | [ADR-0027](../adr/0027-translation-layer.md) |
| Build the complete game, then prove it | All | [ADR-0032](../adr/0032-build-complete-then-prove.md) |
| Faster pace, spoiler-free ending, launch basics | Build 1 | [ADR-0034](../adr/0034-faster-pace-and-launch-basics.md) |
| Sign-in for hosts, move to a new phone | Build 2 | [ADR-0036](../adr/0036-host-sign-in-and-moving-phones.md) (partly superseding [ADR-0015](../adr/0015-host-accounts.md)) |
| Crews and the traveling crown | Build 3 | [ADR-0033](../adr/0033-crews-and-the-traveling-crown.md) (superseding [ADR-0021](../adr/0021-crews.md)) |
| TV / big-screen mode | Build 4 | [ADR-0035](../adr/0035-tv-mode.md) |
| New rounds, teams, reactions, awards | Build 5 | [ADR-0037](../adr/0037-rounds-teams-and-reactions.md) |
| Host-made quizzes | Build 6 | [ADR-0038](../adr/0038-host-made-quizzes.md) |
| Host pass | Build 7 | [ADR-0039](../adr/0039-host-pass.md) |
| Moving to AWS | After the gate | [ADR-0040](../adr/0040-moving-to-aws.md) |

## Specs awaiting their own ADR

### Go deeper (Build, ADR-0032; started in the Daily)
*Benchmark:* nobody in trivia does this well. Wikipedia rabbit holes are the feeling we want, in a 20-second form.
- Every question carries a one-line explanation and an optional deeper fact (2–4 sentences, optional source link) ([ADR-0026](../adr/0026-content-standard.md)).
- **Save to my facts** builds a personal fact collection: on the device, or on the account when there is one.
- Follow-up curiosity hooks ("Why is its blood blue?") can open a linked question or fact.
- After every game and Daily: **"3 things you learned today"**.

### Challenge links (Phase C)
*Benchmark:* Wordle's shared grid, but playable. The link *is* the game.
- After any Daily or solo round, **Challenge a friend** creates a link to the same set, with the challenger's score on top ("I scored 8,400 on Space. Beat me"). No live room needed.
- The receiver plays with no sign-up. At the end, both scores show side by side, with **Rematch** and **Play today's Daily**.
- The challenger's score is signed by the server. Events: `challenge_created`, `challenge_opened`, `challenge_finished`.

### Knowledge profile (Build, ADR-0032; kept per identity, moved by ADR-0036)
*Benchmark:* Duolingo's profile and Chess.com's ratings: identity that's earned.
- Topic strengths and weak spots ("Top 9% worldwide in Science; weakest in Art"), from world answer stats.
- Levels, streak history, the fact collection, and avatar unlocks **earned by play, never bought**.
- Optional accounts: sign-in must work globally, by email link plus at least one social sign-in, with the providers chosen by the owner. Accounts only save progress; players never need one.

### TV / big-screen mode (decided: ADR-0035)
*Benchmark:* Jackbox and Kahoot. A shared screen turns a party, a classroom or an event into a show, and it's what hosts pay for.
- `/tv/[code]` for a shared screen: an animated lobby with a QR code, then the question, timer, answer split and leaderboard. **Phones become buzzers** showing only the four answer buttons.
- Works full-screen in any browser; casting is a later bonus.
- Music and stings follow the room's sound style, and **a mute control is always visible**.

### Creator and AI packs (host-made quizzes decided: ADR-0038; public library later)
*Benchmark:* Kahoot's and Quizizz's creator libraries. Teachers, streamers, companies and families make the content.
- Hosts create custom quizzes in an editor, or generate a draft from a topic, a PDF or a link.
- AI drafts are always marked as drafts and must pass the content standard. **The host reviews before playing.** Nothing AI-made reaches the public pool without human review ([ADR-0007](../adr/0007-ai-question-pipeline.md)).
- Uploads need the privacy and consent design that [ADR-0009](../adr/0009-children-and-privacy.md) requires.
- Trending packs and branding for churches, schools and company events.

### Languages (after the gate, own ADR)
- First languages after English: Spanish, Portuguese, French and Hindi, in an order the data may change ([ADR-0027](../adr/0027-translation-layer.md)).
- Questions are written or reviewed by native speakers; units shown both ways where it matters.

### Modes and power-ups (rounds, surprises, teams decided: ADR-0037; spendable power-ups later)
*Benchmark:* Trivia Crack's power-ups and game-show finales. Depth inside each session.
- Double-points final round, 50/50, steal, team battles, elimination ("last one standing").
- Power-ups are **earned in the game, never sold**. Each mode gets a new scoring ruleset version ([ADR-0005](../adr/0005-scoring-ruleset.md)).

### Content depth (new round types decided: ADR-0037; bank toward 10,000: ADR-0032)
- Picture rounds and audio rounds (original or licensed assets only, [ADR-0010](../adr/0010-visual-identity-and-assets.md)).
- New question types: true or false, closest number, put in order.
- Themed packs, seasonal packs (World Cup, Olympics, back to school, New Year) and regional packs.
- Sponsored packs: always labelled "Sponsored", and they pass the content standard.

### Weekly leaderboards (Later; needs accounts and moderation)
- Weekly world and friends leaderboards for the Daily, with nicknames moderated for public display.

## Monetisation rules (binding for every paid feature)
From [ADR-0023](../adr/0023-daily-first-strategy.md):
- Players never pay to play. Money never buys points, answers, time or rank.
- **Never show ads during a question, a reveal or the podium.** Ads are contextual only, because children play, and only after legal review.
- **A paywall never blocks joining a friend's room.**
- Sponsored content is always labelled.
- Prices follow purchasing power by region. **Local payment methods** in each market.
- **Tiers:**
  - Free: the Daily, rooms up to the free player cap, core packs;
  - Pro: bigger rooms, all packs, custom and AI quizzes, TV extras, no ads;
  - Schools and events: 100+ players, branding, reports, admin tools;
  - Cosmetics: avatar packs, frames, victory effects.

## Engineering requirements for these features
- **Feature flags** for the Daily, TV mode, Pro and new languages, so each rolls out gradually. A flag service is chosen by its own decision, and a paid one is asked for first ([ADR-0011](../adr/0011-cost-policy.md)).
- **Bundle size measured on every PR,** with a budget per route.
- **Tests:** unit tests for scoring, streaks, Daily scheduling and time-zone rollover. End-to-end tests for host → join → play → results, the Daily flow, and share links.
