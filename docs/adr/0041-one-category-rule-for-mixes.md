# ADR-0041: One question per category applies to classic mixes, not themed Dailies

- Status: Accepted
- Date: 2026-12-22
- Supersedes: in [ADR-0034](0034-faster-pace-and-launch-basics.md), "A fairer Daily mix", the words "whether written or assembled" and "Written Dailies that break the rule are fixed in the same PR".

## Context
ADR-0034 limited every Daily to one question per category. The review that asked for it saw an assembled mix with two questions on one theme.

But every written Daily is a themed day by design ([ADR-0024](0024-daily-challenge.md), the `daily_theme` of #61). The 14 Dailies the owner approved for 6 to 19 January 2027 include:
- a science day of 7 science questions;
- a geography day of 7 geography questions;
- a sports day of 7 sports questions.

Their theme is announced on Home. Applying the rule to them would undo every theme.

## Decision
- **Classic mixes,** the Daily assembled when no written one is scheduled, take at most one question per category. This is the engine's `daily@v2`: `daily@v1` with `mixCategoryMax` 1, and no other change.
- **Written Dailies** keep their theme. They're reviewed by a person before scheduling, as now.
- A mix records the ruleset version it was made with. The database refuses a `daily@v2` mix with two questions from one category, as a second line of defence.

## Consequences
- New mixes use `daily@v2`. Mixes already made keep `daily@v1`.
- Scoring, streaks and every other Daily rule are unchanged.
- No written Daily changes.

## Alternatives considered
- **Every Daily, as ADR-0034 said:** rejected by the owner. It removes themed days.
- **A cap on themed days, such as at most 5 of 7 from one category:** possible later if players find theme days narrow. Not needed now.
