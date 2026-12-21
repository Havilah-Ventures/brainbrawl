# ADR-0026: The content standard

- Status: Accepted
- Date: 2026-12-21
- Extends:
  - [ADR-0007](0007-ai-question-pipeline.md): source, quote and human approval;
  - [ADR-0017](0017-faith-civics-tech-categories.md): sensitive categories.

  It makes the rules below binding for every question in the public pool, hand-written or AI-drafted.

## Context
**Content quality is the product.** The review found two failures that no amount of polish hides:
- **Giveaway distractors** ("Automatic internet" for AI) made Easy feel like no game at all.
- **A regional skew:** 2 of 10 General Knowledge questions were about Nigeria and Africa, in a game for the whole world.

The best trivia brands are trusted because every answer is right and every wrong option is tempting. That trust is what we're building.

## Decision

### Eight rules every question must pass
1. **Correct and current.** Verified against a reliable source, stored with the source URL and supporting quote. Facts that change often (prices, office-holders, records) are tagged `volatile` with a review-by date, or left out.
2. **Fair for the world.**
   - A General Knowledge set or a Daily must be answerable by a curious person from any country.
   - Regional questions are tagged with their regions. In a mixed set, **no more than 1 in 10 questions** may come from any one country or region; the selector enforces this.
   - **Across the bank,** no single country may exceed **about 2% of a category**. No region may exceed its fair share: a world region's questions should roughly follow the share of the world's people and its global cultural footprint, never one region by default.
   - **Questions only one country would know** (its states, senators, national holidays, currency trivia) go into **opt-in regional packs** that a host chooses by name. They're never served in mixed play.
3. **Good distractors.** All four options must be plausible to someone who doesn't know the answer. No joke options in Medium or Hard; at most one light-hearted option in Easy, and never one that gives the answer away.
4. **One clear answer.** No trick wording, no "it depends".
5. **An explanation.** One line on the reveal, plus a **deeper fact** of 2–4 sentences with an optional source link. The deeper fact is required for Daily questions.
6. **Family filter respected.** Questions tagged family-safe contain nothing unsuitable for children. Every Daily question is family-safe.
7. **Sensitive topics handled with care.** Nothing that mocks beliefs, nationalities or groups. Faith & Beliefs questions are factual and respectful, and cover many traditions.
8. **Answer positions balanced.** Across each category file, the correct answer is spread across A–D, each position within 20–30%.

### The question record
Adds to what we store today (text, options, correct index, explanation, source URL and quote, category, difficulty, age rating, tags):
- `deeperFact` (optional; required for Daily questions);
- `regions` (`global`, or a list of regions or ISO country codes);
- `familySafe` (replacing the age rating's meaning; existing `all` maps to true);
- `volatile`, with a review-by date;
- `author` (a person, or the pipeline with model and prompt version);
- `reviewStatus`, with reviewer and date;
- `createdAt`;
- the link to its measured stats ([ADR-0025](0025-answer-stats-and-analytics.md)).

### Enforcement
- **`pnpm seed:build` checks everything a machine can check:** required fields, source present, answer-position balance, region tags, and a deeper fact on Daily questions. It fails the build otherwise.
- **People check what machines can't:** a second-person review for correctness, distractor quality and tone before a question goes live.
- **Measured stats check the rest:** giveaway distractors and miscalibrated questions are flagged automatically ([ADR-0025](0025-answer-stats-and-analytics.md)).

### An audit of today's bank
A keyword count on 2026-12-21 found the bank leaning on one country and one continent:
- Nigeria appears in 73 of 1,303 questions, almost as often as the USA (84) and the UK (78), and more than India (56) or China (44).
- Brazil appears in 23 and Indonesia in 8.
- Africa's share is 33% of Civics, 35% of Geography and 24% of History.

All 1,303 questions get one audit pass in Phase A–B:
- **Distractors:** replace any that give the answer away, starting with Easy, the problem the review found.
- **Regions:** tag every question.
  - Move single-country trivia into regional packs.
  - Write replacements from under-represented regions so no category shrinks: Latin America, South and South-East Asia, East Asia, the Middle East, Oceania, Central and Eastern Europe, the Caribbean and Indigenous peoples.
  - Civics leans toward world institutions (UN, EU, ASEAN, Mercosur, African Union).
  - `seed:build` fails if a cap is broken, so the skew can't creep back.
- **Positions:** fix the answer-position balance.
- **Deeper facts:** add them, starting with the questions most likely to be used in the Daily.

## Consequences
- The question schema and the seed JSON change by migration and by an update to the contracts' Zod schema. Existing questions are migrated with defaults: `familySafe` from `ageRating`, `regions: ["global"]` until tagged.
- The question tool and the AI pipeline ([ADR-0007](0007-ai-question-pipeline.md)) produce the new fields. AI drafts are always marked as drafts and never reach the public pool without human review.
- Sponsored packs, when they come, pass the same standard and are labelled "Sponsored".

## Alternatives considered
- **Rely on player reports alone**: too slow, and players leave before they report.
- **Strict quotas per country in every set**: impossible to satisfy with 7 questions. The 1-in-10 cap plus `global` tagging keeps sets fair without contortions.
