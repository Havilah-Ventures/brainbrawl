# ADR-0032: Build the complete game, prove it with testers, then move

- Status: Accepted
- Date: 2026-12-22
- Supersedes: the roadmap table and phase gates of [ADR-0023](0023-daily-first-strategy.md). Its positioning, five pillars, non-goals and business-model rules stand.
- Changes: the "Phases C, D and Later" sequencing in [`docs/product/feature-specs.md`](../product/feature-specs.md) and the scope lines in `CLAUDE.md`, once accepted.

## Context
Phases A and B shipped quickly. Today quizcrown.vercel.app has rooms of up to 30, the Daily with world answer stats, share and challenge links, question reports and solo play.

On 22 December 2026 the owner had the game reviewed independently, by playing it as a new user and by reading the live data. The reviews are kept privately, outside the repo. Their verdict:

| Area | Score |
|---|---|
| Engineering | 8/10 |
| Design | 7.5/10 |
| Content | 5/10 |
| Party excitement | 5/10 |
| Reasons to return | 4/10 |
| Business readiness | 2/10 |

The reviews asked for:
- **Embarrassments fixed:**
  - the QR code is cut off on a 375 px phone;
  - the final standings spoil the podium;
  - 13 seconds of fixed screens per question;
  - no terms page, sitemap or content security policy.
- **A signature mechanic:** a crown that travels inside a family, office or friend group.
- **TV mode.**
- **Variety and emotion:** new rounds, teams, reactions and more awards.
- **Lasting identity.**
- **Host-made quizzes.**
- **A paid host pass.**

The live data was better than feared:
- 33 of 33 games finished;
- 44% of rooms played a rematch;
- an average fun rating of 4.9 from 41 ratings;
- answer rates of 70%, 52% and 38% on easy, medium and hard questions, so difficulty is healthy as it is.

The owner's direction is different from ADR-0023's gates. Build the complete game first, on the free address. Test it with real people until a clear habit is proven. Only then move to an owned domain, and later consider moving the backend to AWS. The owner will meanwhile register the domain and file the trademark.

## Decision

### Stage 1: build everything, on quizcrown.vercel.app
The features decided by these ADRs are built now, each behind its own switch:
- the fixes and faster pace: [ADR-0034](0034-faster-pace-and-launch-basics.md);
- Crews with a traveling crown: [ADR-0033](0033-crews-and-the-traveling-crown.md);
- TV mode: [ADR-0035](0035-tv-mode.md);
- sign-in for hosts, and moving to a new phone: [ADR-0036](0036-host-sign-in-and-moving-phones.md);
- new rounds, teams, reactions and awards: [ADR-0037](0037-rounds-teams-and-reactions.md);
- host-made quizzes: [ADR-0038](0038-host-made-quizzes.md);
- the host pass, switched off: [ADR-0039](0039-host-pass.md).

The Phase C items already specified are built too: *Go deeper* and the fact collection, and the knowledge profile, kept on the server for a player's own identity.

**Still not built:**
- more languages;
- native apps;
- ads and paid marketing;
- matchmaking with strangers;
- chat;
- a dedicated room server, unless a measured limit forces one ([ADR-0012](0012-defer-dedicated-room-server.md)).

Each needs its own ADR, as before.

**A massive question bank.** The bank grows from about 1,370 live questions toward **10,000** before the public launch, including the new round types of ADR-0037.
- Every question still passes the content standard and is approved by a person ([ADR-0026](0026-content-standard.md), [ADR-0007](0007-ai-question-pipeline.md)).
- The world-fair caps still hold at that size: about 2% per country in a category, and 1 in 10 per region in any mixed set.
- Categories grow evenly, so no category runs thin.
- Drafting is done in batches, within ADR-0011's OpenAI limit. Approval is the real limit: about 8,600 new questions to read is the largest single job in Stage 1, so it runs alongside the code from the start.
- The seed build validates the bank, as it does today, and loads in parts, so a reload stays quick.

**Order of work:**
1. the basics from ADR-0034;
2. sign-in;
3. Crews and the crown;
4. TV mode;
5. rounds, teams and reactions;
6. host-made quizzes;
7. the host pass.

Each step lands in small PRs. Each is played on real phones before the next starts.

### Stage 2: Playtest 2, with the complete game
- Testers get every feature switched on. Crews and the crown run as the review's pilot: 10 groups for 4 weeks, made up of 5 families, 3 offices and 2 community groups.
- A private dashboard, built from the existing analytics ([ADR-0025](0025-answer-stats-and-analytics.md)), shows every week:

  | Measure | Target |
  |---|---|
  | Rooms opened that start a game | 70% or more |
  | Rooms that play a rematch | 30% or more |
  | Players back after 7 days | 12% or more |
  | New hosts who first came as guests | 10% or more |
  | New players brought in by each player | 0.5 or more |
  | The crown pilot's four measures | as in ADR-0033 |

  These targets guide the work. They are not gates.
- A load test before the playtest grows past friends and family. Supabase Realtime's free plan allows about 200 live connections, which is roughly six full rooms at once ([ADR-0011](0011-cost-policy.md)).

### The gate: 100 people returning daily
The move to the owned domain waits for this gate: **at least 100 players a day who also played the Daily the day before, every day for 14 days in a row.**
- "Played" means a finished Daily on that day's date (ADR-0024).
- The count comes from a nightly metric and is shown on the dashboard.

### Stage 3: the domain, then the backend
- **After the gate:**
  - the owner points the domain at Vercel;
  - quizcrown.vercel.app redirects to it with a 308, as the old address already does;
  - the Daily gets its launch date.
- **Before the public launch:**
  - the terms page and privacy policy are reviewed by a lawyer, with children's privacy and Crews in mind;
  - the email features that need a sending domain are switched on: sign-in codes and crown reminders.
- **Then the AWS question** is decided by [ADR-0040](0040-moving-to-aws.md).

### Unchanged
- [ADR-0011](0011-cost-policy.md): each paid service is asked for first, with its cost. These ADRs name each one where it arises.
- The non-negotiables in `CLAUDE.md`: server authority, rules in the engine, RLS, `t()`, accessibility and bundle budgets.

## Consequences
- `CLAUDE.md` "Current status" and "Scope discipline", `docs/strategy.md` and the feature specs are rewritten around these stages once this ADR is accepted.
- More features are live at once, so each has a switch. A broken feature can be turned off without a deploy of code.
- The Playtest 1 baseline still closes at its four-week mark, so Playtest 2 has something to compare with.
- About 30 to 40 PRs before Playtest 2. The order above means the earliest PRs fix what testers notice most.

## Alternatives considered
- **Keep ADR-0023's gates,** proving the Daily habit before building Crews or TV mode: rejected by the owner. Testers would judge an incomplete game, and the reviews found that the reasons to return are the very features the gates held back.
- **Build only the traveling crown and pilot it first,** as one review advised: the crown is still built first among the big features. But the owner wants the full game in testers' hands, so the other features follow without waiting for the pilot's result.
- **Move to the domain now:** cheap, but a public address invites traffic before the game is finished and proven. The domain can be registered now and pointed later.
