# ADR-0016: Maths and Words categories for school subjects

- Status: Accepted. Paused; scheduled for Later in the Daily-first roadmap ([ADR-0023](0023-daily-first-strategy.md))
- Date: 2026-12-18
- Changes: the Phase 1 category list in [`docs/strategy.md`](../strategy.md#4-product-scope-phase-1-classic-brawl), from 8 categories to 10.

## Context
BrainBrawl is played by families, and parents and children value questions that practise what is learnt at school. Science, Geography and History are already categories. Two common school subjects are missing: mathematics and English language.

## Decision
- Add two categories to Phase 1:
  - **Maths** (`maths`): mental arithmetic, fractions and percentages, shapes, measures, number patterns and puzzles.
  - **Words** (`words`): spelling, meanings, opposites and synonyms, word origins, grammar.
- About **50 questions each**, at least as many easy ones as hard ones, so younger players can join in.
- **Checked like the rest of the bank** ([ADR-0007](0007-ai-question-pipeline.md)): every question is reviewed by the owner in its pull request before it ships.
  - Maths answers are checked by calculation; the explanation shows the working.
  - Words answers cite a dictionary or reference entry, with the supporting quote checked word for word.
- **Language:** the app is in English. Words questions avoid spellings and words that differ between British and American English, and never offer one variant as the wrong answer to the other.
- **Family-friendly** rules apply as in every other category.
- Each category gets an original icon in the existing style ([ADR-0010](0010-visual-identity-and-assets.md)).

## Consequences
- The category list in the contracts, the host's setup screen and the design guide grow from 8 to 10. Existing games and rooms are unaffected.
- The "Select all" game draws from 10 categories.
- School **levels** (for example "ages 8–10") as a difficulty setting are a separate, later decision, after the family test.

## Alternatives considered
- **One "School" category mixing subjects**: rejected. Hosts want to pick the subject, and the other school subjects are already separate.
- **Levels now**: deferred. It changes setup and the question model, and needs evidence from real games first.
