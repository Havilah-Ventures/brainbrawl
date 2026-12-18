# BrainBrawl Design Guide

> **Think Fast. Play Smart. Beat Your People.**

| | |
|---|---|
| Status | Step 1 (Foundations) approved. **Step 2 (Avatars and components) for review.** Step 3: all screen specs and mockups |
| Theme | Nexus Arena (the only Phase 1 arena, [ADR-0010](../adr/0010-visual-identity-and-assets.md)) |
| Tokens | [`tokens.json`](tokens.json) (W3C DTCG format), the single source of visual truth |
| Mockups | Open [`mockups/index.html`](mockups/index.html) in a browser |
| Last updated | 2026-12-17 |

This guide is the approval gate for Phase 1 UI work (ADR-0010). Where it conflicts with an ADR, the ADR wins.

## Contents
1. [Brand and voice](#1-brand-and-voice)
2. [Logo](#2-logo)
3. [Colour](#3-colour)
4. [Typography](#4-typography)
5. [Space, radius and elevation](#5-space-radius-and-elevation)
6. [Motion](#6-motion)
7. [Answer system](#7-answer-system)
8. [Nexus Arena theme config](#8-nexus-arena-theme-config)
9. [Accessibility rules](#9-accessibility-rules)
10. [Screen spec: Question (7–9)](#10-screen-spec-question-79)
11. [Preset avatars: the Brawlers](#11-preset-avatars-the-brawlers)
12. [Components](#12-components)
13. [Screens still to come](#13-screens-still-to-come)
14. [Open decisions](#14-open-decisions)
15. [Working with the tokens](#15-working-with-the-tokens)

---

## 1. Brand and voice

**Personality:** a premium neon game show in your living room. Competitive, quick and a bit cheeky, but never mean. It's a party, not an exam.

| We are | We are not |
|---|---|
| Energetic: short lines, active verbs | Shouty: no all-caps sentences, no stacked "!!!" |
| Playful rivalry ("Beat your people") | Mocking: we never shame a wrong answer or a last place |
| Clear first: the rules are always obvious | Clever at the cost of clarity |
| Family-safe | Edgy |

**Copy rules**
- Short. Buttons use 1–3 words with a verb: *Create game*, *Join*, *Start brawl*, *Rematch*.
- Speak to the player as "you". Name other players only by nickname.
- Wrong answers get warm, short lines (*"So close."*, *"Shake it off."*). Correct answers can brag a little (*"Big brain!"*).
- Error messages say what happened and what to do next: *"That code doesn't match a room. Check it with your host."*
- Numbers use thousands separators (12,480). Times show one decimal place (6.1 s).
- All copy lives in centralized modules (CLAUDE.md). Each screen spec lists its copy keys.

## 2. Logo

Files: [`assets/logo/mark.svg`](assets/logo/mark.svg) and [`assets/logo/lockup.svg`](assets/logo/lockup.svg).

- **Mark:** an arena hexagon (purple to cyan ring) around a gold-to-orange bolt, standing for *think fast*. The hexagon echoes answer A and gives the brand a shape the app can repeat. It reads at 20 px (favicon) and works as the PWA icon on navy.
- **Lockup:** the mark plus an Unbounded wordmark, with BRAIN in white and BRAWL in gold.
- **Clear space:** at least half the mark's height on every side. **Minimum size:** 20 px for the mark, 120 px wide for the lockup.
- **Backgrounds:** the logo sits on navy. A light-background version is not needed in Phase 1.
- **Before shipping:** the wordmark is live text in the draft. It must be converted to outlined paths so it renders without the font. This is tracked for Phase 0.
- **Don't:** recolour, stretch, add effects beyond the glow tokens, or put the logo on busy imagery.

## 3. Colour

A deep navy stage lit by **electric purple** and **cyan**, with **gold** for winning moments and the main action, and **orange** for heat (streaks, urgency).

### Roles (semantic tokens: components use these, never raw hex)

| Role | Token | Value | Use |
|---|---|---|---|
| App background | `semantic.bg.base` | navy-950 `#060918` | Page and arena base |
| Surface | `semantic.bg.surface` | navy-900 `#0B1026` | Panels, sheets |
| Raised | `semantic.bg.raised` | navy-800 `#131A3A` | Cards, answer tiles |
| Input | `semantic.bg.input` | navy-700 `#1D2652` | Text fields, empty slots |
| Border | `semantic.border.subtle` / `.strong` | `#2C3770` / `#5562A6` | Dividers / input outlines |
| Focus ring | `semantic.border.focus` | cyan-400 `#22D3EE` | Always-visible keyboard focus |
| Text | `semantic.text.primary` / `.secondary` / `.muted` | `#F5F7FF` / `#B4BCE3` / `#8C96C7` | Muted text is for captions only, never essential information |
| Main action | `semantic.action.primary` | gold-400 `#FFC53D` with navy text | **One per screen**: Create, Start, Rematch |
| Secondary action | `semantic.action.secondary` | purple-600 `#7C3AED` with white text | Join, secondary choices |
| Brand / electric | `semantic.accent.brand` / `.electric` | `#8B5CF6` / `#22D3EE` | Glows, highlights, timer |
| Highlight | `semantic.accent.highlight` | gold-400 | Scores, winners |
| Heat | `semantic.accent.heat` | orange-500 `#FF7A1A` | Streaks |
| Correct / wrong | `semantic.feedback.correct` / `.wrong` | `#2EE59D` / `#FF5470` | Always paired with an icon and a word |
| Locked | `semantic.feedback.locked` | ink-50 | Neutral white ring on a locked answer |

Hover states **darken** purple (lighter purple fails contrast with white text) and **lighten** gold.

### Contrast results

Generated by [`scripts/check-contrast.mjs`](scripts/check-contrast.mjs) from `tokens.json`. The thresholds are WCAG 2.2 AA: 4.5:1 for text (1.4.3), 3:1 for UI components and graphics (1.4.11). Rerun it after any colour change. It exits non-zero on a failure, so it can join CI in Phase 0.

| Foreground | Background | Use | Ratio | Min | Result |
|---|---|---|---|---|---|
| `text.primary` | `bg.base` | body text | 18.52 | 4.5 | pass |
| `text.secondary` | `bg.base` | secondary text | 10.61 | 4.5 | pass |
| `text.primary` | `bg.surface` | body text | 17.59 | 4.5 | pass |
| `text.secondary` | `bg.surface` | secondary text | 10.07 | 4.5 | pass |
| `text.primary` | `bg.raised` | body text | 15.88 | 4.5 | pass |
| `text.secondary` | `bg.raised` | secondary text | 9.09 | 4.5 | pass |
| `text.primary` | `bg.input` | body text | 13.53 | 4.5 | pass |
| `text.secondary` | `bg.input` | secondary text | 7.75 | 4.5 | pass |
| `text.muted` | `bg.base` | captions | 6.89 | 4.5 | pass |
| `accent.electric` | `bg.base` | cyan text (timer, links) | 10.96 | 4.5 | pass |
| `accent.highlight` | `bg.base` | gold text (scores) | 12.55 | 4.5 | pass |
| `purple.400` | `bg.base` | purple text | 7.28 | 4.5 | pass |
| `accent.heat` | `bg.base` | streak text | 7.59 | 4.5 | pass |
| `feedback.correct` | `bg.base` | correct label | 12.09 | 4.5 | pass |
| `feedback.wrong` | `bg.base` | wrong label, urgent timer | 6.37 | 4.5 | pass |
| `text.muted` | `bg.surface` | captions | 6.54 | 4.5 | pass |
| `accent.electric` | `bg.surface` | cyan text (timer, links) | 10.41 | 4.5 | pass |
| `accent.highlight` | `bg.surface` | gold text (scores) | 11.92 | 4.5 | pass |
| `purple.400` | `bg.surface` | purple text | 6.91 | 4.5 | pass |
| `accent.heat` | `bg.surface` | streak text | 7.21 | 4.5 | pass |
| `feedback.correct` | `bg.surface` | correct label | 11.48 | 4.5 | pass |
| `feedback.wrong` | `bg.surface` | wrong label, urgent timer | 6.05 | 4.5 | pass |
| `text.muted` | `bg.raised` | captions | 5.91 | 4.5 | pass |
| `accent.electric` | `bg.raised` | cyan text (timer, links) | 9.40 | 4.5 | pass |
| `accent.highlight` | `bg.raised` | gold text (scores) | 10.76 | 4.5 | pass |
| `purple.400` | `bg.raised` | purple text | 6.24 | 4.5 | pass |
| `accent.heat` | `bg.raised` | streak text | 6.51 | 4.5 | pass |
| `feedback.correct` | `bg.raised` | correct label | 10.36 | 4.5 | pass |
| `feedback.wrong` | `bg.raised` | wrong label, urgent timer | 5.46 | 4.5 | pass |
| `text.onAccent` | `action.primary` | dark text on fill | 12.55 | 4.5 | pass |
| `text.onAccent` | `action.primaryHover` | dark text on fill | 14.45 | 4.5 | pass |
| `text.onAccent` | `accent.electric` | dark text on fill | 10.96 | 4.5 | pass |
| `text.onAccent` | `feedback.correct` | dark text on fill | 12.09 | 4.5 | pass |
| `text.onAccent` | `answer.a` | dark text on fill | 9.71 | 4.5 | pass |
| `text.onAccent` | `answer.b` | dark text on fill | 6.13 | 4.5 | pass |
| `text.onAccent` | `answer.c` | dark text on fill | 5.98 | 4.5 | pass |
| `text.onAccent` | `answer.d` | dark text on fill | 10.12 | 4.5 | pass |
| `text.onAccent` | `feedback.wrong` | danger button | 6.37 | 4.5 | pass |
| `text.onAccent` | `text.primary` | selected segment | 18.52 | 4.5 | pass |
| `text.onPurple` | `action.secondary` | secondary button | 5.33 | 4.5 | pass |
| `text.onPurple` | `action.secondaryHover` | secondary button hover | 6.64 | 4.5 | pass |
| `answer.a` | `bg.raised` | answer tile border/badge | 8.32 | 3 | pass |
| `answer.b` | `bg.raised` | answer tile border/badge | 5.26 | 3 | pass |
| `answer.c` | `bg.raised` | answer tile border/badge | 5.12 | 3 | pass |
| `answer.d` | `bg.raised` | answer tile border/badge | 8.68 | 3 | pass |
| `border.focus` | `bg.base` | focus ring | 10.96 | 3 | pass |
| `border.focus` | `bg.raised` | focus ring | 9.40 | 3 | pass |
| `border.strong` | `bg.surface` | input boundary | 3.30 | 3 | pass |
| `feedback.locked` | `bg.raised` | locked ring | 15.88 | 3 | pass |

**49/49 pairs pass.** The first run caught a failure (the purple button's hover state was too light, 3.96:1) and the token was changed.

Not covered by the script: text drawn over gradients or glows. The rule for those is that text always sits on a solid or near-solid surface token. Glows only go behind borders and around shapes.

## 4. Typography

| Family | Use | Why |
|---|---|---|
| **Unbounded** (700, 800) | Headings, timer, scores, room code, logo | Wide and chunky: game-show energy that's still legible at a glance |
| **Inter** (400–700) | Questions, answers, body, controls | Built for screens, very readable at small sizes, has tabular figures |

Both are free under the SIL Open Font License and are self-hosted with `next/font` (no third-party font request in the app; the mockups use Google Fonts for convenience only). All score, timer and count numbers use `font-variant-numeric: tabular-nums`, so they don't jitter while counting up.

| Token | Size / weight / line height | Use |
|---|---|---|
| `displayXl` | 40 / 800 / 1.1, Unbounded | Room code, podium winner |
| `displayL` | 32 / 800 / 1.1, Unbounded | Screen titles, timer number |
| `displayM` | 24 / 700 / 1.2, Unbounded | Section titles |
| `displayS` | 18 / 700 / 1.2, Unbounded | Scores, chips, small headings |
| `question` | 22 / 700 / 1.3, Inter | Question text (`text-wrap: balance`) |
| `answer` | 18 / 600 / 1.25, Inter | Answer tiles |
| `body` / `bodyStrong` | 16 / 400 or 600 / 1.5, Inter | Body copy |
| `label` | 14 / 600 / 1.4, Inter | Buttons, metadata |
| `caption` | 12 / 500 / 1.4, Inter | Overlines and hints. **Smallest size allowed** |

Rules: text sizes are in `rem` in the app, so the user's own font-size setting scales everything. Layouts must hold at 200% text size. Long questions (up to 140 characters) step down from 22 px to 19 px rather than overflowing.

## 5. Space, radius and elevation

- **Grid:** 4 px. Scale: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64 (`space.1`–`space.16`).
- **Phone layout:** 16 px side padding, 12–16 px gaps. On wider screens, content stays in a column of at most 480 px (`size.contentMax`), centred on the arena backdrop.
- **Tap targets:** at least 48 × 48 px (`size.touchMin`). Answer tiles are at least 68 px tall (`size.answerTile`).
- **Radius:** 8 (small), 12 (inner panels), 18 (tiles), 24 (cards), pill (chips and buttons).
- **Elevation is light, not shadow.** On a dark stage, depth comes from lighter surfaces and coloured glows: `shadow.card` for lift, and `glowPurple`, `glowCyan`, `glowGold`, `glowCorrect`, `glowWrong` for emphasis. Glows are reserved for state and celebration, never decoration on idle elements.

## 6. Motion

Quick, confident, and bouncy only at moments that earn it.

| Token | Value | Use |
|---|---|---|
| `duration.instant` | 80 ms | Press feedback (scale to 0.97) |
| `duration.fast` | 150 ms | Hover, focus, toggles |
| `duration.base` | 240 ms | Most transitions, tile dimming |
| `duration.slow` | 400 ms | Screen changes, reveals |
| `duration.dramatic` | 700 ms | Podium rise, score count-up steps |
| `easing.standard` | `cubic-bezier(0.2, 0, 0, 1)` | Default |
| `easing.enter` | `cubic-bezier(0.05, 0.7, 0.1, 1)` | Things arriving |
| `easing.exit` | `cubic-bezier(0.3, 0, 0.8, 0.15)` | Things leaving |
| `easing.pop` | `cubic-bezier(0.34, 1.56, 0.64, 1)` | Overshoot for correct, podium, awards |

**Reduced motion** (`prefers-reduced-motion: reduce`) is always respected:

| Effect | Full motion | Reduced motion |
|---|---|---|
| Screen change | Slide + fade | Fade (150 ms) |
| Answer press | Scale 0.97 | None |
| Urgent timer | Red + pulse | Red, no pulse |
| Correct reveal | Pop + glow bloom | Glow appears, no pop |
| Score count-up | Counts up over 700 ms | Final number shown at once |
| Leaderboard reorder | Rows slide to new places | Rows swap instantly, with ▲/▼ rank-change labels |
| Confetti, sparks | Yes | Off |

Nothing flashes more than three times per second (WCAG 2.3.1).

## 7. Answer system

Four fixed slots, the same every round ([ADR-0010](../adr/0010-visual-identity-and-assets.md)). **Colour, letter and shape always appear together**, so colour is never the only cue.

| Slot | Colour | Shape | Token |
|---|---|---|---|
| A | Amber `#F5A524` | Hexagon | `color.answer.a` |
| B | Purple `#A374FF` | Star | `color.answer.b` |
| C | Blue `#3D8BFF` | Circle | `color.answer.c` |
| D | Green `#2BD46B` | Diamond | `color.answer.d` |

The shapes are in [`assets/answer-shapes.svg`](assets/answer-shapes.svg). The letter sits inside the shape in dark text (6.0–10.1:1). The pairing deliberately avoids the four-shape set used by well-known quiz products.

**Tile states**

| State | Visual | Non-colour cue |
|---|---|---|
| Default | Tinted tile, 2 px border in the slot colour | Letter + shape |
| Pressed | Scale 0.97 | — |
| Locked (yours) | White 3 px ring; other tiles dim to 45% | Lock icon + "Locked" |
| Correct | Green border, green wash, glow | Check icon + "Correct" |
| Wrong (yours) | Red border, red glow | ✕ icon + "Your answer" |
| Not picked, after reveal | Dimmed, with a count and distribution bar | Number |

Answer D is green and "correct" is also green. They stay distinct because correct always comes with the check icon and the word, and the D tile keeps its diamond.

## 8. Nexus Arena theme config

An arena is **data, not code** (ADR-0010). Phase 1 ships one. The shape of the config (finalized in the technical plan, validated by `contracts`):

```jsonc
{
  "id": "nexus",
  "name": "Nexus Arena",
  "tokens": "tokens.json",              // overrides on top of the base tokens; Nexus uses them as is
  "background": {
    "kind": "css",                       // Phase 1: pure CSS stage lights + perspective floor grid, 0 KB of images
    "image": null                        // later arenas may add AVIF/WebP art (cost approval first, ADR-0011)
  },
  "effects": { "confetti": "sparks-purple-cyan", "correctGlow": "glowCorrect" },
  "sounds": null                         // sound set lands in the polish milestone (see 12)
}
```

The Phase 1 backdrop (see the mockups) is CSS only: a purple light from above, a cyan glow from the floor, and a perspective grid that fades out. It costs nothing to deliver and adds no network weight.

## 9. Accessibility rules

These apply to every screen. Each screen spec adds its own specifics.

1. **Contrast:** every token pair in section 3 passes AA. New pairs get added to the script.
2. **Never colour alone:** answers, feedback and status always pair colour with an icon, a word, a letter or a shape.
3. **Focus:** a 3 px cyan ring with 3 px offset on `:focus-visible`, never removed.
4. **Targets:** at least 48 × 48 px, and at least 8 px apart.
5. **Semantics:** real `<button>`, `<a>`, `<ul>` and heading levels. One `<h1>` per screen.
6. **Screen readers:** status changes ("Locked in", "Correct, plus 1,654 points", "7 of 8 answered") go through a polite live region. The timer is announced only at 10 s and 5 s, not every second.
7. **Motion:** see section 6.
8. **Text scaling:** layouts hold at 200%. No text in images.
9. **Language:** `lang="en"` on the page. Copy is short and plain (about a reading age of 10).
10. **Sound and haptics** are always optional extras, never the only signal.

## 10. Screen spec: Question (7–9)

Mockup: [`mockups/question.html`](mockups/question.html), which shows answering, locked in and reveal.

**Purpose:** answer fast, see clearly that the answer is locked, then feel the result.

**Layout (top to bottom):** top bar (question number · category · your score and streak) → timer ring → question card → four answer tiles pushed down into thumb reach → room progress ("5 of 8 answered").

### States

| State | What the player sees | Triggered by |
|---|---|---|
| Answering | Timer counting down; all tiles active | Round snapshot with `status = open` |
| Urgent | At 5 s or less the timer turns red and pulses | Display clock |
| Locked in | Chosen tile ringed + "Locked"; others dimmed; "Locked in at 6.1 s · Waiting for N more…" | `submit_answer` returns `received_at` |
| Time's up, no answer | Tiles dimmed; "Time's up!" banner; streak indicator greys out | Display clock reaches 0 (still waiting for the server close) |
| Closing | "Checking answers…" (only shown if the close takes more than 600 ms) | Waiting for the round result |
| Reveal: correct | Points card (+total, Correct / Speed / Streak breakdown), explanation, correct tile glowing, answer counts | `apply_round_result` broadcast or snapshot |
| Reveal: wrong or missed | Card shows "Not this time" or "Missed it", +0, streak reset; your tile red with "Your answer"; correct tile glowing | Same |
| Reconnecting | Thin banner "Reconnecting…" over the current state; the timer keeps showing the server-based estimate | Channel drop |

States not in the mockup (time's up, wrong, missed, closing, reconnecting) will be mocked in step 3 alongside the system states.

### Behaviour
- **One tap locks.** There's no confirm and no changing your answer. This matches the unique `(round_id, player_id)` rule and keeps it fast. The tile reacts immediately (optimistic "Locking…"), and "Locked" is confirmed when the server returns. If the server rejects the answer (too late), the tile shows "Too late" and the time's-up state.
- **Timer authority:** the ring is drawn from `ends_at` and the client's estimated server-clock offset. It's display only. When it hits 0, input is disabled, but the round only closes on the server's word (ADR-0004).
- **Points breakdown** uses `classic@v1` exactly: 1,000 + speed `round(500 × (T − t) / T)` + streak `min(100 × (s − 1), 500)`. The mockup's numbers are worked out from that formula (6.1 s → t = 5.85 → speed 354).
- **Room progress** shows a count and anonymous filled slots, never who has answered what.
- **Keyboard:** keys 1–4 and A–D pick an answer on laptops.
- **Haptics:** a short vibration on lock where supported (Android). Never required.

### Copy keys
`question.counter` "Q {n}/{total}" · `question.meta` "Question {n} · {difficulty}" · `question.progress` "{answered} of {total} answered" · `question.locked` "Locked" · `question.lockedAt` "Locked in at {seconds} s" · `question.waitingFor` "Waiting for {count} more player…/players…" · `question.timeUp` "Time's up!" · `question.tooLate` "Too late" · `reveal.correct` "Correct!" · `reveal.wrong` "Not this time" · `reveal.missed` "Missed it" · `reveal.breakdown.base` "Correct" · `reveal.breakdown.speed` "Speed" · `reveal.breakdown.streak` "Streak ×{n}" · `reveal.gotIt` "{count} of {total} got it right" · `reveal.next` "Leaderboard in {seconds}…"

## 11. Preset avatars: the Brawlers

Gallery: [`mockups/avatars.html`](mockups/avatars.html). Files: [`assets/avatars/`](assets/avatars/), with [`manifest.json`](assets/avatars/manifest.json) listing every `presetId`.

24 original creatures, generated from shared parts by [`scripts/build-avatars.mjs`](scripts/build-avatars.mjs):

| | | | | | |
|---|---|---|---|---|---|
| Bolt · Robot | Hoot · Owl | Ember · Fox | Mochi · Cat | Pip · Penguin | Fizz · Alien |
| Chomp · Dino | Nova · Bunny | Brick · Bear | Gizmo · Bot | Ziggy · Frog | Sprout · Plant sprite |
| Blip · Slime | Rocket · Monkey | Quill · Hedgehog | Taro · Panda | Comet · Unicorn | Fang · Bat |
| Puff · Cloud | Spark · Dragon | Bubbles · Octopus | Chip · Hamster | Frost · Yeti | Mango · Parrot |

**Why creatures, not people:** they're kid-friendly, they sidestep skin-tone and gender representation in a fixed set of 24, they're instantly recognisable at 24 px, and they give BrainBrawl a cast of its own rather than generic stock faces.

**Style rules** (they also apply to every future avatar part):
- 128 × 128 canvas, clipped to a circle. Head and shoulders, centred, facing forward.
- One outline colour (`#060918`, the app background) at 3.5 px on the 128 canvas. Flat fills, at most one highlight, no gradients on the character.
- Big, friendly eyes with a white sparkle. Expressions are happy, curious or cheeky, never scary or sad.
- Background: a radial gradient from one of **eight colour families, three Brawlers each** (purple, cyan, gold, orange, green, blue, pink, teal), so neighbours in a lobby differ.
- The character's main colour must stand clear of its own background.
- The name is the accessible label (`<title>`). Name and species are shown in the picker.

**Behaviour** (to confirm in the technical plan):
- **Unique within a room:** two players can't hold the same Brawler at once. A room has at most 12 players and there are 24 Brawlers, so the picker always has options. The server enforces this.
- **Pre-selected:** a random free Brawler is pre-selected when joining, so "Join" is one tap after the nickname.
- **Phase 3 builder:** the generator's parts (head shape, ears, eyes, mouth, accessories, colours) are the starting vocabulary for `AvatarConfig` (ADR-0008).

Regenerate with `node docs/design/scripts/build-avatars.mjs`. Never hand-edit the SVG files.

## 12. Components

Sheet: [`mockups/components.html`](mockups/components.html). Styles live in [`mockups/mockup.css`](mockups/mockup.css), using tokens only.

| Component | States shown | Key rules |
|---|---|---|
| **Avatar** | Sizes 96 / 64 / 48 / 32 / 24; you, host, answered, offline, streak aura, champion crown | One component for preset, builder and upload (ADR-0008). Flags sit outside the picture and always pair colour with an icon (crown, check, wifi-off). The streak aura appears at 3+ in a row and stops spinning under reduced motion. 24 px is the minimum size |
| **Room code** | Host view with QR, copy, share | Unbounded 40, wide tracking. `aria-label` spells the code out character by character. The QR code holds the join link with the code filled in and is generated in the browser. Share uses the Web Share API, falling back to copy |
| **Player card** | You + host, ready, reconnecting, empty slot | 3-column grid, up to 12. Long names truncate with an ellipsis. Host sees a remove button (44 px target) on everyone else, behind a confirm dialog |
| **Code input** | Typing, error | One real `<input>` drawn as six cells: paste, autofill and screen readers work. Upper-cases as you type. Joins automatically on the 6th character |
| **Text input** | Default, focused, filter-rejected | Nickname 2–16 characters (to confirm in the technical plan). Filter errors never repeat or describe the rejected word: *"Let's pick a different name."* |
| **Category chip** | Selected, unselected | Multi-select (`aria-pressed`). Selected = purple border **plus** a tick box. At least one category stays selected |
| **Segmented control** | Difficulty, questions, timer | Single choice from presets only (ADR-0005). Selected = white pill with navy text |
| **Switch** | On, off | ON/OFF written in the track. Family-friendly is on by default (ADR-0009) |
| **Leaderboard row** | First, you, no change, offline | Movement shown as ▲/▼ plus a number. First place gets a gold wash, your row the cyan ring |
| **Progress pips** | Done, current, upcoming | Current question glows cyan. Labelled "Question 4 of 10" |
| **Button** | Primary, disabled with reason, loading, icon | A disabled button says *why* ("Need 2 players"). Loading keeps the width and shows a spinner plus a verb ("Starting…") |
| **Toast** | Info, success, error, reconnecting | Polite live region; errors use `role="alert"`. Never the only copy of important information |
| **Dialog** | Remove player | Only for hard-to-undo actions. The safe choice comes first and gets focus; Escape cancels |

**Icons:** generic UI icons come from **Lucide** (ISC licence, free, the shadcn/ui default). The brand mark, answer shapes and the eight category icons stay custom SVG.

**Copy keys** introduced here: `lobby.code.label` "Room code" · `lobby.copy` "Copy" · `lobby.share` "Share invite" · `lobby.waiting` "Waiting for players…" · `lobby.ready` "Ready" · `lobby.reconnecting` "Reconnecting…" · `lobby.needPlayers` "Need {n} players" · `join.code.notFound` "No room with that code. Check it with your host." · `join.nickname.label` "Your name" · `join.nickname.hint` "This is what everyone sees. No real names needed." · `join.nickname.rejected` "Let's pick a different name." · `setup.familyFriendly.on` "Questions suitable for all ages" · `setup.familyFriendly.off` "Off: questions may suit adults only" · `host.remove.title` "Remove {name}?" · `host.remove.body` "They'll leave the room and can't rejoin this game." · `host.remove.cancel` "Keep" · `host.remove.confirm` "Remove" · `toast.reconnecting` "Reconnecting…" / "Hang tight. Your score is safe." · `toast.copied` "Code copied"

## 13. Screens still to come

Step 3 specifies and mocks each of these in the same format as section 10.

| # | Screen | Notes |
|---|---|---|
| 1 | Home | Create game (gold), Join game (purple), tagline |
| 2 | Join | Six-character code (no ambiguous characters such as O/0 and I/1, to be confirmed in the technical plan), QR/deep-link prefill; errors: not found, full, expired |
| 3 | Player setup | Nickname with server-side filter feedback, avatar picker |
| 4 | Host setup | Categories (mixable), difficulty, question count, time per question, family-friendly toggle (on by default) |
| 5 | Lobby | Room code + QR + share, live presence grid, host remove/start, waiting view for non-hosts |
| 6 | Round intro | "Question 3 of 10", category, 3-2-1 |
| 10 | Leaderboard | Rank movement between rounds |
| 11–12 | Podium and awards | Top 3, then Brainiac, Speed Demon, Comeback King, Unlucky Genius |
| 13 | Final results | Standings, rematch, shareable result card (nicknames and scores only, ADR-0009) |
| 14 | System states | Reconnecting, late join, removed by host, offline, generic error, room expired |

## 14. Open decisions

Proposed defaults, to be confirmed before step 3 finishes. The award rules get stored in the ruleset (ADR-0005).

| Decision | Proposed default |
|---|---|
| Unlucky Genius rule | Most correct answers among players who finished outside the top 3. Only awarded in games with at least 4 players. Tie-break: lower total `t` on correct answers |
| Comeback King threshold | Biggest rank gain from the midpoint to the end, only awarded for a gain of at least 2 places |
| Host leaves mid-game | The game keeps going; the next player in join order becomes host (to be confirmed in the technical plan) |
| Removed players | Can't rejoin the same game (shown in the remove dialog). They can join the next game or a rematch. To confirm in the technical plan |
| Sound | Designed now (tick in the last 5 s, lock, correct, wrong, podium fanfare), produced in the polish milestone from licensed or original audio. Muted by default until the player taps, as browsers require |

## 15. Working with the tokens

```sh
node docs/design/scripts/build-css.mjs       # tokens.json → mockups/tokens.css
node docs/design/scripts/check-contrast.mjs  # WCAG check; exits 1 on any failure
node docs/design/scripts/build-avatars.mjs   # regenerates assets/avatars/*.svg + manifest.json
```

- Edit `tokens.json` only. `mockups/tokens.css` is generated.
- In Phase 0, the same tokens map into the Tailwind theme (`apps/web`), and the contrast script joins CI.
- Mockups are reference HTML, not production code. They use only tokens, so what's approved here is what gets built.
