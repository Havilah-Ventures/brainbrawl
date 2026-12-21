# ADR-0027: A translation layer from now on

- Status: Accepted
- Date: 2026-12-21

## Context
Quiz Crown is for the whole world ([ADR-0023](0023-daily-first-strategy.md)). "Global" means localised: each new language opens a new market for the same product. The first languages after English are Spanish, Portuguese, French and Hindi, an order the data may change.

We're in a good starting position:
- All copy already lives in one typed module (`apps/web/src/copy/en.ts`) behind `t(key, vars)`, which fails on a missing placeholder.
- No component hard-codes text.

Doing the groundwork now costs days. Doing it after the Daily and TV mode ship would cost weeks.

## Decision

### Interface text
- `t()` gains a **locale**. Each language is a catalogue with the same typed keys as `en.ts`; a missing key in another language falls back to English and is caught by a test.
- **Plurals and numbers** use the platform's `Intl` APIs:
  - `Intl.PluralRules` for "1 player / 2 players", with each language's own plural forms;
  - `Intl.NumberFormat` for points and percentages;
  - `Intl.DateTimeFormat` for dates.

  No hand-built formatting.
- **No new library** while our own layer covers this. If one is ever needed (for example for ICU message syntax), it's chosen by its own decision.
- **Choosing the language:** the browser's language by default, with a switch on the home screen, remembered on the device. The page's `lang` attribute follows it, for screen readers and fonts.
- **Layout is ready for longer words and right-to-left scripts:** logical CSS properties (start and end, not left and right), and no text baked into images.

### Questions
- Each translated question is its own record, linked to the original by `ref`, with its own review status and stats. A French correct rate isn't assumed to equal the English one.
- **Written or reviewed by native speakers. Never machine-translated into the live pool without review** ([ADR-0026](0026-content-standard.md)).
- **Units:** show both where it matters ("1,000 km (620 miles)"). Spelling follows the locale.
- **The Daily** is the same set worldwide, so each language's Daily must be ready before that language can launch.

### When
- **The layer**, with locale-aware `t()` and `Intl` formatting, lands in Phase A–B, with English as the only language. New copy goes through it from then on.
- **The first new languages** come in Phase D, once the Daily habit is proven.

## Consequences
- `copy/index.ts` and its tests change. Existing keys stay; `en.ts` stays the source catalogue.
- New tests:
  - every key exists in every catalogue;
  - plural forms per locale;
  - `lang` follows the chosen language.
- Fonts: Inter and Unbounded cover Latin scripts. Hindi (Devanagari) needs a matching font, chosen when it launches, with a check that it stays light on cheap phones.

## Alternatives considered
- **Add a library now** (for example next-intl): more than we need today, and it adds weight to every page.
- **Machine-translate the question pool**: fast, but wrong answers and awkward wording in a trivia game destroy trust.
- **Wait until a language is needed**: every screen built in the meantime would need reworking.
