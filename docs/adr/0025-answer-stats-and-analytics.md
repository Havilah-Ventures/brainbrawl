# ADR-0025: World answer stats, calibrated difficulty and analytics

- Status: Accepted
- Date: 2026-12-21
- Amends [ADR-0009](0009-children-and-privacy.md):
  - analytics events add a coarse country and a language;
  - anonymous aggregate statistics are kept with no time limit.

  Raw events are still deleted after 30 days, and nothing identifies a person.
- Builds on: the append-only `game_events` log and `metrics_daily` ([ADR-0013](0013-quality-gates-and-observability.md), `docs/tech/`).

## Context
Two problems from the review share one fix:
- **No sense of the world.** Players only compare against their room. Nothing tells them how rare their knowledge is.
- **Difficulty isn't calibrated.** Both review players scored 9/10 on Easy, and some wrong options gave the answer away.

Real answer rates fix both, and they become a **data moat**. Screens can be copied in weeks; a question bank calibrated by millions of answers from every country can't. The same data feeds the metrics investors and buyers will ask for. Trivia Crack and Kahoot record answers, but don't make the world's answer rate the moment of the reveal. We do.

## Decision

### Answer statistics per question
- A `question_stats` table holds, per question and per mode (room, Daily, challenge):
  - times answered and times correct;
  - how often each option was picked;
  - median answer time.

  It holds no ids and no per-person rows.
- **Only a player's first answer to a question counts.** Seeing a question again in a rematch doesn't skew it.
- The server updates stats when a question closes, in the same transaction that scores it.
- **Shown from 50 answers**, rounded to whole percent:
  - "Only 18% got this";
  - the answer split as bars, labelled with the option letter and shape as well as colour.

  Below 50, nothing is shown. We never show stats from tiny samples.
- On the Daily, the reveal says "The world so far today".

### Calibrated difficulty
- After **200 first answers** (Daily and room answers, weighted toward the Daily, which has no friends' bias), a question's difficulty comes from its real correct rate:
  - **Easy:** 70% or more;
  - **Medium:** 35–70%;
  - **Hard:** under 35%.

  The bands are tuned with data.
- Until then, the author's label is used. Room difficulty settings and the Daily's 2/3/2 curve both use the calibrated label when there is one.

### Question health and reports
- A question is **flagged for review** when, after 200 answers:
  - it's under 5% or over 97% correct;
  - an option is picked by under 2% (a giveaway distractor);
  - or it collects 3 or more player reports.
- **Report this question** on every reveal: wrong answer, unclear, out of date, or offensive. Anonymous, rate-limited, and Zod-validated.
- Flagged questions go to a review queue. Questions reported as offensive are pulled from play immediately, pending review.

### Analytics events
- Events go into `game_events`, under these exact names:
  - **rooms and games:** `room_created`, `room_joined`, `game_started`, `question_answered`, `game_finished`, `rematch_voted`;
  - **the Daily:** `daily_started`, `daily_finished`, `daily_shared`;
  - **challenges:** `challenge_created`, `challenge_opened`, `challenge_finished`;
  - **curiosity:** `fact_saved`, `go_deeper_opened`, `reminder_opted_in`;
  - **later phases:** `account_created`, `pro_checkout_started`, `pro_subscribed`.
- Every event carries:
  - the anonymous user id (the account id when accounts exist);
  - **language** (from the browser, like `en` or `pt-BR`);
  - **country** (two letters, from the hosting platform's edge header; the IP address itself is never stored);
  - mode;
  - a **referral source** when the session came from a share, a challenge or an invite link.
- **Raw events are deleted after 30 days**, as today.
- Before deletion, they're rolled up into anonymous daily aggregates, which are kept:
  - return rates (next day, day 7, day 30) by cohort;
  - streak distribution;
  - new players per room and per shared Daily;
  - Daily-to-room conversion.

### Dashboards
- The investor metrics are built as SQL views over the aggregates, readable in the Supabase dashboard:
  - return rates without reminders;
  - median streak and the share of players on 7+ days;
  - new players per game and per shared Daily;
  - Daily players who later join or host;
  - repeat hosts who upgrade;
  - question health.
- A product-analytics tool (for example PostHog's free tier) is **not** added now. If wanted later, it's asked for first ([ADR-0011](0011-cost-policy.md)).

## Consequences
- Migrations for `question_stats`, reports, the review flags, new event fields, and the aggregate tables and views. All have RLS, and none is readable by players except the rounded stats served with a reveal.
- The privacy page adds coarse country and language, and says that anonymous totals are kept.
- **No personal data is added.** Nothing here can be linked back to a person once raw events are deleted. It's the kind of clean, consented, aggregate data a buyer or an advertiser can rely on.
- Tests:
  - pgTAP: stats count first answers only; nothing below 50 is served; flags fire at the thresholds;
  - engine/unit: the band calculation.

## Alternatives considered
- **Show stats from the first answer**: noisy and misleading ("100% got this" from one player).
- **Keep raw events forever**: richer, but it breaks the 30-day promise for data tied to an id. Aggregates carry the value without the risk.
- **A third-party analytics SDK now**: adds weight to every page and a data processor to the privacy page. SQL views cover Phase B.
