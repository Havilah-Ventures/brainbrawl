# Quiz Crown Design Guide

> **Know more. Win the crown.**

| | |
|---|---|
| Status | **Approved** 2026-12-17 (PR #1), including the §14 defaults. Changes now go through a PR, and visual identity changes through the ADR-0010 gate |
| Theme | Nexus Arena (the only Phase 1 arena, [ADR-0010](../adr/0010-visual-identity-and-assets.md)) |
| Tokens | [`tokens.json`](tokens.json) (W3C DTCG format), the single source of visual truth |
| Mockups | Open [`mockups/index.html`](mockups/index.html) in a browser |
| Last updated | 2026-12-22 (§16, the Daily) |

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
11. [Preset avatars: the avatars](#11-preset-avatars-the-avatars)
12. [Components](#12-components)
13. [Screen specs](#13-screen-specs)
14. [Open decisions](#14-open-decisions)
15. [Working with the tokens](#15-working-with-the-tokens)
16. [The Daily (Phase B)](#16-the-daily-phase-b)
17. [Solo (Phase B)](#17-solo-phase-b)
18. [Pace, Next, the ending and the QR code (ADR-0034)](#18-pace-next-the-ending-and-the-qr-code-adr-0034)
19. [Your progress, moving phones and sign-in (ADR-0036)](#19-your-progress-moving-phones-and-sign-in-adr-0036)
20. [Crews and the traveling crown (ADR-0033)](#20-crews-and-the-traveling-crown-adr-0033)
21. [TV and big screen (ADR-0035)](#21-tv-and-big-screen-adr-0035)
22. [Rounds, surprises, teams and reactions (ADR-0037)](#22-rounds-surprises-teams-and-reactions-adr-0037)

---

## 1. Brand and voice

**Personality:** a premium neon game show in your living room. Competitive, quick and a bit cheeky, but never mean. It's a party, not an exam.

| We are | We are not |
|---|---|
| Energetic: short lines, active verbs | Shouty: no all-caps sentences, no stacked "!!!" |
| Playful rivalry ("Win the crown") | Mocking: we never shame a wrong answer or a last place |
| Clear first: the rules are always obvious | Clever at the cost of clarity |
| Family-safe | Edgy |

**Copy rules**
- Short. Buttons use 1–3 words with a verb: *Create game*, *Join*, *Start game*, *Rematch*.
- Speak to the player as "you". Name other players only by nickname.
- Wrong answers get warm, short lines (*"So close."*, *"Shake it off."*). Correct answers can brag a little (*"Big brain!"*).
- Error messages say what happened and what to do next: *"That code doesn't match a room. Check it with your host."*
- Numbers use thousands separators (12,480). Times show one decimal place (6.1 s).
- All copy lives in centralized modules (CLAUDE.md). Each screen spec lists its copy keys.

## 2. Logo

### Quiz Crown (approved 2026-12-21, live since the rename, ADR-0022)

Files in [`assets/logo/`](assets/logo/) (`pnpm design:sync` copies them into the app):
- `mark.svg`: the mark;
- `lockup.svg`: mark plus wordmark;
- `favicon.svg` (browser tab) and `favicon-32.png`;
- `app-icon.svg`, plus `icon-180.png` (Apple touch icon) and `icon-192.png` / `icon-512.png` (web app manifest).

- **Mark: the Classic Crown.**
  - **The crown:** a five-point crown in crown gold (`#FFE29A` → gold-400 `#FFC53D` → `#F59E0B`), with a navy outline (navy-950) so it holds its shape on any background.
  - **The purple gem** (`#C4B5FD` → purple-500 `#8B5CF6` → `#5B21B6`), cut as a diamond, echoes answer D's shape.
  - **Two cyan sparks** on the band.
  - **Why it works:** the crown is the prize and the verb ("win the crown"), and it reads in any language without a word.
- **Favicon:** the mark without the sparks, cropped tight, so it stays crisp at 16–32 px.
- **App icon:** the mark centred on a navy stage (a radial glow from navy-700 to navy-950). The platform applies its own corner mask, so the artwork is a full square.
- **In the crown room (ADR-0043), which replaces the three lines above:** the favicon and app icon are a flat crown in crown-room gold on the room's dark (`#0a0712`), with no gem, sparks, outline or glow; one shape that stays clear at 32 px. The manifest's theme and background colours are the same dark.
- **Lockup:**
  - the mark, then the wordmark **Quiz Crown** in Unbounded 800, with "Quiz" in white (`#F5F7FF`) and "Crown" in gold-400;
  - always written as two words.
  - In the app the wordmark is live text in the self-hosted Unbounded, so it stays crisp and translatable. `lockup.svg` also uses live text; outline it to paths before sending it outside the project (print, press kits).
  - The link-preview images (`apps/web/src/lib/og-card.tsx`) are in the crown room (ADR-0043): "Quiz Crown" in Bodoni Moda (bundled font files) on the room's dark, one gold hairline, no crown picture. The site card has the name, the rule and the tagline in italic; the invite, the Daily challenge and the shared crown link put the name small at the top over their own words. No names unless the sharer allowed them (ADR-0033).
- **Clear space:** at least half the mark's height on every side. **Minimum size:** 16 px for the favicon, 24 px for the mark, 140 px wide for the lockup.
- **Don't:**
  - recolour the crown or the gem;
  - add a second gem;
  - tilt the crown;
  - set the wordmark in any other font;
  - write "QuizCrown" as one word.
- Original artwork, drawn for this project ([ADR-0010](../adr/0010-visual-identity-and-assets.md)).

### The earlier mark (retired)

The hexagon-and-bolt mark was retired with the rename. It stays in git history only.

## 3. Colour

The crown room ([ADR-0043](../adr/0043-the-crown-room.md)): a dark, quiet room in cream and gold, with one purple. **Gold fill means "do this next"** (one gold button per screen, at most). **Purple fill means "correct"**, and nothing else gets a purple fill. No red anywhere; no cards, glows or gradients on controls. Every state also has a word, a letter or a shape.

Step 1 of ADR-0043 changed the values and kept the token names, so every screen follows. The primitive names from the neon theme (`navy`, `purple`, `cyan` and the rest) hold crown-room values until step 7 renames or removes them; the answer colours `answer.a`–`answer.d` stay until step 5 retires them.

### Roles (semantic tokens: components use these, never raw hex)

| Role | Token | Value | Use |
|---|---|---|---|
| Page | `semantic.bg.base`, `.surface`, `.raised` | `#0a0712` | The page. Surface and raised are the same: no cards |
| Text fields | `semantic.bg.input` | `#15101f` | Text fields, empty slots |
| Lines | `semantic.border.subtle` / `.strong` | `#3f3650` / `#8f7f9f` | Hairlines (decoration only) / field outlines |
| Focus ring | `semantic.border.focus` | `#f0c97a` | 2 px with a 2 px gap |
| Text | `semantic.text.primary` / `.secondary` / `.muted` | `#f4ead6` / `#ddd3c1` / `#c9bfae` | Headings and answers / body / captions |
| Out of play | `semantic.text.dim` (`color.text.dim`) | `#a79bb8` | Answers out of play |
| Main action | `semantic.action.primary` / `.primaryHover` | `#e2b35a` / `#f0c97a`, text `#1a1006` | **One per screen** |
| Gold accent | `semantic.accent.highlight` | `#e2b35a` | Small gold marks: icons, kickers, the rule |
| Correct | `semantic.feedback.correct` | `#5a22b8` | **A fill**, with cream text; never text or a thin line |
| Wrong | `semantic.feedback.wrong` | `#c9bfae` | Always with the words "Your answer" or "Not this time" |
| Last 5 seconds | `semantic.feedback.timerUrgent` | `#f0c97a` | The timer |
| Text on the plaque | `color.plaque.ink` | `#2a1a08` | Live HTML on the brass |

### Contrast results

Generated by [`scripts/check-contrast.mjs`](scripts/check-contrast.mjs) from `tokens.json`. The thresholds are WCAG 2.2 AA: 4.5:1 for text (1.4.3), 3:1 for UI components and graphics (1.4.11). Rerun it after any colour change; it exits non-zero on a failure.

| Foreground | Background | Use | Ratio | Min | Result |
|---|---|---|---|---|---|
| `text.primary` | `bg.base` | body text | 16.72 | 4.5 | pass |
| `text.secondary` | `bg.base` | secondary text | 13.46 | 4.5 | pass |
| `text.primary` | `bg.surface` | body text | 16.72 | 4.5 | pass |
| `text.secondary` | `bg.surface` | secondary text | 13.46 | 4.5 | pass |
| `text.primary` | `bg.raised` | body text | 16.72 | 4.5 | pass |
| `text.secondary` | `bg.raised` | secondary text | 13.46 | 4.5 | pass |
| `text.primary` | `bg.input` | body text | 15.62 | 4.5 | pass |
| `text.secondary` | `bg.input` | secondary text | 12.58 | 4.5 | pass |
| `text.muted` | `bg.base` | captions | 10.98 | 4.5 | pass |
| `accent.highlight` | `bg.base` | gold text (scores) | 10.29 | 4.5 | pass |
| `text.dim` | `bg.base` | answer out of play | 7.63 | 4.5 | pass |
| `feedback.wrong` | `bg.base` | wrong label | 10.98 | 4.5 | pass |
| `feedback.timerUrgent` | `bg.base` | last 5 seconds | 12.68 | 4.5 | pass |
| `text.muted` | `bg.surface` | captions | 10.98 | 4.5 | pass |
| `accent.highlight` | `bg.surface` | gold text (scores) | 10.29 | 4.5 | pass |
| `text.dim` | `bg.surface` | answer out of play | 7.63 | 4.5 | pass |
| `feedback.wrong` | `bg.surface` | wrong label | 10.98 | 4.5 | pass |
| `feedback.timerUrgent` | `bg.surface` | last 5 seconds | 12.68 | 4.5 | pass |
| `text.muted` | `bg.raised` | captions | 10.98 | 4.5 | pass |
| `accent.highlight` | `bg.raised` | gold text (scores) | 10.29 | 4.5 | pass |
| `text.dim` | `bg.raised` | answer out of play | 7.63 | 4.5 | pass |
| `feedback.wrong` | `bg.raised` | wrong label | 10.98 | 4.5 | pass |
| `feedback.timerUrgent` | `bg.raised` | last 5 seconds | 12.68 | 4.5 | pass |
| `text.onAccent` | `action.primary` | dark text on fill | 9.66 | 4.5 | pass |
| `text.onAccent` | `action.primaryHover` | dark text on fill | 11.90 | 4.5 | pass |
| `text.onAccent` | `feedback.wrong` | danger button | 10.30 | 4.5 | pass |
| `text.onPurple` | `feedback.correct` | correct answer fill | 7.47 | 4.5 | pass |
| `text.primary` | `feedback.correct` | text on the correct fill | 7.47 | 4.5 | pass |
| `jewel.emptyRing` | `bg.base` | jewel not reached | 3.82 | 3 | pass |
| `jewel.missedRing` | `bg.base` | missed jewel | 5.87 | 3 | pass |
| `jewel.setting` | `bg.base` | current jewel ring | 10.29 | 3 | pass |
| `jewel.missedMark` | `jewel.missedFill` | missed jewel cross | 9.87 | 3 | pass |
| `text.onAccent` | `text.primary` | selected segment | 15.69 | 4.5 | pass |
| `border.focus` | `bg.base` | focus ring | 12.68 | 3 | pass |
| `border.focus` | `bg.raised` | focus ring | 12.68 | 3 | pass |
| `border.strong` | `bg.surface` | input boundary | 5.42 | 3 | pass |

**All pairs pass.**

## 4. Typography

| Family | Use | Why |
|---|---|---|
| **Bodoni Moda** (400, 500, 600, italic 500) | Headings, questions, answers, timer, scores, room code, the name on the plaque | A museum's quiet confidence; the crown room's voice (ADR-0043) |
| **Inter** (400, 500) | Body, captions, controls | Built for screens, very readable at small sizes, has tabular figures |

Both are free under the SIL Open Font License and are self-hosted with `next/font`. Bodoni Moda's optical-size axis is not loaded, and `font-optical-sizing: none` is set on `body`, `button`, `input`, `select` and `textarea`: with it on, thin strokes vanish at large sizes. All score, timer and count numbers use `font-variant-numeric: tabular-nums`.

| Token | Size / weight / line height | Use |
|---|---|---|
| `displayXl` | 44 / 400 / 1.1, Bodoni Moda | Room code, the reveal title, podium winner |
| `displayL` | 34 / 400 / 1.1, Bodoni Moda | Screen titles, timer number |
| `displayM` | 26 / 500 / 1.2, Bodoni Moda | Section titles |
| `displayS` | 20 / 500 / 1.2, Bodoni Moda | Scores, small headings |
| `question` | 28 / 400 / 1.2, Bodoni Moda | Question text (`text-wrap: balance`) |
| `answer` | 22 / 400 / 1.25, Bodoni Moda | Answers |
| `body` / `bodyStrong` | 16 / 400 or 500 / 1.5, Inter | Body copy |
| `label` | 14 / 500 / 1.4, Inter | Buttons, metadata |
| `caption` | 13 / 400 / 1.4, Inter | Overlines and hints. **Smallest size allowed** |

Rules: text sizes are in `rem` in the app, so the reader's own text-size setting scales everything. Layouts must hold at 200% text size. Step 5 steps questions down 34, 28 and 24 px so all four answers stay visible at 375 × 667. Other scripts fall back to a matching serif chosen in that language's ADR.

## 5. Space, radius and elevation

- **Grid:** 4 px. Scale: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64 (`space.1`–`space.16`).
- **Phone layout:** 16 px side padding, 12–16 px gaps. On wider screens, content stays in a column of at most 480 px (`size.contentMax`), centred.
- **Tap targets:** at least 48 × 48 px (`size.touchMin`). Answers are at least 64 px tall.
- **Radius:** 4 px everywhere (`radius.*`): buttons, fields and highlights. No pill shapes.
- **No elevation.** There are no shadow or glow tokens; things are separated by space and 1 px lines, never boxes in boxes.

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

> **Retired by ADR-0043.** Answers are lettered hairline rows (`AnswerRow`): the letter, the words, and "Locked", "Your answer" or "Correct" in words, with purple only as the fill behind the right answer. The answer colours, shapes and tile size below were removed from `tokens.json` in step 7; the older mockups keep them in `mockups/legacy-tokens.css`. This section stays as a record.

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
  "sounds": "synth-nexus"                // Web Audio recipes in apps/web/src/lib/sound.ts (see 14)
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

Time's up and wrong are mocked in [`mockups/flow-round.html`](mockups/flow-round.html); reconnecting in [`mockups/states.html`](mockups/states.html).

### Behaviour
- **One tap locks.** There's no confirm and no changing your answer. This matches the unique `(round_id, player_id)` rule and keeps it fast. The tile reacts immediately (optimistic "Locking…"), and "Locked" is confirmed when the server returns. If the server rejects the answer (too late), the tile shows "Too late" and the time's-up state.
- **Timer authority:** the ring is drawn from `ends_at` and the client's estimated server-clock offset. It's display only. When it hits 0, input is disabled, but the round only closes on the server's word (ADR-0004).
- **Points breakdown** uses `classic@v1` exactly: 1,000 + speed `round(500 × (T − t) / T)` + streak `min(100 × (s − 1), 500)`. The mockup's numbers are worked out from that formula (6.1 s → t = 5.85 → speed 354).
- **Room progress** shows a count and anonymous filled slots, never who has answered what.
- **Keyboard:** keys 1–4 and A–D pick an answer on laptops.
- **Haptics:** a short vibration on lock where supported (Android). Never required.

### Copy keys
Since the crown room (ADR-0043, step 5) the question and reveal use the shared words in `copy/room.ts` (`play.*`, `row.*`, `reveal.*`, `count.*`; §13, 7–9). Kept from the list below: `question.progress`, `question.lockedAt`, `question.waitingFor…`, `question.checking`, `question.tooLate`, `question.locking`. The rest is the record of Phase 1:
`question.counter` "Q {n}/{total}" · `question.meta` "Question {n} · {difficulty}" · `question.progress` "{answered} of {total} answered" · `question.locked` "Locked" · `question.lockedAt` "Locked in at {seconds} s" · `question.waitingFor` "Waiting for {count} more player…/players…" · `question.timeUp` "Time's up!" · `question.tooLate` "Too late" · `reveal.correct` "Correct!" · `reveal.wrong` "Not this time" · `reveal.missed` "Missed it" · `reveal.breakdown.base` "Correct" · `reveal.breakdown.speed` "Speed" · `reveal.breakdown.streak` "Streak ×{n}" · `reveal.gotIt` "{count} of {total} got it right" · `reveal.next` "Leaderboard in {seconds}…"

## 11. Preset avatars: the avatars

Gallery: [`mockups/avatars.html`](mockups/avatars.html). Files: [`assets/avatars/`](assets/avatars/), with [`manifest.json`](assets/avatars/manifest.json) listing every `presetId`.

36 original creatures (24 at launch, 12 more with ADR-0018), generated from shared parts by [`scripts/build-avatars.mjs`](scripts/build-avatars.mjs):

| | | | | | |
|---|---|---|---|---|---|
| Bolt · Robot | Hoot · Owl | Ember · Fox | Mochi · Cat | Pip · Penguin | Fizz · Alien |
| Chomp · Dino | Nova · Bunny | Brick · Bear | Gizmo · Bot | Ziggy · Frog | Sprout · Plant sprite |
| Blip · Slime | Rocket · Monkey | Quill · Hedgehog | Taro · Panda | Comet · Unicorn | Fang · Bat |
| Puff · Cloud | Spark · Dragon | Bubbles · Octopus | Chip · Hamster | Frost · Yeti | Mango · Parrot |
| Leo · Lion | Tusk · Elephant | Shelly · Turtle | Lulu · Llama | Snooze · Sloth | Gumnut · Koala |
| Stripes · Tiger | Twiga · Giraffe | Splash · Whale | Honey · Bee | Bandit · Raccoon | Fluff · Sheep |

**Why creatures, not people:** they're kid-friendly, they sidestep skin-tone and gender representation in a fixed set, they're instantly recognisable at 24 px, and they give Quiz Crown a cast of its own rather than generic stock faces.

**Style rules** (they also apply to every future avatar part):
- 128 × 128 canvas, clipped to a circle. Head and shoulders, centred, facing forward.
- One outline colour (`#060918`, the app background) at 3.5 px on the 128 canvas. Flat fills, at most one highlight, no gradients on the character.
- Big, friendly eyes with a white sparkle. Expressions are happy, curious or cheeky, never scary or sad.
- Background: a radial gradient from one of **eight colour families, three avatars each** (purple, cyan, gold, orange, green, blue, pink, teal), so neighbours in a lobby differ.
- The character's main colour must stand clear of its own background.
- The name is the accessible label (`<title>`). Name and species are shown in the picker.

**Behaviour** (to confirm in the technical plan):
- **Unique within a room:** two players can't hold the same avatar at once. A room has at most 30 players and there are 36 avatars (ADR-0018), so the picker always has options. The server enforces this.
- **Pre-selected:** a random free avatar is pre-selected when joining, so "Join" is one tap after the nickname.
- **Phase 3 builder:** the generator's parts (head shape, ears, eyes, mouth, accessories, colours) are the starting vocabulary for `AvatarConfig` (ADR-0008).

Regenerate with `node docs/design/scripts/build-avatars.mjs`. Never hand-edit the SVG files.

## 12. Components

Sheet: [`mockups/components.html`](mockups/components.html). Styles live in [`mockups/mockup.css`](mockups/mockup.css), using tokens only.

| Component | States shown | Key rules |
|---|---|---|
| **Avatar** | Sizes 96 / 64 / 48 / 32 / 24; you, host, answered, offline, streak aura, champion crown | One component for preset, builder and upload (ADR-0008). Flags sit outside the picture and always pair colour with an icon (crown, check, wifi-off). The streak aura appears at 3+ in a row and stops spinning under reduced motion. 24 px is the minimum size |
| **Room code** | Host view with QR, copy, share | Unbounded 40, wide tracking. `aria-label` spells the code out character by character. The QR code holds the join link with the code filled in and is generated in the browser. Share uses the Web Share API, falling back to copy |
| **Player card** | You + host, ready, reconnecting, empty slot | 3-column grid, up to 30; the page scrolls. Long names truncate with an ellipsis. Host sees a remove button (44 px target) on everyone else, behind a confirm dialog |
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

### The crown room's shared parts (ADR-0043, step 2)

In `apps/web/src/components/room/`. The table above describes the neon components; screens move to these parts in steps 3–6, and step 7 removes what's left.

| Part | Rules |
|---|---|
| **Button** (`ui/button.tsx`) | Primary: the gold fill, Bodoni 600, 21 px on phones and 24 px from 1024 px; **one per screen**. Secondary: a text link in the display font, underlined on hover. Ghost: a 1 px outline. Danger: a cream outline, never red; its words say what happens. 4 px corners; no glows or press-scaling |
| **Link grid** (`LinkGrid`) | Secondary choices as words in the display font, two to a row, hairlines between. An odd last item takes the row |
| **Field** (`form.module.css`) | 1 px outline (`border.strong`), 4 px corners, the focus ring 2 px with a 2 px gap. Segments: a cream fill with dark text when chosen. Switches: square, ON/OFF in the track. Switch rows are hairline rows, not cards |
| **Hairline list** (`HairlineList`, `HairlineRow`, `StatRow`) | Rows divided by 1 px lines: names left in Inter, numbers right in Bodoni with tabular figures. Stats stand side by side with a line between |
| **Jewels** (`Jewel`, `JewelRow`, `JewelKey`) | One jewel a question: right (purple), right and fast (teal), missed (a cross), current (a gold ring), not reached (a faint ring); the shapes tell them apart without colour. Up to 10 on a row, more split over two. The row is one image with one label: "Question 6 of 7. 4 right, 1 missed so far." A jewel sets in 300 ms; nothing loops. Colours: `color.jewel.*` |
| **Plaque** (`Plaque`, `PlaqueText`, `PlaqueName`) | Words on the brass are live HTML in plaque ink, placed in percentages of the image box (`SCENE_PLAQUE`) and sized in container units. A name up to 16 characters shrinks to one line and is never cut off; no holder shows a blank line, read out as "No one yet" |
| **Top bar** (`TopBar`, `TopBarLink`) | "Quiz Crown" in words, no crown icon (the scene or the jewels carry the one crown), and one quiet link at the right |
| **Answer row** (`AnswerRow`, step 4) | A real button at least 64 px tall: the italic gold letter, the answer in Bodoni, and words at the right ("Locked", "Your answer", "Correct") with an optional figure under them ("18% chose this"). States: idle, locked (no colour until the server replies), dim, correct (the one purple fill, reaching a little past the text column), and a wrong pick that stays bright |
| **Timer line** (`TimerLine`, step 4) | A 3 px line that empties and the seconds in Bodoni, gold in the last 5 seconds; never more seconds than the limit. The line carries `role="timer"`. With `split`, from 1024 px the parent grid puts the seconds (`count`) above the question and the line (`line`) along the foot |
| **Play bar and layout** (`PlayBar`, `play.module.css`, step 4) | *Leave* · "Question {n}" · the score. From 1024 px the question screen is two columns, the jewels take the place of "Question {n}" in the top line, and the reveal puts its words left and the answers and gold button right. The plaque image for one engraved line is in `plaque-image.tsx`, apart from Home's `plaque.tsx`, so Home loads no image code |

**Icons:** generic UI icons come from **Lucide** (ISC licence, free, the shadcn/ui default). The brand mark, answer shapes and the category icons stay custom SVG (today the app uses Lucide icons for every category; ADR-0017's are BookOpen, Scale and Cpu).

**Copy keys** introduced here: `lobby.code.label` "Room code" · `lobby.copy` "Copy" · `lobby.share` "Share invite" · `lobby.waiting` "Waiting for players…" · `lobby.ready` "Ready" · `lobby.reconnecting` "Reconnecting…" · `lobby.needPlayers` "Need {n} players" · `join.code.notFound` "No room with that code. Check it with your host." · `join.nickname.label` "Your name" · `join.nickname.hint` "This is what everyone sees. No real names needed." · `join.nickname.rejected` "Let's pick a different name." · `setup.familyFriendly.on` "Questions suitable for all ages" · `setup.familyFriendly.off` "Off: questions may suit adults only" · `host.remove.title` "Remove {name}?" · `host.remove.body` "They'll leave the room and can't rejoin this game." · `host.remove.cancel` "Keep" · `host.remove.confirm` "Remove" · `toast.reconnecting` "Reconnecting…" / "Hang tight. Your score is safe." · `toast.copied` "Code copied"

## 13. Screen specs

Every Phase 1 screen, in the same shape as section 10. Mockups are linked per group. The Question screen (7–9) is specified in section 10.

### Flow

```
Home ─┬─ Create ─► Player setup (host) ─► Host setup ─► Lobby (host) ──┐
      └─ Join ───► Join code ──────────► Player setup ─► Lobby (player) ┤
                         (game running? ─► Late join) ──────────────────┤
                                                                        ▼
  ┌──► Round intro ─► Question ─► Locked in / Time's up ─► Reveal ─► Leaderboard ──┐
  └───────────────────────────────── next question ◄───────────────────────────────┘
                                         after the last question
                                                    ▼
                     Podium ─► Awards ─► Final results ─► Rematch (back to Round intro)
                     (a crown match: the crown moment first, then the podium)
```

**Pacing** (display time per beat, set by the server, so every phone moves together): round intro ≈ 3 s · question = the time limit · reveal ≈ 5 s · leaderboard ≈ 5 s · podium ≈ 6 s · awards ≈ 1.5 s each. A 10-question, 20 s game runs ≈ 6 minutes. The exact values belong in the ruleset and are settled in the technical plan.

**Wake Lock:** from the lobby to the final results, the screen stays awake where the browser supports it.

### 1. Home
Reference: the crown room's `home-first-visit`, `home-crown-holder` and `home-desktop` (ADR-0043, step 3). The neon mockup [`flow-entry.html`](mockups/flow-entry.html) is retired.

- **Purpose:** today's Daily in one tap, and every other way in one tap below it.
- **Layout (phone):** the words *Quiz Crown* and one quiet link at the top → the scene (`scene-phone.webp`) with the plaque → headline → one gold button → one caption → the link grid (*Host a game*, *Join with a code*, *Your crews*, *Play solo*) → How to play · Privacy · Terms · Get news. One screen at 390 × 844; at 375 × 667 the gold button stays in view (the scene narrows on short screens).
- **Layout (from 1024 px):** `scene-desk.webp` fills the width; the words stand on its left, the link grid becomes one row, *How to play* moves to the top. The phone and desk pictures are art-directed, so a phone never downloads both.
- **Before today's Daily:** *Seven questions. One crown.* → **Play today's Daily** → *About 2 minutes. New at midnight.*; the top link is *Your progress*.
- **After it (on this phone, until its midnight):** *Six of seven, Maya.* (the name this phone last played as; without one, *Six of seven.*) → **Challenge a friend** (opens the result, where the challenge is shared) → *8,866 points. Next set at midnight.*; the top link becomes the streak, *4 day streak*. The Daily screen stores the result on the phone (`qc.daily.done`), so Home stays static and asks the server nothing.
- **The plaque:** for a crew member, the most urgent crew's holder, *Up for grabs* once the defense deadline has passed, or the blank line before the first crown; a phone in no crew never asks. Tapping opens that crew, or *Start a crew* with none. Nicknames reach only that crew's members (`/c/banner` answers per session). With crews off, the plaque is a blank line and not a link.
- **Your crews** opens `/c`, which goes to the most urgent crew or to *Start a crew*.
- **Daily off:** the headline is the tagline and the gold button is *Host a game*.
- **Behaviour:** an invite link or QR (`/join/K7RX4M`) skips Home and opens Join with the code filled in. A returning device still in a live room sees "Back to your game" as a hairline row above the headline.
- **Copy:** server-only in `pages.ts` (`home.headline`, `home.note`, `home.lead`, `home.played.*`, `home.streak`, `home.links.*`, `home.number.*`), passed to Home's two small browser parts as props, so Home's JavaScript carries none of it. Kept from before: `home.daily.play`, `home.howTo`, `home.privacy`, `home.terms`, `home.news`, `home.resume`, `account.open`.

### 1b. How to play
No mockup: built from the step-card and button components (approved with the copy on 2026-12-18).

- **Purpose:** the whole game in under a minute, before or between games.
- **Layout,** in the crown room (ADR-0043): header with back to Home → six steps as hairline rows in an ordered list, each with its number in gold Bodoni, a title in Bodoni and one or two sentences → the late-join note → *Create game* (gold) and *Join game* (a text button).
- **Rules:** the scoring text matches the ruleset (ADR-0005): 1,000 points for a right answer, up to 500 for speed, a streak bonus up to +500, nothing lost for a wrong or missed answer. Change the copy whenever a new ruleset changes these.
- **Copy:** `howto.title` "How to play" · `howto.{gather,pick,answer,score,board,win}.title` "Gather your people", "Pick a name and an avatar", "Answer fast", "Score big", "Climb the board", "Win the crown" · the same keys with `.body` · `howto.late` "Joining late? You'll jump in at the next question. Missed questions just score 0."

### 1c. Privacy
No mockup: plain sections divided by hairlines, headings in Bodoni (ADR-0043); Terms uses the same.

- **Purpose:** what we keep, who sees it and when it's deleted, in plain words, before anyone outside the family plays (ADR-0009).
- **Layout:** header with back to Home → one intro line → nine short sections (*News by email* links to Get news; *Questions or deleting sooner* names Havilah Technologies LLC and links to info@havilahtec.com), each a card with a title and one or two sentences → the date it was last updated.
- **Rules:** every sentence must stay true of the running app. Change the copy in the same PR as any change to what we keep or for how long. A legal review comes before any commercial launch (ADR-0009).
- **Copy:** `privacy.title` "Privacy" · `privacy.intro` · `privacy.{keep,feedback,room,delete,phone,news,services,kids,ask}.title` "What we keep", "Your feedback", "Who sees what", "How long we keep it", "On your phone", "News by email", "Who runs it", "Kids", "Questions or deleting sooner" · the same keys with `.body` · `privacy.news.link` "Get news" · `privacy.ask.link` "info@havilahtec.com" (a mailto link; the contact for questions and deletions, ADR-0019) · `privacy.updated`

### 1d. Get news
No mockup: built from the form components (ADR-0019, approved with the copy on 2026-12-21).

- **Purpose:** adults join the mailing list, apart from play. Nothing in a game asks for it.
- **Reached from:** the home fine print (`/news?from=home`), the *News by email* card on Privacy (`?from=privacy`) and a quiet text link on Final results (`?from=results`). The source is stored with the sign-up.
- **Layout:** header with back to Home → one lead line → *Email* → *Country (optional)*, every country by name → two tick rows, divided by hairlines with no box, *I'm 18 or over* and the consent → the under-18 line → *Sign me up* (gold, enabled once both are ticked and an email is typed) → the privacy line.
- **Done:** a mail-and-tick icon, *You're on the list* and one line, then *Back to Quiz Crown*. The same whether the address was new or already there, so nobody learns who signed up.
- **Rules:** adults only; no name; the consent wording is versioned (`v1`), and changing it means a new version. A hidden field catches bots. Each tick row is the label, at least 44 px high.
- **Errors:** `news.emailInvalid` "Check your email address." under the field · `join.error.rateLimited` · `state.error.title`
- **Copy:** `news.title` "Get news" · `news.lead` "Be the first to hear about new features, the Daily and events. For adults only." · `news.email` "Email" · `news.country` "Country (optional)" · `news.countryNone` "Choose a country" · `news.adult` "I'm 18 or over" · `news.consent` "Send me news about Quiz Crown: new features, the Daily and events. I can unsubscribe at any time." · `news.minors` "Under 18? Ask a parent to sign up for the family." · `news.submit` "Sign me up" · `news.private` "Kept apart from your games. Never shared." · `news.done.title` "You're on the list" · `news.done.body` "We'll email you when there's news. Every email has a link to leave." · `news.done.home` "Back to Quiz Crown" · `news.trap` (the hidden field's label)

### Screen tops (every screen with a back step)
The crown room (ADR-0043, step 6): a quiet word at the left, *Back* (or *Leave* in the lobby, read out as "Leave room"), anything else at the right (the sound toggle), then the title in Bodoni, 32–44 px. No boxed icon buttons. Built once in `ScreenHeader`, so every screen that has one shares it.

### 2. Join
Reference: the crown room (ADR-0043, step 6, approved 2026-12-24). The neon mockup `flow-entry.html` is retired for Join, Player setup, Host setup and the Lobby.

- **Purpose:** get from a code to a room.
- **Layout:** *Back* → the title "Enter the room code" → one lead line → six cells drawn as underlines, the characters in Bodoni, the active one underlined in gold → QR hint → *Join* (pinned above the keyboard).
- **States:** typing · checking (button spinner) · error · rate-limited.
- **Behaviour:** the field auto-focuses, upper-cases and drops spaces and look-alike characters. The code alphabet leaves out **0/O/Q and 1/I/L** (to confirm in the technical plan). It submits on the 6th character. A game already running is **not** an error: the player goes on to Player setup, then Late join.
- **Errors:** `join.error.notFound` "No room with that code. Check it with your host." · `join.error.full` "This room is full ({n} of 12). Ask the host to start a new one." · `join.error.ended` "That game has finished. Ask your host for a new code." · `join.error.rateLimited` "Too many tries. Wait a minute and try again."
- **Copy:** `join.title` "Join a game" · `join.heading` "Enter the room code" · `join.lead` "It's the 6 characters on your host's screen." · `join.qrHint` "Or point your camera at the host's QR code." · `join.submit` "Join"

### 3. Player setup
Mockup: [`flow-entry.html`](mockups/flow-entry.html)

- **Purpose:** choose how you appear: a name and an avatar. Nothing else is collected (ADR-0009). ADR-0043 keeps the picker, the 36 avatars and taken avatars locking; the chosen avatar gets a gold ring and tick, never a glow.
- **Layout:** back + room code → name field with counter → "Pick your avatar" with the chosen name → 6 × 4 picker → *Join the room* → privacy line.
- **Behaviour:** a random free avatar is pre-selected. Taken avatars are greyed with a lock and announced as "taken". The name is checked on the server when submitted; the filter message never repeats the word. The device remembers the last name and avatar. Hosts see this screen first, titled "You're hosting".
- **Copy:** `setup.player.title` "Room {code}" · `setup.player.hostTitle` "You're hosting" · `setup.player.pick` "Pick your avatar" · `setup.player.taken` "{name}, taken" · `setup.player.nameTaken` "Someone here already has that name." · `setup.player.submit` "Join the room" · `setup.player.hostSubmit` "Next" · `setup.player.privacy` "Only your name and avatar are shared with the room."

### 4. Host setup
Mockup: [`flow-host.html`](mockups/flow-host.html)

- **Purpose:** pick the game in seconds, or accept the defaults and go.
- **Layout (scrolls, button pinned):** categories (11 hairline rows in 2 columns, each with a small icon and a tick box that fills when chosen, so it never relies on colour; "Select all" as an underlined word; Tech, Civics and Faith from ADR-0017) → difficulty → questions → time per question → family-friendly → time estimate → *Open the room*.
- **Defaults:** General Knowledge (broad, and quick to change) · Mixed · 10 questions · 20 s · family-friendly on. A host can tap *Open the room* without touching anything.
- **Behaviour:** at least one category stays selected; tapping the last one shows "Pick at least one category". The time estimate updates live. Settings stay editable from the lobby until the game starts.
- **Copy:** `setup.host.title` "Set up your game" · `setup.host.categories` "Categories" · `setup.host.selectAll` "Select all" · `setup.host.minOne` "Pick at least one category" · `setup.host.difficulty` "Difficulty" (`easy` / `mixed` / `hard`) · `setup.host.questions` "Questions" · `setup.host.time` "Time per question" · `setup.host.estimate` "About {min} minutes · {n} questions" · `setup.host.submit` "Open the room"

### 5. Lobby
Mockup: [`flow-host.html`](mockups/flow-host.html)

- **Purpose:** get everyone in, then start.
- **Host view:** "You're hosting, {name}" → the room code, the hero of the screen: "Room code" (gold overline), the code large in Bodoni, *Copy* and *Share invite* as underlined words, the QR code under them with "Tap to make it bigger" → *Show on a big screen* (TV mode) → the settings in one line of words, each kept whole ("General Knowledge · Mixed · 10 questions · 20 s · Family-friendly"), with *Edit* → sound style → "Players n / 30" → *Start game*, the one gold button, pinned.
- **Player view:** "You're in, {name}." → a small avatar beside "Waiting for {host} to start" and "Room {code}" → the settings line (read-only) → sound style → the players. *Leave* sits top-left, behind a confirm.
- **Players:** hairline rows, no cards: a 36 px avatar (ADR-0043 keeps a small one in the lobby so friends know each other), the name in Bodoni, then the tag in words (*You · Host*, *Host*, *You* in gold; *Ready*; *Reconnecting…* dimmed) and, for the host, an × to remove. One "Waiting for players…" row below while there's room.
- **Sound:** a speaker button sits top-right for everyone (`sound.label` "Sound", pressed = on). Below the settings, a *Sound style* choice (Classic, Arcade, Soft) is open to everyone, for their own phone only. The question's top bar carries a small one too, so a player can mute mid-game.
- **Realtime:** Presence drives the grid and the Reconnecting tags. Joins and leaves show toasts. Snapshot on load and on reconnect (ADR-0004).
- **Rules:** Start needs ≥ 2 connected players ("Need 2 players" otherwise). Offline players at start are skipped, and can join late. The host can remove anyone except themselves, through a confirm dialog.
- **Copy:** `lobby.*` keys (section 12) plus `lobby.title.player` "You're in, {name}." · `lobby.waitingFor` "Waiting for {host} to start" · `lobby.players` "Players {n} / {max}" · `lobby.start` "Start game" · `lobby.edit` "Edit" · `lobby.edit.label` "Edit the game settings" · `lobby.qr.tap` "Tap to make it bigger" · `lobby.summary.questions` "{n} questions" · `lobby.summary.family` "Family-friendly" · `lobby.leave.title` "Leave this room?" · `toast.joined` "{name} joined" · `toast.left` "{name} left"

### 6. Round intro
Reference: the crown room (ADR-0043, step 5). The neon mockup `flow-round.html` is retired for this screen.

- **Purpose:** a beat of anticipation, and a fair start: everyone's question opens at the same server time.
- **Layout:** this phone's jewels → "Question" (gold overline) → the number, large in Bodoni → "of 10" → "Get ready… 3". Nothing else.
- **Behaviour:** about 3 s, then the question. `revealed_at` is set after the intro, so it never uses answer time. The last round reads "Final question" with a gold number.
- **Copy:** `intro.kicker` "Question" · `intro.final` "Final question" · `intro.of` "of {total}" · `intro.ready` "Get ready… {n}"

### 7–9. A room's question and reveal (the crown room)
Reference: `question.png`, `question-desktop.png`, `answer-right.png`, `answer-wrong.png` (ADR-0043, step 5). They follow the Daily's (§16, D2 and D3), with the room's differences:

- **Question:** the play bar is "Question 3", the score and the sound switch (solo adds *Leave*, which asks first); the category is the gold overline. Under the answers: "2 of 3 answered", then "Locked in at 2.1 s · Waiting for 1 more player…" once locked. With a big screen on *Buttons only*, the question reads "Look at the screen" over four lettered rows.
- **Time's up:** the rows dim and "Time's up." shows (plus "Checking answers…" after 600 ms).
- **Reveal:** "That's right." with "1,454 points in 2.1 seconds" (the time this phone locked; "1,454 points" after a reload), the breakdown line, the explanation, then "2 of 3 got it right." Each row says how many chose it ("2 chose this"); solo shows the world's share instead, with the world's headline. A missed answer is titled "Time's up.", a wrong one "Not this time." with "It was {answer}".
- **Moving on:** the room moves by the clock: "Standings in 3 s", or "The podium in 3 s" after the last question. The host's *Next* is the gold button; solo's is *Next question*, with "Question 4 in 6 s".
- **Jewels:** this phone notes each round's jewel as its result arrives (right, right and fast by the Daily's 5-second rule, or crossed out), kept for the tab in `qc.jewels`, since the room's snapshot holds only the latest round. A round it never saw closed stays empty rather than guess.

### 10. Leaderboard
Reference: the crown room (ADR-0043, step 5): hairline rows, names left, scores right.

- **Purpose:** the social payoff of each round: who's up, who's down.
- **Layout:** "After question 2 of 5" (gold overline) → "Standings" → one *moment* line in gold → hairline rows (rank, movement as an arrow and a number, the name with "You" and its streak, the score); the leader gets a small jewel, not a crown, labelled "In the lead"; names only, no avatars → the host's gold *Next question* → "Question 3 in 5 s". From 1024 px, the words on the left and the rows on the right.
- **Never after the last question:** the podium follows the last reveal, so no standings spoil it (ADR-0034).
- **Behaviour:** rows slide to their new order over 700 ms (instant under reduced motion). With more than 8 players: top 5, a gap marker, then your row with one neighbour above and below. The engine picks one moment per round, in priority: everyone correct → biggest climb (≥ 2 places) → longest active streak (≥ 3) → none.
- **Copy:** `board.title` "Standings", and in `copy/room.ts`: `board.afterOf`, `board.leader`, `board.youMark`, `count.*`, `moment.climbs` "{name} climbs {n} places.", `moment.onStreak` "{name} is on a streak of {n}.", `moment.everyone` "Everyone got it right."

### 11. Podium
Mockup: [`flow-finale.html`](mockups/flow-finale.html)

- **Purpose:** name the winner in front of everyone.
- **Layout, in the crown room (ADR-0043):** "Crown winner" in gold capitals / "{name} wins the game." in Bodoni → three plinths, 2nd · 1st · 3rd, drawn as hairline outlines with the place large in Bodoni and "1ST / 2ND / 3RD" under it; 1st's outline and number in gold → "Awards in {s}…". Above each plinth the name in Bodoni (1st in italic, with a small jewel) and the points. Names only, no avatars; a name wraps rather than being cut.
- **Behaviour:** 3rd, then 2nd, then a pause, then 1st, each rising 16 px as it fades in. Ties share a plinth. With 2 players, only 1st and 2nd. Reduced motion: all together, at once.
- **The moment:** as 1st rises the fanfare plays on every phone. On the winner's own phone, "You win." (or "You share the win." in a tie) shows over the podium in gold italic Bodoni for about 3 s, then fades so the podium shows again; their phone adds a sparkle sound. No confetti, sparks or crown icon: a quiet room, not a game show.
- **Copy:** `podium.kicker` "Crown winner" · `podium.wins` "{name} wins the game." · `podium.tie` "A tie at the top." · `podium.next` "Awards in {s}…" · `podium.champion` "You win." · `podium.shared` "You share the win."

### 12. Awards
Mockup: [`flow-finale.html`](mockups/flow-finale.html)

- **Layout, in the crown room (ADR-0043):** "Awards" in Bodoni / "The stories behind the scores" → one hairline row per award: its own line icon in gold, the award in Bodoni with the reason under it (a number in each), and the winner's name on the right in italic Bodoni, with "You" under it on their own phone. No cards, badges, colours or avatars; a name wraps rather than being cut. Each row rises in on its own beat (300 ms; reduced motion: at once).
- **Rules** (ADR-0005; final thresholds in section 14): Brainiac = highest score · Speed Demon = lowest average `t` on correct answers, needs ≥ 3 correct · Comeback King = biggest rank gain from halftime to the end, ≥ 2 places · Unlucky Genius = most correct answers outside the top 3, needs ≥ 4 players. An award whose rule isn't met is left out. One player can win several.
- **Copy:** `award.brainiac` "Brainiac" / "Highest score · {score}" · `award.speed` "Speed Demon" / "Fastest correct answers · avg {s} s" · `award.comeback` "Comeback" (renamed from Comeback King, §22) / "{from} at halftime → {to}" · `award.unlucky` "Unlucky Genius" / "{n} right, still {place}"

### 13. Final results and share card
Reference: the crown room (ADR-0043, step 6, approved 2026-12-24). The neon mockup `flow-finale.html` is retired for this screen and for the share card. The share card (1080 × 1350, drawn in the browser) is in the crown room too: "Quiz Crown" in Bodoni at the top, "Champion" in small gold capitals over the winner's name, their points in italic and one gold rule; then the top four (and the sharer, if lower) as hairline rows, place and name left, score right, the sharer's row marked "You" in words; what was played and the tagline at the foot. Names only: no avatars, crown picture, glows or boxes.

- **Look:** no cards and no avatars (names only, ADR-0043). "Final results" (gold overline) → the place in Bodoni, the place itself in gold ("**2nd** of 8") → a one-line reaction ("So close. 1,730 behind Zara." / "You win the game." / "Good game.") → points · correct · best streak, three numbers in Bodoni between hairlines.
- **One gold button:** the rematch. Everything after it is quiet: *Change settings* as an underlined word, the crew's part as a section between hairlines with an outlined button, then rows of a word and an arrow (*Host your own game*, *Play today's Daily*, *Share*, *Leave*), then the news link.
- **Order (Phase A B6, ADR-0028):** your card, then the rematch vote, then *Host your own game* (guests only), then Share / Leave, then a quiet *Get Quiz Crown news by email* link for everyone (ADR-0019), then the standings, then the rating. On a 390 × 700 phone *Rematch* and *Host your own game* are on screen without scrolling.
- **Host your own game (ADR-0028, every room recruits):** for guests, never the host. A row with an arrow, to `/host?via=room`: the remembered name and avatar are filled in, so it's two taps to their own room. No leave dialog; they stay a member of this room, so the rematch still works if they come back. The room it opens is recorded with referral `room` (ADR-0025). *Play today's Daily* is the row under it (Phase B, §16).
- **Standings:** top 4, plus "See all {n}", as the live standings' hairline rows (§10): rank, name, score; the leader with a small jewel, "You" in gold.
- **Rematch vote:** players tap *I want a rematch* and the meter shows who's in. The meter is one line of words. The host's gold button reads *Start rematch ({n} ready)*, with *Change settings* under it. A rematch keeps the room, players and settings, with questions nobody in the room has seen. This makes the Phase 1 success metric visible: we log each vote.
- **Feedback (Playtest 1):** under the standings, for everyone who played, a quiet section under a hairline: *How fun was that?* (1–5, "Meh" to "Loved it") and *Would you play again with this group?* (Yes / No). The two taps send it. *Add a comment* opens an optional *What was the best or worst moment?* (280 characters, with a hint to leave out real names); once it's open, *Send* waits for the first two answers. The card then becomes a one-line thank-you.
- **Was any question wrong or unclear? ([ADR-0030](../adr/0030-reports-after-the-game.md)):** a quiet underlined line at the end of the rating card, there before and after the rating is sent. It opens *Tell us about a question*: the game's questions the player saw ("Question {n}" and the text, two lines at most), then *What's wrong with it? This is anonymous.* with four reasons (The answer is wrong · It's unclear · It's out of date · It's offensive). One tap sends it; "Thanks. We'll take a look." shows in the same dialog, with *Done* and *Tell us about another*. A question already sent reads "Sent". No flag icon and no red: it asks, it doesn't apologise.
- **Share:** a 1080 × 1350 PNG drawn in the browser from the same tokens: the champion, the top 4 with avatars and scores, the sharer's row ringed, and the game's length and categories. Nicknames, avatars and scores only (ADR-0009). Shared through the Web Share API, with download as the fallback.
- **Copy:** `final.place` "{place} of {n}" · `final.react.win` "You win the game." · `final.react.close` "So close. {gap} behind {name}." · `final.react.other` "Good game." · `final.rematch.vote` "I want a rematch" · `final.rematch.voted` "You're in for a rematch" · `final.rematch.meter` "{n} players want a rematch" · `final.rematch.start` "Start rematch ({n} ready)" · `final.hostOwn` "Host your own game" · `final.share` "Share" · `final.leave` "Leave" · `final.news` "Get Quiz Crown news by email" · `feedback.title` "Quick question" · `feedback.fun` "How fun was that?" · `feedback.funLow` "Meh" · `feedback.funHigh` "Loved it" · `feedback.again` "Would you play again with this group?" · `feedback.yes` / `feedback.no` · `feedback.moment` "What was the best or worst moment?" · `feedback.momentHint` · `feedback.send` "Send" · `feedback.thanks` "Thanks. That helps us make Quiz Crown better." · `feedback.private` "Only the Quiz Crown team reads this."

### 14. System states
Mockup: [`states.html`](mockups/states.html)

In the crown room (ADR-0043): a small gold line icon over a hairline, the title in Bodoni, the body in Inter, then the way out (one gold button at most). No circle, glow or colour for the kind of state; the icon's shape and the words tell them apart. The reconnecting banner is a bar with a hairline under it. A missing page (404) uses the same layout: "This page isn't here", "The link may be old or mistyped. Every game starts from the home page.", Home (gold) and Join game.

| State | Trigger | What the player sees | Next step |
|---|---|---|---|
| Reconnecting | Realtime channel drops | Current screen dimmed and frozen, toast "Reconnecting… Hang tight. Your score is safe." | Auto-resync from the snapshot; "Reload" after 20 s |
| Late join | Joining a running game | Your avatar, "The game's already on.", "You'll jump in at question {n} of {total}", how missed questions score | Waits for the next round intro |
| Removed | Host removes you | "You've been removed from this room", neutral, no reason | Create a game · Home |
| Room closed | Room expired or long finished | "This room has closed" | Create a game · Home |
| Offline | No network | "You're offline" | Try again (also retries automatically) |
| Error | Unexpected failure | "Something went wrong" + short reference id (matches Sentry, ADR-0013) | Try again · Home |
| Host left | Host disconnects for good | Toast "{old} left. {new} is the host now." | Game continues |

**Copy:** `state.reconnecting.*` · `state.late.title` "The game's already on." · `state.late.at` "You'll jump in at question {n} of {total}." · `state.late.missed` "Questions you missed give 0 points. You don't lose anything, so you can still climb." · `state.late.nextGame` "This game's nearly over. You'll play in the next one." · `state.removed.title` "You've been removed from this room" · `state.removed.body` "The host removed you from this game. You can start your own game or join another one." · `state.closed.title` "This room has closed" · `state.offline.title` "You're offline" · `state.error.title` "Something went wrong" · `state.error.body` "We couldn't load the game. Check your connection and try again." · `state.error.ref` "Ref: {id}" · `toast.newHost` "{old} left. {new} is the host now."

### Larger screens
Phase 1 is designed for phones. On tablets and laptops the same layouts sit in a centred column (max 480 px) on the full-width arena backdrop. TV mode and the two-column layout for wide screens are in §21 (ADR-0035).

## 14. Open decisions

Approved with this guide on 2026-12-17. Award rules and pacing get stored in the ruleset (ADR-0005); the rest feeds the technical plan.

| Decision | Proposed default |
|---|---|
| Unlucky Genius rule | Most correct answers among players who finished outside the top 3. Only awarded in games with at least 4 players. Tie-break: lower total `t` on correct answers |
| Comeback King threshold | Biggest rank gain from the midpoint to the end, only awarded for a gain of at least 2 places |
| Host leaves mid-game | The game keeps going; the next player in join order becomes host (to be confirmed in the technical plan) |
| Removed players | Can't rejoin the same game (shown in the remove dialog). They can join the next game or a rematch. To confirm in the technical plan |
| Room code alphabet | 6 characters without look-alikes (no 0/O/Q, 1/I/L): about 30<sup>6</sup> ≈ 730 million codes |
| Default categories | General Knowledge only pre-selected; Select all is one tap |
| Late join | Allowed until the last question opens. Missed questions score 0 and break streaks, with no penalty |
| Rematch | A player vote with a host start; same room, players and settings, fresh questions. Votes are logged as the rematch metric |
| Leaderboard moments | One per round, picked by the engine: everyone correct → biggest climb (≥ 2) → longest streak (≥ 3) |
| Share card | Drawn in the browser (no server image service). Domain line added once a domain exists |
| Sound | Built after Playtest 1 asked for it (2026-12-19): synthesised in the browser with the Web Audio API, so it is original and costs no download (ADR-0010). Round intro (a rising whoosh), a tick each second of the last 5 (sharper in the last 3), lock (two quick notes, plus a short vibration on Android), correct (a rising chime), wrong or missed (two soft falling notes), podium fanfare, and sparkles on the champion's phone. On by default, but silent until the first tap, as browsers require; one toggle per device, remembered. On iPhone it follows the silent switch. Three styles, chosen per device in the lobby (`sound.style`) and remembered: Classic (the set above), Arcade (filtered square-wave bleeps) and Soft (quiet mallet tones); choosing one plays a sample. Never the only signal |

## 15. Working with the tokens

```sh
node docs/design/scripts/build-css.mjs       # tokens.json → mockups/tokens.css
node docs/design/scripts/check-contrast.mjs  # WCAG check; exits 1 on any failure
node docs/design/scripts/build-avatars.mjs   # regenerates assets/avatars/*.svg + manifest.json
```

- Edit `tokens.json` only. `mockups/tokens.css` is generated.
- In Phase 0, the same tokens map into the Tailwind theme (`apps/web`), and the contrast script joins CI.
- Mockups are reference HTML, not production code. They use only tokens, so what's approved here is what gets built.

## 16. The Daily (Phase B)

Mockup: [`mockups/daily.html`](mockups/daily.html): Home with today's Daily, Question, Reveal and Go deeper, Result, and a friend's challenge link. These are the four approved Daily screens (Home, Question, Reveal, Result) redrawn in our tokens, plus the challenge view. The rules are binding in [ADR-0024](../adr/0024-daily-challenge.md); world stats come from [ADR-0025](../adr/0025-answer-stats-and-analytics.md). Every player count, percentage and rank in the mockups is a sample.

**Benchmark:** Wordle gives one shared puzzle and a spoiler-free grid; Duolingo makes the streak the spine. The Daily keeps both and adds what neither has: the world's answer split at the moment of each reveal, a fact worth retelling that waits until you've read it, a challenge your friend can actually play, and tomorrow's theme as the hook.

### Flow

```
Home (D1) ─► Question 1 (D2) ─► Reveal (D3) ─► Next ─► … ─► Question 7, the world stumper ─► Reveal ─► Result (D4)
   ▲                                                                                                   │
   └──────────────────────── Home shows your grid and "Next Daily in …" ◄─────────────────────────────┘
Challenge link (D5) ─► the same flow ─► Result with both scores side by side
```

- **Pacing is the player's:** each question has 20 seconds on the server's clock; the reveal waits for *Next*. A Daily takes about two minutes.
- **No round intro:** the question opens the moment *Play* or *Next* is tapped. Its clock starts on the server then, so loading time never eats answer time.
- **Leaving is safe:** the attempt stays open for the rest of the day. A question left on screen runs out and counts as missed; coming back opens the next one.

### Shared pieces

In the crown room ([ADR-0043](../adr/0043-the-crown-room.md)) the Daily's screens are drawn from §12's crown room parts: the jewels, the answer rows, the timer line, the plaque and hairlines. No cards, no answer colours or shapes.

**Jewels.** One jewel per question, the same on the question, the reveal, the result and the Daily's landing. Each state has its own shape or mark as well as its colour, so colour is never alone.

| Square (engine) | Jewel | Shared text | Read as part of |
|---|---|---|---|
| Right | purple jewel | 🟣 | "{n} right" |
| Right and fast | blue jewel | 🔵 | "{n} right" |
| Not this time | crossed-out setting | ⚪ | "{n} missed" |
| Missed | crossed-out setting | ⚪ | "{n} missed" |
| Now (question only) | gold ring | — | "Question {n} of 7" |
| To come | dim ring | — | — |

- **Fast** means a right answer locked within 5 seconds, a quarter of the 20-second timer. The rule lives in the engine (`daily@v1`), not the screen.
- The row is one image to a screen reader, labelled once: "Question 6 of 7. 4 right, 1 missed so far." On the result: "6 of 7 right." The result adds the small key under the jewels: Right, Right and fast, Missed.

**The world's answers.** On a reveal, each answer row says what share of the world chose it ("18% chose this"), and one line under the explanation gives the headline, in order:
1. under 50 answers: "You're one of the first to answer this today.";
2. 35% or fewer got it: "Only {pct}% got this." plus "Most guessed {option}." when a wrong option led;
3. otherwise: "{pct}% got this."

The stumper on the landing shows the same as a list: the italic letter, the answer, its share and a thin line, the right answer's line in purple and marked "Correct answer".

### D1 · Home with today's Daily

- **Purpose:** one tap into today's Daily, and a reason to come back tomorrow.
- **Layout:** the top line (the words "Quiz Crown", and "{n} day streak" or "Home" at the right, both opening Your progress) → "Today's theme · #{n}" → the theme as the `<h1>` → "7 questions · about 2 minutes · the same set for everyone on Earth today" → the seven jewels → *Play today's Daily* in gold, with "Resets in {time} · {count} players have played today" under it → the catch-up link → *Yesterday's stumper* → *Play solo* (§17, S1) under a hairline → *Host a game* and *Join with a code* as a link grid (§12). The main Home (§13.1) leads to this screen.
- **Rules:**
  - *Play* is the one gold action on Home. Create and Join step down.
  - "Resets in" counts down to the player's own midnight (ADR-0024). Under an hour it shows minutes only.
  - The player count shows from **500 players that day**, rounded down to a hundred above 10,000 ("12,400 players have played today"). Below 500 it's left out, not faked.
  - *Yesterday's stumper* shows once yesterday's question 7 has 50 answers, and only once yesterday has ended everywhere (even at UTC−12), so its answer spoils nobody's Daily. Until then it shows the day before's, as *A recent stumper*. Under a hairline: the overline, the question, "Only {pct}% got this." and *See why*, a disclosure (`aria-expanded`) that opens, read-only, *How the world answered*, the explanation and the longer fact.
  - The world rank, best topic and facts tiles in the approved mockup wait for the knowledge profile (Phase C).
- **States of the Daily card:**

| State | Card shows | Main action |
|---|---|---|
| Not played | Seven empty squares, "Resets in" | *Play today's Daily* |
| Part played | The squares so far, "Question {n} of 7 next" | *Carry on* |
| Played | Your grid, "{score}/7 · {points} points", "Next Daily in {time}" | *See your result* (gold); Share sits on the result |
| Streak at risk (played yesterday, not today, after 18:00 local) | "Play today to keep your {n}-day streak" above the button | *Play today's Daily* |
| Freeze used | "We used a streak freeze for yesterday. Your {n}-day streak is safe." under the chip, once | as above |
| Catch-up available (yesterday missed, today played) | A quiet link: "Missed yesterday? Play Daily #{n−1}. It won't extend your streak." | link |
| From a challenge link | The challenge card (D5) above the Daily card | *Play the Daily* |

### D2 · Daily question

- **Reference:** `question.png`, `question-desktop.png` (ADR-0043).
- **Layout (phone):** *Leave* · "Question {n}" · your points → the seven jewels, the one on screen ringed in gold → the timer line and the seconds → the question in Bodoni → four answer rows at the foot, near the thumb → "Faster answers earn more."
- **Layout (from 1024 px):** *Leave*, the jewels and the points along the top; the seconds in gold and the question at the left; the answers at the right; the timer line along the foot.
- **Answers:** real buttons at least 64 px tall, lettered A–D in italic gold. A tap says "Locked" on that row and dims the others; nothing changes colour until the server replies. Keys 1–4 and A–D answer.
- **Question size** steps down with length (34, 28, 24 px on a phone) so all four answers stay in view at 375 × 667, the longest approved question (115 characters) included.
- **Timer:** drawn from the server's `ends_at`, never more than the limit, gold in the last 5 seconds, announced at 10 and 5 seconds.
- **Question 7** has "World stumper" above it in gold.
- **Leave:** a dialog, *Leave the Daily?* / "You can come back to it today. A question left on screen counts as missed." *Keep playing* comes first and has focus; *Leave* goes Home.

### D3 · Reveal and Go deeper

- **Reference:** `answer-right.png`, `answer-wrong.png` (ADR-0043).
- **Layout:** the same top line and jewels, this question's jewel now set → "That's right." with "{points} points in {s} seconds" in gold and the breakdown under it ("1,000 for the answer · 493 for speed · 200 for a streak of 3"); or "Not this time." / "Time's up." with "It was {answer}" → the explanation → the world's headline → *Go deeper* → the answer rows, the right one filled purple and labelled "Correct" (or "Your answer"), a wrong pick bright and labelled "Your answer", the others dim, each with its share of the world → the gold button → "The clock waits while you read." The gold button reads *Next question*, *Last question* after question 6, and *See my result* after question 7. From 1024 px the words stand at the left and the answers and button at the right.
- **Rules:**
  - The reveal waits. *Next* (or Enter or Space) opens the next question. On question 7 it reads *See my result*.
  - The answer key arrives only with this reveal, after the server has locked the answer (ADR-0004).
  - *Go deeper* is a disclosure button (`aria-expanded`), closed when the reveal opens; it shows the question's longer fact (2–4 sentences). Opening it fires `go_deeper_opened`. A question with no longer fact shows no button.
  - No report link on the reveal: reports come after the game, from the result (D4; [ADR-0030](../adr/0030-reports-after-the-game.md)).
  - Focus moves to the result card's title. The polite live region says "Correct, plus 1,528 points. 18% of the world got this." (or "…The world's split shows from 50 answers.").
  - A wrong or missed answer adds "Your streak of {n} right answers ended." when a streak of 2 or more ended.
  - *Leave* on a reveal goes back to the landing with nothing lost: the next question isn't open yet.

### D4 · Result, share and tomorrow

- **Reference:** `daily-result.png` (ADR-0043).
- **Layout:** "Quiz Crown" · *Home* → "Six of seven" engraved on the brass plaque (the `<h1>`, live text) → the seven jewels and their key → points and streak side by side ("8,866 points | 4 days streak") → the standing → "Keep your streak safe on a new phone" from 3 days → both scores, from a challenge → *The one you missed* (or *One you missed*): the question in full, "The answer: {answer}." and its fact, so it reads alone → *Challenge a friend* (gold) → *Share my jewels* (a text button) → "New questions at midnight." → *More from today*: the other facts → *Play solo*, *Host a game*, *Join with a code* → *Was any question wrong or unclear?*
- **A catch-up** has no challenge, so its gold button is *Keep playing solo*.
- **Standing:** from 50 players of that Daily, by points among first attempts:
  - in the top half: "Top {n}% worldwide today" (rounded up to a whole percent, at least 1%);
  - otherwise: "Better than {n}% of players today", or nothing when that would be 0%. Never "bottom".
  - Under 50 players: "You're one of the first 50 to play today".
- **The facts:** three, picked by the engine (`daily@v1`): your wrong and missed answers first, then the right answers with the lowest world rate, then the latest questions. The first missed one sits above the buttons, so *Challenge a friend* stays near the first screen; the rest follow them. Each has a *Save* toggle (`aria-pressed`, bookmark icon) that keeps the fact on this phone and fires `fact_saved`.
- **Remind me:** where web push is supported, it asks the browser for permission and fires `reminder_opted_in`; elsewhere it opens a short "Add Quiz Crown to your home screen" how-to. Built in the reminders PR; until then the card shows the theme only.
- **Was any question wrong or unclear?** a quiet line at the foot, as in §13 ([ADR-0030](../adr/0030-reports-after-the-game.md)), listing the day's seven questions.
- **Catch-up result:** the same screen with "Catch-up · Daily #{n}" in the overline, no streak change and no standing.
- **Already played:** opening today's Daily again shows this screen, never a second scored attempt.

### Sharing (D5)

- **Share my jewels** copies, or opens the share sheet with, this text. Emoji appear only here, never in the interface; they match the jewels (🟣 right, 🔵 right and fast, ⚪ not this time or missed):

  ```
  Quiz Crown Daily #142 · 6/7
  🔵🔵⚪🟣🔵🟣🟣
  🔥 13
  quizcrown.vercel.app/daily?c=…
  ```

  The streak line is left out under 2 days. It fires `daily_shared` with method `grid`.
- **Challenge a friend** shares the same link with "Can you beat 6/7?" as the text. It fires `daily_shared` with method `challenge`.
- **The link** carries the Daily's date and a server-signed score (`c`), never a name or an id. A tampered or expired signature drops the challenge quietly and opens the plain Daily.
- **The friend** sees the challenge card above the Daily: "A friend challenged you" · *Can you beat 6/7?* · the theme · *Play the Daily* · "No sign-up. The questions stay a surprise." The result adds both scores side by side: "You beat their score.", "It's a tie." or "They win this one. Tomorrow's yours." If they've already played today, the comparison shows at once.
- **Preview image:** "Today's Daily", the day's theme and "Can you beat 6/7?" on the arena, drawn on the server like the invite image (B1). Never a question. A classic mix has no theme, so its card shows the score alone.

### Accessibility and speed

- Everything in §9, plus: one `<h1>` per screen (the theme, the question, the reveal's title, the plaque); the jewels read as one sentence; Next is reachable with Enter and Space; Save and Go deeper state their state.
- The first question is on screen within 1 second of *Play* on a mid-range Android over slow 4G (ADR-0024). The Daily gets its own budget in `bundle-budget.json`, as light as the home page.

### Analytics (ADR-0025)

`daily_started` (first question opened) · `daily_finished` (result shown, with score and catch-up or not) · `daily_shared` (method `grid` or `challenge`) · `go_deeper_opened` · `fact_saved` · `reminder_opted_in` · a challenge link sets referral `challenge` on the friend's events.

### Copy keys

The Daily's own words are the `daily.*` keys in `apps/web/src/copy/en.ts`. The crown room words it shares with the room are in `apps/web/src/copy/room.ts` (`tr`), kept out of the dictionary every page loads: `play.leave` "Leave" · `play.question` "Question {n}" · `play.hint` "Faster answers earn more." · `play.stumper` "World stumper" · `row.locked` "Locked" · `row.yours` "Your answer" · `row.correct` "Correct" · `reveal.right` "That's right." · `reveal.notThisTime` "Not this time." · `reveal.timeUp` "Time's up." · `reveal.pointsIn` "{points} points in {seconds} seconds" · `reveal.itWas` "It was {answer}" · `reveal.split.answer` "{points} for the answer" · `reveal.split.speed` "{points} for speed" · `reveal.split.streak` "{points} for a streak of {n}" · `reveal.streakEnded` "Your streak of {n} right answers ended." · `reveal.share` "{pct}% chose this" · `reveal.nextQuestion` "Next question" · `reveal.last` "Last question" · `reveal.result` "See my result" · `reveal.waits` "The clock waits while you read." · `reveal.deeper` "Go deeper" · `score.zero` … `score.seven` "None of seven" … "Seven of seven" · `result.points` "points" · `result.streak` "streak" · `result.days` "{n} days" · `result.day` "1 day" · `result.missedOne` "The one you missed" · `result.missedMany` "One you missed" · `result.more` "More from today" · `result.fromToday` "From today" · `result.answer` "The answer: {answer}." · `result.shareJewels` "Share my jewels" · `result.midnight` "New questions at midnight." · `result.home` "Home" · `daily.streak` "{n} day streak" · `links.host` "Host a game" · `links.join` "Join with a code" · `links.solo` "Play solo"

## 17. Solo (Phase B)

Mockup: [`mockups/solo.html`](mockups/solo.html): Home with four ways in, choosing a solo game, the solo reveal and solo results. The rules are binding in [ADR-0031](../adr/0031-solo-play.md). Scores and percentages in the mockup are samples.

**Benchmark:** Trivia Crack and Kahoot's practice let you play alone, but you never learn how anyone else did, and an explanation is rare. Duolingo's practice is one tap, but behind an account. Solo is one tap with no sign-up, explains every answer, shows how the world answered each question, and leads back to the Daily and to friends.

### Flow

```
Home (S1) ─► Quick game ───────────────► Q1 ─► Reveal (S3) ─► … ─► Q10 ─► Results (S4) ─► Play again ─► Q1 …
          └► Choose (S2) ─► Start ─────┘                                              ├─► Play with friends ─► Host setup
                                                                                      └─► Play today's Daily
```

- **A room of one** (ADR-0031): the room's server loop, clock, question selection and `classic@v1` scoring. The rooms' round intro, question and reveal screens, with the solo changes below.
- **No code, no QR, no lobby, no name to type.** The name and avatar are the ones this phone remembers, or "You" and a free avatar. Nobody else sees them.
- **The same timeline as a room.** The server's times don't change. The reveal stays on screen through the leaderboard's slot too (10 s in all), and there is no leaderboard, podium or awards. Answering early closes the round early, as in rooms.

### S1 · Home, four ways in

- **Order:** the Daily card (gold *Play today's Daily*) → the solo card → *Yesterday's stumper* → "Playing with friends?" with *Create a room* and *Join a room* (outline). Daily off: *Create game* (gold) → *Join game* (purple) → the solo card.
- **The solo card:** overline "Just you", the title *Play solo*, "10 questions from every topic, any time.", plus "Your best: {points}" once there is one → *Quick game* (purple, bolt icon) → a quiet *Choose topics and length* link.
- **Quick game:** starts at once: 10 questions, Mixed, 20 s, family-friendly, every category but Faith (opt-in, as in the Daily). After a *Choose*, it uses those settings instead, and the line reads "Your usual: {n} questions · {topics}".
- **One tap to the first question:** *Quick game* creates the solo room and starts it in one call; the round intro shows while it loads.

### S2 · Choose

- The Host setup screen (§13, 4) titled *Your solo game*, with *Start* (the screen's one gold button) in place of *Open the room*. Same defaults as Quick game. The choice is kept on the phone (`qc.solo.settings`).

### S3 · Solo reveal

- **Top bar:** *Leave* icon button · "Solo · Q {n}/{total}" · your points.
- **Same as a room reveal (§13, 8–9):** the result, points breakdown, explanation and answer tiles, keys and announcements.
- **In place of the room's answer counts:** the world card from the Daily (§16), titled *How the world answered*. Under 50 answers: "You're one of the first to answer this." The world's figures come from all modes' first answers (ADR-0025, ADR-0031).
- **Under it:** a thin bar and "Question {n} in {s} s", counting down the server's time to the next question. *Leave* asks first: *Leave this game?* / "Your score so far won't count." *Keep playing* comes first and has focus.

### S4 · Solo results

- **Layout:** back to Home · "Solo · {n} questions" → the score in Bodoni (64 px) → "{right} of {n} right · best streak {s}" → the best line (words, no chip) → *Play again* (gold) → *Play with friends* (a text button) → *Today's Daily* when it's on (not yet played, once the phone knows; for now it shows whenever the Daily is on) → *Your answers* (hairline rows: each question with a check or cross, its number and text in Bodoni, the right answer and its explanation) → the rating card and the report line.
- **Best score:** kept on this phone per number of questions (`qc.solo.best`), never on the server. A new best: "New best. Was {points}" in `accent.highlight` with the trophy icon; otherwise "Your best: {points}"; the first game shows neither.
- **Play again:** a new game in the same room with the same settings and questions you haven't seen. **Play with friends:** Host setup (§13, 4) with these settings filled in.
- **Rating:** the *Quick question* card shows after the first solo game of the day only, asking "Would you play solo again?" in place of "with this group". The report line (ADR-0030) shows after every game.

### Accessibility and speed

- Everything in §9: keys 1–4, the timer announcements, one `<h1>` per screen (the question, the score), the countdown read politely once ("Next question in 10 seconds"), never every second.
- The first question is on screen within 1 second of *Quick game* on a mid-range Android over slow 4G. Solo reuses the room's screens, so it adds little to `/r/[code]`; the Home card stays inside `/` and `/daily`'s budgets.

### Analytics (ADR-0025, ADR-0031)

`solo_started` (the game starts, with its length, time, topics and difficulty) · `solo_finished` (the game ends, with score, right answers, best streak and length) · both with mode `solo`, in place of `room_created`, `game_started` and `game_finished`, so room metrics stay clean without filtering · first answers count in world stats under mode `solo`.

### Copy keys

`solo.card.kicker` "Just you" · `solo.card.title` "Play solo" · `solo.card.blurb` "10 questions from every topic, any time." · `solo.card.usual` "Your usual: {n} questions · {topics}" · `solo.card.best` "Your best: {points}" · `solo.quick` "Quick game" · `solo.choose` "Choose topics and length" · `solo.setup.title` "Your solo game" · `solo.setup.start` "Start" · `solo.top` "Solo · Q {n}/{total}" · `solo.world.title` "How the world answered" · `solo.world.first` "You're one of the first to answer this." · `solo.next` "Question {n} in {s} s" · `solo.leave` "Leave the game" · `solo.leave.title` "Leave this game?" · `solo.leave.body` "Your score so far won't count." · `solo.leave.stay` "Keep playing" · `solo.leave.go` "Leave" · `solo.result.title` "Solo · {n} questions" · `solo.result.sub` "{right} of {n} right · best streak {s}" · `solo.result.newBest` "New best. Was {points}" · `solo.result.best` "Your best: {points}" · `solo.again` "Play again" · `solo.friends` "Play with friends" · `solo.answers` "Your answers" · `solo.daily` "Play today's Daily" · `solo.keepPlaying` "Keep playing solo" · `feedback.againSolo` "Would you play solo again?" · added in the build: `solo.card.allTopics` "every topic" · `solo.card.topics` "{n} topics" · `solo.starting` "Getting your questions" · `solo.nextAnnounce` "Next question in {s} seconds" · `solo.last` "Your result in {s} s" (after the last question) · `solo.result.score` "Your score: {points}" · `solo.answer.right` "Right" · `solo.answer.notThisTime` "Not this time" · `solo.you` "You"

---

## 18. Pace, Next, the ending and the QR code (ADR-0034)

`classic@v2` keeps every point of `classic@v1` and changes the beats between questions.

### Pace (Host setup, §13, 4)

- A segmented control under *Time per question*: **Pace between questions**, *Quick* (default) or *Relaxed*.

  | Pace | Intro | Reveal | Standings | Fixed time a question |
  |---|---|---|---|---|
  | Quick | 1.5 s | 3.5 s | 2 s | 7 s |
  | Relaxed | 3 s | 5 s | 5 s | 13 s |

- The "About {min} minutes" estimate follows the pace.
- Solo's *Choose* (§17, S2) uses the same screen, so solo gets the same choice; *Quick game* plays at Quick.

### Next

- **Who:** the host, on the reveal and the standings, for every question but the last. In solo, the player, on the reveal.
- **Where:** in the footer, after the countdown text: a ghost button "Next" with an arrow (`game.next`). Its accessible name says what it does: "Next: move everyone on now" (`game.next.label`); in solo, "Next question now" (`game.next.solo`).
- **What it does:** from the reveal, the standings show now, for their full time; from the standings, the next intro starts now. In solo, the next intro starts now. Every phone moves at the same moment: the server moves the next round's times and the room follows.
- **When:** once the screen has shown for 1 second. An earlier tap does nothing, with no message. The button never shows to players who aren't the host.

### The ending

- The last question's reveal is followed straight by the podium: no standings, so nothing spoils the winner. Its footer reads "The podium in {seconds}…" (`reveal.finale`).
- The podium then reveals third, second and the crown, as in ADR-0028; the awards and the final results follow.

### The lobby QR code

- In the crown room (ADR-0043) the QR sits under the code, centred, at most 168 px and never wider than 60% of the screen, so it fits a 320 px phone. The QR keeps a white surround for every camera.
- **Tap the QR** to show it full screen: dark on white, as large as the screen allows, "Scan to join" above and the code below, *Close* under it. A tap anywhere or Escape closes it, and focus returns to the QR.
- Host setup's category chips wrap long names instead of widening the page on a 320 px screen.

### Copy keys

`lobby.qr.open` "Show the QR code full screen" · `lobby.qr.scan` "Scan to join" · `lobby.qr.close` "Close" · `setup.host.pace` "Pace between questions" · `setup.host.pace.quick` "Quick" · `setup.host.pace.relaxed` "Relaxed" · `game.next` "Next" · `game.next.label` "Next: move everyone on now" · `game.next.solo` "Next question now" · `reveal.finale` "The podium in {seconds}…". `board.last` stays for games already playing when this ships.

---

## 19. Your progress, moving phones and sign-in (ADR-0036)

Mockup: [`mockups/account.html`](mockups/account.html). The rules are binding in [ADR-0036](../adr/0036-host-sign-in-and-moving-phones.md) and [ADR-0015](../adr/0015-host-accounts.md) (age). Names, streaks and emails in the mockup are samples.

**Benchmark:** Wordle loses your streak with a new phone unless you make an account; Duolingo asks for an account before your second lesson. Quiz Crown never asks to play, moves a streak to a new phone with a 10-character code and no personal data, and asks for Google sign-in only at the moment a crew, a quiz or the pass needs an owner.

### Flow

```
Home (A1) ─► Your progress (A2) ─► Move to a new phone ─► confirm ─► Move code (A3) ─► (new phone uses it) ─► Done
                               ├─► I have a move code (A4) ─► Move here ─► Home
                               └─► Sign in with Google ─► Before you sign in (A5) ─► Google ─► Display name ─► Your progress (A6)
Create a crew · Make a quiz · Host pass ─► (no account) ─► A5 ─► Google ─► Display name ─► back to where they were
```

### A1 · The way in

- **Home:** an icon button, *Your progress* (person icon, ghost, 48 px), at the right of the top bar, beside the streak chip. Home never prompts anyone to sign in.
- **The Daily result:** from a 3-day streak, one quiet line, "Keep your streak safe on a new phone", links to A2.
- **Crews, the quiz maker and the pass** send people without an account to A5 at the moment they need one, then back.

### A2 · Your progress (a guest)

- **Route:** `/account`, rendered per request.
- **This phone,** in the crown room (ADR-0043): sections divided by hairlines, no cards or avatars. The nickname in Bodoni, "Playing as a guest on this phone", the facts as hairline rows (streak, Dailies played, best solo, crews), "Your progress lives on this phone. Getting a new one? Take it with you." → *Move to a new phone* (a text button, phone icon) → *I have a move code* (link).
- **Account section:** *Keep it with an account* in Bodoni, "Optional. Sign in to keep your progress safe on any phone, and to start a crew or make quizzes. Playing never needs it." → *Sign in with Google*.
- **Footnote:** "Guests' progress is deleted after 30 days without a game."
- **The Google button** follows Google's branding rules: white, Google's four-colour mark, "Sign in with Google". It's the one outside mark in the interface, as Google requires; everything else stays our own.

### A3 · Move to a new phone

- **Confirm first** (dialog): *Move to a new phone?* / "Your streak, history and crews go with you. This phone steps aside." → *Show my move code* (gold) · *Not now* (ghost, focus).
- **The code screen:**
  - the code large in Bodoni, sized to the screen so it stays on one line at 320 px, two groups of 5, read out one character at a time;
  - a QR code (up to 168 px, white surround, square corners) that opens `/move#CODE`, so the code stays in the page and never reaches a server log;
  - "Valid for {mm:ss}", counting down 15 minutes;
  - "On your new phone, open Quiz Crown, tap Your progress, then I have a move code. Or scan this."
- **The phone steps aside:** a notice with a gold rule on its left (no box), "This phone has stepped aside: it's no longer you until you take it back. Nothing is lost if the code runs out." → *Keep it on this phone* (ghost) takes it back at once.
- **Used:** "Done: you're now playing on your other phone." → *Start fresh here*.
- **Run out:** "This code has run out. Nothing was lost." → *Take it back* (gold) · *New code*.
- **Codes:** 10 characters from the room-code alphabet (no 0, O, 1 or I); at most 3 an hour per player.

### A4 · I have a move code

- **Route:** `/move`, also opened by the QR (`/move#CODE` fills the field).
- **A field** like the room code's: upper-cases, ignores spaces and dashes; "It's on your old phone, under Your progress." → *Move here* (gold).
- **When this phone has its own progress:** a notice before the button: "This phone has its own progress (a {n}-day streak). Moving here replaces it."
- **Done:** "Welcome back, {name}. Your {n}-day streak is here." then Home. **Wrong:** "That code didn't work. Check it, or make a new one on your old phone." **Too many tries** (10 an hour per phone): "Too many tries. Try again in an hour."
- **Not moved:** settings kept only on the phone (sound, solo bests); the old phone's are lost, and the new phone keeps its own.

### A5 · Before you sign in

- "Two quick questions, asked once." → *Your country* (a select, no default: "Choose your country") → *The year you were born* (a select, no default) → *Continue* (gold), off until both are chosen.
- **The age rule** (ADR-0015): 13, or the country's higher age of digital consent, to make quizzes or keep progress with an account; 18 for a crew or the pass. No hint of the age that passes.
- **Too young:** one calm screen by purpose, never "denied":
  - crew or pass: "Crews are started by adults. Ask a parent or another adult to start one; you can still join theirs." (the pass: "…to get the pass for your games.");
  - an account or quizzes: "You can keep playing as a guest, and move your progress to a new phone with a move code."

  The phone remembers it for 24 hours (`qc.age.wait`).
- **Then Google.** Back from Google: *Your display name*, "What should your crew call you?", checked like nicknames → *Done* → back to where they were.
- **Google account already used** for another Quiz Crown account: "This Google account belongs to another Quiz Crown account. Sign in to that one? This phone's guest progress stays behind." → *Sign in to it* · *Cancel*.

### A6 · Your progress (signed in)

- **Section:** the display name in Bodoni, "Signed in with Google · {email}" (only its owner ever sees the email), the facts as hairline rows → *Change display name* · *Sign out of this phone* (ghost).
- "Signing in on another phone brings all of this with you."
- **Delete my account** (danger link) → dialog *Delete your account?* / "Your streak, history and the crews you started go for good." → *Keep it* (focus) · *Delete* (danger). Then Home as a new guest.
- Signing out leaves the progress with the account; the phone starts fresh as a guest.

### Accessibility and speed

- Real buttons and links; the code read one character at a time; the countdown announced politely at 5 minutes and 1 minute, never every second; every dialog's safe choice has focus; errors in `role="alert"`.
- `/account` and `/move` load no game code: under 30 KB each (`pnpm size`). Nothing is added to Home but one icon button.

### Analytics (ADR-0025, ADR-0036)

`account_linked` (Google linked, with the purpose: crew, quiz, pass or keep) · `identity_moved` (a move code used) · `move_started` (a code shown) · `account_deleted`. None carries an email, name or code.

### Copy keys

`account.open` "Your progress" · `account.title` "Your progress" · `account.guest` "Playing as a guest on this phone" · `account.lives` "Your progress lives on this phone. Getting a new one? Take it with you." · `account.fact.streak` "{n}-day streak" · `account.fact.dailies` "{n} Dailies" · `account.fact.solo` "Best solo {points}" · `account.fact.crews` "{n} crews" · `account.keep.title` "Keep it with an account" · `account.keep.body` "Optional. Sign in to keep your progress safe on any phone, and to start a crew or make quizzes. Playing never needs it." · `account.google` "Sign in with Google" · `account.guestNote` "Guests' progress is deleted after 30 days without a game." · `account.signedIn` "Signed in with Google · {email}" · `account.rename` "Change display name" · `account.signOut` "Sign out of this phone" · `account.anywhere` "Signing in on another phone brings all of this with you." · `account.delete` "Delete my account" · `account.delete.title` "Delete your account?" · `account.delete.body` "Your streak, history and the crews you started go for good." · `account.delete.keep` "Keep it" · `account.delete.go` "Delete" · `daily.result.keepSafe` "Keep your streak safe on a new phone" · `move.start` "Move to a new phone" · `move.confirm.title` "Move to a new phone?" · `move.confirm.body` "Your streak, history and crews go with you. This phone steps aside." · `move.confirm.go` "Show my move code" · `move.confirm.later` "Not now" · `move.code.title` "Your move code" · `move.code.valid` "Valid for {time}" · `move.code.how` "On your new phone, open Quiz Crown, tap Your progress, then I have a move code. Or scan this." · `move.code.aside` "This phone has stepped aside: it's no longer you until you take it back. Nothing is lost if the code runs out." · `move.code.keep` "Keep it on this phone" · `move.code.used` "Done: you're now playing on your other phone." · `move.code.fresh` "Start fresh here" · `move.code.expired` "This code has run out. Nothing was lost." · `move.code.takeBack` "Take it back" · `move.code.new` "New code" · `move.have` "I have a move code" · `move.here.title` "Move here" · `move.here.label` "Move code" · `move.here.hint` "It's on your old phone, under Your progress." · `move.here.replace` "This phone has its own progress (a {n}-day streak). Moving here replaces it." · `move.here.go` "Move here" · `move.here.welcome` "Welcome back, {name}. Your {n}-day streak is here." · `move.here.wrong` "That code didn't work. Check it, or make a new one on your old phone." · `move.here.tooMany` "Too many tries. Try again in an hour." · `age.title` "Before you sign in" · `age.lead` "Two quick questions, asked once." · `age.country` "Your country" · `age.country.choose` "Choose your country" · `age.year` "The year you were born" · `age.year.choose` "Choose a year" · `age.continue` "Continue" · `age.young.crew` "Crews are started by adults. Ask a parent or another adult to start one; you can still join theirs." · `age.young.pass` "Ask a parent or another adult to get the pass for your games." · `age.young.account` "You can keep playing as a guest, and move your progress to a new phone with a move code." · `name.title` "Your display name" · `name.lead` "What should your crew call you?" · `name.done` "Done" · `google.taken.title` "This Google account belongs to another Quiz Crown account." · `google.taken.body` "Sign in to that one? This phone's guest progress stays behind." · `google.taken.go` "Sign in to it" · `google.taken.cancel` "Cancel"


## 20. Crews and the traveling crown (ADR-0033)

Mockup: [`mockups/crews.html`](mockups/crews.html). The rules are binding in [ADR-0033](../adr/0033-crews-and-the-traveling-crown.md) and its `crown@v1` table; this section is how they look. Names, crews and numbers in the mockup are samples.

**Benchmark:** Jackbox and Kahoot forget a group the moment the game ends; Duolingo leagues rank you against strangers; a pub-quiz league keeps its tally on paper. A Quiz Crown crew remembers who holds the crown, makes the steal a scene everyone in the room sees at once, and turns it into a link that has the reader playing in seconds.

### Flow

```
Quick game results ─► Keep this group? (C3) ─► Start a crew (C2) ─► each player: Join the crew (C3)
Invite link or code ─► Join a crew (C4) ─► Crew home (C5)
Home banner (C1) ─► Crew home (C5) ─► Play for the crown ─► Create a room (C7) ─► Lobby (C8) ─► questions
  ─► podium ─► The crown moment (C9) ─► awards ─► results ─► Share the steal ─► A shared steal (C10)
Crew home (C5) ─► Crown history (C10) · Owner tools (C6)
```

### C1 · Home, for crew members

- **A banner above the Daily**, only for members: the holder's avatar wearing the crown, "{holder} holds the crown", and the clock with the crew's name: "2 days left · Sunday Quiz Club". It links to the crew home.
- **The most urgent crew shows** when there are several: up for grabs first, then the shortest clock. The rest are listed on Your progress.
- **Variants:** "You hold the crown · defend within {time}" · "The crown is up for grabs · {crew}" · "No crown yet · {crew}".
- Nobody else sees anything new on Home.
- **As built:** Home stays a static page. A phone that has joined a crew remembers it (`qc.crews`), and only then asks `/c/banner` for the banner's words, written by the server, so Home carries no crew copy and stays under 15 KB.

### C2 · Start a crew

- **Route:** `/c/new`, rendered per request. From C3, from Your progress, and from the Join screen's "Start your own crew".
- **Owners are signed in and 18 or over** (ADR-0033, ADR-0036). Without an account, it opens *Before you sign in* (§19, A5) for a crew, then comes back.
- **Crew name** (2–24 characters, nickname filter) → **Defend the crown within** *7 days* (default) · *14 days* → **Your seat**: the name and avatar this phone last played as, with *Change* → *Start the crew* (gold).
- An owner can own several crews.

### C3 · Keep this group? (results)

- **The host**, on a quick game's results, after *Rematch* (ADR-0028's order stays): a gold card, *Keep this group?* / "Start a crew and play for a crown that stays with the winner until someone takes it." → *Start a crew*.
- **Each player**, once the crew exists: "Join {owner}'s crew, {crew}?" / "You'll play for its crown as {name}. No sign-up." → *Join the crew* (purple) · *Not now*.
- **As built:** after starting the crew, the host goes back to the room, where every phone is offered it at once. A host who has to sign in first keeps the room through the trip.
- Nobody is added without tapping on their own phone. Their seat takes the name and avatar they played under.

### C4 · Join a crew

- **Route:** `/c/join/[code]`, from the invite link or the 8-character code (the room-code alphabet, no look-alikes) typed under *Join*. Not indexed.
- **Shows** the crew name in Bodoni over a hairline, "{holder} holds the crown · {n} members" in words (names only, ADR-0043), then *Your name in this crew* and the avatar → *Join the crew* (gold).
- **Names are unique in a crew:** "Someone in this crew already uses that name." **Full** at 200: "This crew is full." **Wrong code:** "That crew code didn't work. Check it with whoever invited you."
- Members are guests: no email, no real name ([ADR-0009](../adr/0009-children-and-privacy.md)).

### C5 · Crew home

- **Route:** `/c/[id]`, members only, rendered per request. Not indexed.
- **The plaque** (crown room, ADR-0043, step 6, approved 2026-12-24): `plaque.webp` with live text on the brass: "Holds the crown" (or "You hold the crown") above the holder's name in Bodoni italic. Under it, centred, the reign ("12 days · 3 defenses") and the clock in gold Bodoni ("Defend within 2 days 4 hours"; under a day, "Defend by 9 pm today"). No avatars, card or icon.
  - **Up for grabs:** the plaque reads "Up for grabs" over a blank line; then "The crown is up for grabs" (gold), "The next crown match decides it, whoever plays." and "{holder} held it: {reign}."
  - **No crown yet:** "This crown belongs to" over a blank line, then "No crown yet. Win the first crown match to claim it."
- *Play for the crown* (gold): **any member** can start a crown match (ADR-0033, note of 2026-12-23). It opens Create a room with the crew chosen.
- **A share nudge** (ghost, share icon): "Remind {holder}: {time} left"; for the holder: "Dare your crew to take it".
- **Members**, ranked by crowns won, then total points, as hairline rows: rank, name in Bodoni ("You" in gold), "14 games · 18,400 pts", and at the right in gold words "Holds the crown" or "2 crowns". A row opens that member's record: label left, figure right in Bodoni, between hairlines.
- Then quiet rows with an icon at the right: *Invite to the crew* → the link, the 8-character code in Bodoni and a QR code (the lobby's, §18), with *Share the invite* (gold, the sheet's one); *Crown history*.
- *Settings*, a quiet word at the top right (read out as *Crew settings*), opens C6.
- **Sheets** (record, invite, settings, leave): square, the page's background, one hairline on top, the title in Bodoni and *Close* as a word.

### C6 · Owner tools

- **A sheet**, owner only: *Rename the crew* · *Members* (rename, remove, *Send a rejoin link*) · *Defence deadline* · *Reset the invite code* · *Delete the crew* (danger).
- **The rejoin link** restores one member's seat, name and history on a new phone: it works once, within 24 hours. It opens `/c/rejoin`, with its secret after the `#`, so no server log sees it. The move code of §19 does the same for anyone.
- **The deadline** applies from the next reign; the current reign keeps its own: "A new deadline starts with the next reign."
- **The owner can never hand the crown to anyone.**
- **Delete** asks first: *Delete {crew}?* / "Its crown and history go for good." → *Keep it* (focus) · *Delete* (danger).
- **Members** see *Leave the crew* instead: "You'll show as Former member in its history." If they hold the crown it goes vacant: "The crown will be up for grabs."

### C7 · Create a room

- **A choice at the top** for crew members: *Quick game* · *Play for the crown* (segmented). Choosing the crown shows the **crew picker** (their crews, with who holds each crown).
- Every other setting stays as §13; a crown match needs **5 questions or more** (the 5 option stays, smaller numbers don't exist).
- **One live crown match per crew:** "{crew} already has a crown match open. Join it with code {code}." **At most 5 a day:** "That's 5 crown matches today. The crown rests until tomorrow."

### C8 · Lobby, a crown match

- **A line** under the code, in gold capitals: "Crown match · {crew}" (in words since ADR-0043; no icon).
- **The holder's** row says "Holds the crown" in gold. **Non-members** carry a "Guest" tag in words.
- **A note** when guests are in: "{name} is a guest: they can win the game, but not the crown." On a guest's own phone: "You're a guest in this crown match: play to win the game; only crew members can take the crown."
- Members who arrive after question 1 see: "You joined late: this game won't count for you for the crown."

### C9 · The crown moment

- **Where:** right after the last reveal, before the podium, on every phone in the room (moved first in the crown room, ADR-0043, so no podium spoils it). It answers the crew's question, did the crown move?, then the podium names the game's winner. The last reveal says "The crown in 3 s".
- **The beat:** a hold of about 1.5 s on "The crown goes to…" (overline, gold), then the crown flies from the old holder's avatar to the new one (about 900 ms, ease-out, a gold trail) with its own sound in the room's sound style. Reduced motion: no flight; the crown appears on the new holder with a fade.
- **Headlines** (`displayM`, announced with `role="status"`):
  - steal: "{winner} stole the crown!" / "{holder} ruled for {days} days. Won by {margin} points.";
  - defence: "{holder} keeps the crown." / "{n} defences.";
  - first crown: "{winner} claims the first crown!";
  - up for grabs, taken: "{winner} takes the crown!";
  - void: "This one doesn't count for the crown." / "It needs 2 crew members from the first question." Nothing is shown as lost.
- **Then:** a *Show names* tick (off by default) → *Share the steal* (gold) → "{holder} wants it back: rematch" (purple) after a steal, or *Rematch* otherwise. *Continue* goes to awards.
- **The crown room (ADR-0043, step 5, `crown-moment.png`):** the crew's name, then the crown on its stand (`scene-phone.webp`, edge to edge up to 30rem) with the holder's name on the plaque. After the hold, the old name fades out (400 ms) and the new one in (600 ms); then the headline in Bodoni and one line: "Maya takes the crown." / "Maya won by 40 points. Dad held it for 12 days."; "Maya claims the crown." / "Now it has to be defended."; "Dad keeps the crown." / "Won by 40 points. 3 defenses now."; "The crown stays with Dad." when the holder sat out. A void match has no crown scene, only "This one doesn't count for the crown." and why. No exclamation marks, no pronouns; US spelling ("defenses").
- **As built:** the moment runs on the room's clock like the podium (about 8 s on every phone, then the awards), so the share sits on the results, under Rematch: *Show names* and *Share the steal* (or *Share the crown* for a claim). After a steal the rematch reads "{holder} wants it back: rematch" on every phone (the host's adds "({n} ready)"), and "Take it back: rematch" on the phone that lost the crown.

### C10 · A shared steal, and crown history

- **A shared steal**, `/s/[token]`, public for 30 days, with a preview image of the moment. In the crown room (ADR-0043): the words "Quiz Crown" (no crown icon), then the plaque, "This crown belongs to" over the new holder's name, or a blank line (read as "Name not shown") when the sharer hid names; the question and its answers as the live room's hairline rows, purple only for the right answer:
  - "Maya just stole the crown. Think you could take it?"; without names: "The crown was just stolen. Think you could take it?";
  - one real question from that match, playable at once with no name first (keys 1–4 too), with the reveal ("Correct. You would have been in the running." or "Not this time. The crown is still out there.") and its explanation;
  - then *Start your own crew* (gold) and *Play today's Daily* (link).
  - No ids, ever; names only when the sharer ticked *Show names*. Expired: "This steal is old news. Start your own crew?"
- **Crown history**, `/c/[id]/history`, members only: every reign, newest first, as hairline rows (names only, ADR-0043): name, how it began ("Stole it from Dad", "Claimed the first crown", "Took it while up for grabs"), its length and defences, and dates. The longest reign's length is in gold and labelled "longest reign" in words. Members who left show as "Former member".

### Accessibility and speed

- Real buttons and links; the clock is text ("2 days 4 hours"), never a ring alone; the crown and "Guest" always come with words.
- The crown moment is announced once to screen readers ("Maya stole the crown from Dad"); its sound respects the room's sound setting; reduced motion has no flight.
- `/c/*` and `/s/*` load no game code: under 35 KB each (`pnpm size`). Home adds one banner, rendered on the server, and stays under 15 KB.

### Analytics (ADR-0025, ADR-0033)

`crew_created` · `crew_joined` (with how: invite, code or results) · `crown_claimed` · `crown_stolen` · `crown_defended` · `crown_up_for_grabs_seen` (C1 or C5 showing it) · `crown_share_created` · `crown_share_opened` · `crown_share_answered`. None carries a name or a nickname.

### Copy keys

`crew.banner.holds` "{holder} holds the crown" · `crew.banner.left` "{time} left · {crew}" · `crew.banner.you` "You hold the crown · defend within {time}" · `crew.banner.grabs` "The crown is up for grabs · {crew}" · `crew.banner.none` "No crown yet · {crew}" · `crew.new.title` "Start a crew" · `crew.new.lead` "A lasting group with one crown. Win a crown match to take it; hold it by defending it." · `crew.new.name` "Crew name" · `crew.new.deadline` "Defend the crown within" · `crew.new.days` "{n} days" · `crew.new.seat` "Your seat" · `crew.new.go` "Start the crew" · `crew.keep.title` "Keep this group?" · `crew.keep.body` "Start a crew and play for a crown that stays with the winner until someone takes it." · `crew.keep.go` "Start a crew" · `crew.invite.title` "Join {owner}'s crew, {crew}?" · `crew.invite.body` "You'll play for its crown as {name}. No sign-up." · `crew.join.go` "Join the crew" · `crew.join.later` "Not now" · `crew.join.name` "Your name in this crew" · `crew.join.members` "holds the crown · {n} members" · `crew.join.nameTaken` "Someone in this crew already uses that name." · `crew.join.full` "This crew is full." · `crew.join.wrong` "That crew code didn't work. Check it with whoever invited you." · `crew.home.reign` "{length} · {defences}" (each from `crew.time.*`, singular and plural) · `crew.home.defend` "Defend within {time}" · `crew.home.defendToday` "Defend by {time} today" · `crew.home.grabs` "The crown is up for grabs" · `crew.home.grabsBody` "The next crown match decides it, whoever plays." · `crew.home.none` "No crown yet. Win the first crown match to claim it." · `crew.home.play` "Play for the crown" · `crew.home.nudge` "Remind {holder}: {time} left" · `crew.home.nudgeHolder` "Dare your crew to take it" · `crew.home.members` "Members" · `crew.home.record` "{games} games · {points} pts" · `crew.home.crowns` "{n} crowns" · `crew.home.invite` "Invite to the crew" · `crew.home.history` "See crown history" · `crew.home.settings` "Crew settings" · `crew.owner.rename` "Rename the crew" · `crew.owner.members` "Members" · `crew.owner.rejoin` "Send a rejoin link" · `crew.owner.deadline` "Defence deadline" · `crew.owner.deadlineLater` "A new deadline starts with the next reign." · `crew.owner.reset` "Reset the invite code" · `crew.owner.delete` "Delete the crew" · `crew.owner.delete.title` "Delete {crew}?" · `crew.owner.delete.body` "Its crown and history go for good." · `crew.owner.delete.keep` "Keep it" · `crew.owner.delete.go` "Delete" · `crew.leave` "Leave the crew" · `crew.leave.body` "You'll show as Former member in its history." · `crew.leave.holder` "The crown will be up for grabs." · `setup.kind.quick` "Quick game" · `setup.kind.crown` "Play for the crown" · `setup.kind.crew` "Crew" · `setup.crown.open` "{crew} already has a crown match open. Join it with code {code}." · `setup.crown.daily` "That's 5 crown matches today. The crown rests until tomorrow." · `lobby.crown.strip` "Crown match · {crew}" · `lobby.crown.guest` "Guest" · `lobby.crown.guestNote` "{name} is a guest: they can win the game, but not the crown." · `lobby.crown.youGuest` "You're a guest in this crown match: play to win the game; only crew members can take the crown." · `lobby.crown.late` "You joined late: this game won't count for you for the crown." · `crown.goesTo` "The crown goes to…" · `crown.stole` "{winner} stole the crown!" · `crown.stole.body` "{holder} ruled for {days} days. Won by {margin} points." · `crown.kept` "{holder} keeps the crown." · `crown.kept.body` "{n} defences." · `crown.first` "{winner} claims the first crown!" · `crown.took` "{winner} takes the crown!" · `crown.void` "This one doesn't count for the crown." · `crown.void.body` "It needs 2 crew members from the first question." · `crown.announce` "{winner} stole the crown from {holder}" · `crown.showNames` "Show names" · `crown.share` "Share the steal" · `final.rematch.wantsBack` "{holder} wants it back: rematch" · `final.rematch.takeBack` "Take it back: rematch" (each with a `…Start` form for the host, "({n} ready)") · `crown.continue` "Continue" · `steal.title` "{winner} just stole the crown. Think you could take it?" · `steal.titleAnon` "The crown was just stolen. Think you could take it?" · `steal.question` "A question from that match" · `steal.start` "Start your own crew" · `steal.daily` "Play today's Daily" · `steal.expired` "This steal is old news. Start your own crew?" · `history.title` "Crown history" · `history.stole` "Stole it from {holder}" · `history.first` "Claimed the first crown" · `history.grabs` "Took it while up for grabs" · `history.reign` "{days} days · {n} defences" · `history.longest` "longest reign" · `history.holding` "holding" · `history.former` "Former member"

## 21. TV and big screen (ADR-0035)

Mockup: [`mockups/tv.html`](mockups/tv.html). The rules are binding in [ADR-0035](../adr/0035-tv-mode.md); this section is how they look. Names, questions and numbers in the mockup are samples.

**Benchmark:** Kahoot puts the question only on the big screen, so a player who can't see it is lost; Jackbox needs a paid pack and, on a TV, a console or a streaming stick. Quiz Crown pairs any browser in two taps, never asks anyone to type on a TV remote, and keeps the question on every phone unless the host chooses the full show.

**Switch:** off unless `TV_MODE=on`. With it off, `/tv` is not found and no phone shows *Show on a big screen*.

### Flow

```
TV: open /tv ─► T1 pairing code ─┐
Host's lobby ─► Show on a big screen (P2) ─► type the 4 digits, or scan the TV's QR ─► T2 lobby
  ─► T3 question ─► T4 reveal ─► T5 standings ─► … ─► T6 podium (and the crown moment, §20 C9) ─► awards
  ─► T7 results ─► rematch: back to T3, or the host closes the room: back to T1
Phones, while a screen is paired: P1 big answer buttons (the question text stays unless Buttons only)
A laptop with no TV: W1 two columns
```

### The TV's scale

- **Laid out for 16:9,** at 1920 × 1080 and 1280 × 720; any other size letterboxes inside a 16:9 stage, centred on the arena backdrop.
- **Type follows the stage:** one variable, `--tv-scale`, is 2.5 at 1920 wide and 1.67 at 1280 (the stage's full width over 768), and every size is in em of it. The crown room (ADR-0043): Bodoni Moda for what is read (the question 76 px at 1920, the answers 46 px, the seconds 136 px, the room code 136 px), Inter only for small words. No cards, avatars or answer colours.
- **Readable from 3 metres:** nothing under 28 px at 1080p (0.7 em of the stage), checked on every screen; contrast 4.5:1 or more, as everywhere; every answer has its letter, and the right one its word.
- **Safe area:** 5% inset on every side, for TVs that crop the edge.
- **Corner controls,** always visible at the top right: *Mute* / *Unmute* and *Full screen* (real buttons with labels, reachable with a TV remote's arrows and OK). The cursor and the controls fade after 3 s without movement, and come back on any key or move.

### T1 · Pairing (the TV)

- **Route:** `/tv`, not indexed, no seat and no name. It opens on any modern browser: a smart TV's, a laptop on HDMI, a projector's computer.
- **Shows:** the words "Quiz Crown" (no crown icon), "Show a game on this screen", a **4-digit code** in Bodoni, each digit over a gold underline, and a QR code that opens the pairing link on the host's phone. Under it: "On the host's phone, tap *Show on a big screen*, then type this code or scan it."
- **The code** changes every 10 minutes and after each use; the screen keeps it fresh by itself. A wrong or old code on the phone: "That code didn't match. Check the code on the TV."
- **Paired:** "Connected to {host}'s room" for a moment, then T2.

### P2 · Show on a big screen (the host's phone)

- **In the lobby,** under the room code, a secondary button with a screen icon: *Show on a big screen*. Only the host sees it.
- **A sheet:** "On the TV or laptop, open **quizcrown.vercel.app/tv**", then *Enter the code on the screen* (four boxes, numeric keyboard). Two shortcuts:
  - the phone's camera scans the TV's QR code, which opens the same pairing on the host's phone, with the code filled in;
  - *Copy pairing link*: a one-time link the host's phone makes (ADR-0035), for a laptop that can open it directly. It works once, within 10 minutes, and its secret sits after the `#`.
- **Either way the host's phone decides:** the TV only shows a code; the server issues the viewer token after the host confirms it.
- **Once paired:** the button becomes a chip, "Screen connected" with a tick, and the sheet offers *Add another screen* (up to 2) and *Disconnect* for each.
- **Buttons only:** a switch in the same sheet, off by default: "Show the question only on the big screen". Its note: "Players who can't see the screen well can still read it on their phone when this is off."
- **Phones go quiet:** pairing turns sound off on every phone of the room by default; each player can turn theirs back on (the lobby's sound button).

### T2 · Lobby (the TV)

- **Left half:** "Join at **quizcrown.vercel.app**" in gold capitals, the room code in Bodoni with wide spacing, and the QR code at about 40% of the stage's height (the lobby QR of §18, larger).
- **Right half:** "{n} players", then their names in Bodoni between two hairlines, names only (ADR-0043), each rising in as it joins (300 ms; reduced motion: at once).
- **Under them:** the room's settings in words ("10 questions · Mixed · 20 seconds") and "Waiting for {host} to start".
- **A crown match** adds the strip of §20 C8 ("Crown match · {crew}") above the players, in gold capitals.

### T3 · Question (the TV)

- **Intro:** the category in gold capitals, the question number large in gold Bodoni, and "of 10", for the intro's time.
- **Then, from the desktop question of ADR-0043:** the category and "Question 3 of 10" across the top; on the left the seconds left, large in gold, over the question (Bodoni, up to six lines; past 90 characters one step smaller); on the right the four answers as hairline rows, the letter in gold italic and the words in Bodoni; along the bottom the timer as a gold line that shortens, with "{n} of {total} answered" at its end.
- **Last 5 seconds:** the seconds and the line turn the urgent gold and tick (in the room's sound style); announced once to screen readers as on the phone.
- The TV never shows who answered what before the reveal.

### T4 · Reveal (the TV)

- **The right answer:** the one purple fill, with "Correct" in words under it; the others dim, never only by colour.
- **The split:** the number of players who picked each answer, at the end of its row (read as "{n} picked this").
- **On the left:** "{n} of {total} got it right" in Bodoni, the question one step smaller, then the explanation.
- **Not built yet:** the world split ("The world: {pct}%", ADR-0025).

### T5 · Standings (the TV)

- **The top 10** as hairline rows on the right: place, name, movement (an up or down arrow with the number of places, in words for screen readers) and points; the leader has a small jewel, not a crown. Names only. On the left: "After question 2 of 10" and "Standings". With more than six rows they step down one size, never under 28 px.
- **Below the top 10:** "+{n} more players". The last question shows no standings (`classic@v2`, §18): the podium answers it.

### T6 · Finale (the TV)

- **Podium:** the three plinths of §13, drawn at 0.9 of the TV's scale so its smallest words are 28 px, with the same timing on the room's clock as every phone; awards after it.
- **A crown match:** the crown moment of §20 C9 between the podium and the awards: "The crown goes to…", then the crown flying to the new holder, the headline in `displayXl` × scale.

### T7 · Results (the TV)

- **The final standings** (top 10) as hairline rows on the right, as T5 without movement; on the left "Final standings", the rematch meter ("{n} players want a rematch") and a small QR code beside "Host your own game".
- When the host starts the rematch, the TV goes straight to T3. When the host leaves or the room closes, the TV goes back to T1 with a new code: "That game has ended. Pair this screen for the next one."

### P1 · Phones while a screen is paired

- **The answers:** four large tiles in a 2 × 2 grid filling the lower two thirds of the screen, each with its shape, letter and text (text first, so a player never depends on seeing the TV).
- **The question text** stays above them, one step smaller, unless the host turned on *Buttons only*: then the phone shows "Look at the screen" and the question number above the four tiles, which show shape and letter only.
- **Keys 1–4** answer, as everywhere. After answering: "Locked", as now; the reveal and standings still show on the phone, smaller, for anyone who can't see the TV.
- With no screen, nothing changes.
- **As built:** the question number stays in the top bar; each tile's name still reads its answer text to screen readers under *Buttons only*, and the question is read out too. The quiet is for this tab and this room only: it never changes the phone's own sound setting, it ends when the screen goes or the player leaves, and a player who turns sound back on keeps it on.

### W1 · Wide screens without a TV

- **From 1024 px wide,** the room's screens use two columns: the question and answers on the left (max 720 px), and the players, standings or answered count on the right (max 400 px), on the full-width arena backdrop.
- Lobby, reveal, standings and results follow the same split. Below 1024 px, everything stays the phone column of §13.
- **As built:** the lobby puts the code, settings and sound style left, the players and Start right; the question puts the timer and answered count right; the reveal puts your points and the explanation right; standings and final standings go right, with the feedback card under them.

### Accessibility and speed

- **Never colour alone:** answer shapes and letters, "Correct" in words, movement arrows with numbers.
- **Motion:** every animation has the reduced-motion path; nothing flashes more than three times a second (§6).
- **Remote control:** every control on the TV is a real button, in a sensible arrow-key order with a visible focus ring sized by the scale.
- **Sound:** on the TV in the room's sound style; mute is always one press away, and the TV starts muted until the first press if the browser blocks sound.
- **Speed:** `/tv` loads no host or player code: a budget of its own in `pnpm size`: 131 KB as built, of which 99 KB is the Supabase client and Zod that sign it in like a phone; the game's screens load once it's paired, the podium and awards when they come. It uses one realtime connection, like a phone.

### Analytics (ADR-0025, ADR-0035)

`screen_paired` (how: code or QR; screens in the room, 1 or 2) · `screen_unpaired` · `buttons_only_set`. Games carry whether a screen was paired, so the share of games played with a screen and their rematch rate can be compared. None carries a name.

### Copy keys

`tv.pair.title` "Show a game on this screen" · `tv.pair.how` "On the host's phone, tap Show on a big screen, then type this code or scan it." · `tv.pair.done` "Connected to {host}'s room" · `tv.pair.ended` "That game has ended. Pair this screen for the next one." · `tv.lobby.join` "Join at {site}" · `tv.lobby.players` "{n} players" · `tv.lobby.waiting` "Waiting for {host} to start" · `tv.question.answered` "{n} of {total} answered" · `tv.reveal.right` "{n} of {total} got it right" · `tv.reveal.world` "The world: {pct}%" · `tv.standings.more` "+{n} more players" · `tv.mute` "Mute" · `tv.unmute` "Unmute" · `tv.fullscreen` "Full screen" · `tv.exitFullscreen` "Leave full screen" · `screen.show` "Show on a big screen" · `screen.open` "On the TV or laptop, open {site}" · `screen.copy` "Copy pairing link" · `screen.enter` "Enter the code on the screen" · `screen.scan` "Scan the screen's code" · `screen.wrong` "That code didn't match. Check the code on the TV." · `screen.connected` "Screen connected" · `screen.add` "Add another screen" · `screen.disconnect` "Disconnect" · `screen.full` "This room already has 2 screens." · `screen.buttonsOnly` "Show the question only on the big screen" · `screen.buttonsOnlyNote` "Players who can't see the screen well can still read it on their phone when this is off." · `screen.look` "Look at the screen"

## 22. Rounds, surprises, teams and reactions (ADR-0037)

Mockup: [`mockups/rounds.html`](mockups/rounds.html). The rules are binding in [ADR-0037](../adr/0037-rounds-teams-and-reactions.md); this section is how they look and read. Names, questions and numbers in the mockup are samples.

**Benchmark:** Trivia Crack varies the question but not the moment; Jackbox brings surprise but needs a paid pack; a pub quiz has the picture round, the closest-number tie-breaker and teams, but no world to compare with. Quiz Crown brings all of them to a room joined in ten seconds, and every new round keeps what makes ours fair: the surprise is announced before the question, the server decides, and the reveal still explains the answer and shows how the world did.

**Rules that hold for every new piece:**
- **Never colour alone:** formats keep shapes and letters (§7); teams have a name and an icon; reactions have a label.
- **Keys work:** 1–4 (and A–D) answer four answers; 1–2 (and A–B, T–F) answer true or false; digits, Backspace and Enter work the number pad.
- **The TV shows all of it** at its scale (§21), and phones keep working without one.
- **The Daily stays four answers** for now ([ADR-0024](../adr/0024-daily-challenge.md)). Solo gets the new formats and surprises; teams and reactions need a room of two or more.
- **Speed:** each format, teams and reactions load only when a game uses them; the room page stays within its budget (§21).

### Flow

```
Host setup (R5): round types, Surprises, Teams
  ─► Lobby (R7: team cards when Teams is on)
  ─► Round intro (R6: "Double points!" or "The Crown Round" when one is due)
  ─► Question: four answers, R1 true or false, R2 closest number, R3 picture or R4 sound
  ─► Reveal (reactions, R9) ─► Standings (live crown R6, team bar R8, reactions R9)
  ─► … ─► Finale: team podium (R8), podium, awards (R10) ─► Results with a near miss (R10)
```

### R1 · True or false

- **Two tiles,** full width and twice the usual height: **True** (A, hexagon) and **False** (B, star), in the answer colours of A and B. The statement is the question card, phrased as a claim: "The Great Wall of China is visible from the Moon with the naked eye."
- **Keys** 1–2, A–B or T–F. Timer, Locked and the waiting line as for four answers.
- **Reveal:** the right tile glows with "Correct · {n}", the other dims with its count; the explanation follows. "The world: 71% said True" when 50 answers are in ([ADR-0025](../adr/0025-answer-stats-and-analytics.md)).
- **Scoring** as `classic@v2`: the breakdown is unchanged.

### R2 · Closest number

- **The question** names its unit: "How tall is Mount Kilimanjaro, in metres?" The unit shows again beside the entry.
- **Entry:** a large display of the number being typed, grouped in thousands (5,895), with the unit after it; under it a **number pad** of real buttons: 1–9, 0, Backspace and, only when the question allows decimals, a decimal point. At most 9 digits. **Lock in** under the pad, disabled until a digit is typed. On a laptop, digits, Backspace and Enter work, and the display is a real text field (numeric keyboard on phones).
- **Keys 1–4 type digits here,** not answers; the pad says so to screen readers ("Type a number").
- **After Lock in:** "Locked · 5,800 m", then the waiting line.
- **Reveal:** a number line from the lowest to the highest guess, with the right answer as a gold marker; your guess is a marker with your avatar and its distance: "95 m off". The points: "Closest! +1,000", or the points for your distance, or "Spot on!" with the exact bonus as its own breakdown row. Where a second unit matters, the answer shows both: "5,895 m (19,341 ft)". Then the explanation, and "The world's middle guess: 5,000 m" when 50 answers are in.
- **The TV** shows the question and "Type your answer on your phone" with the answered count; at the reveal, the number line with every player's guess as an avatar dot, closest first in a list beside it.
- **Scoring** is `closest@v1` (ADR-0037). The phone never compares numbers: it shows what the server sends.
- **As built (engine, `classic@v3`):** the closest guesses earn 1,000 and keep the streak; the others earn less the further they are, reaching 0 at 50% off the answer (measured against 1 when the answer is 0), with outcome `near`; exactly right adds 500. No speed bonus: typing takes longer than a tap. Late guesses never set the closest.

### R3 · Picture

- **Layout:** the picture between the question card and the answers, at most 38% of the screen's height, rounded like a card; four answers below as usual. A small *Enlarge* button opens it full screen; tap or Escape closes it.
- **Alt text** is read out with the question, and written so a player who can't see the picture can still answer fairly. The file name never gives the answer away.
- **Loading on a slow phone:** pictures are at most 60 KB (WebP, 800 px wide) and fetched when the question appears; until it lands, a shimmer holds its place with the alt text under it. Picture questions get 5 extra seconds on the clock, the same for everyone, so a slow network never costs the answer.
- **The TV** shows the picture large on the left and the four answers on the right.

### R4 · Sound

- **Layout:** a large round **Play** button in the question card, with "Sound question" written under it and the clip's length ("8 s"); *Play again* after it ends; four answers below as usual.
- **Starts** by itself when the phone's sound is on and the browser allows it; otherwise it waits for Play. While it plays, a waveform moves (reduced motion: a still waveform and "Playing").
- **For deaf and hard-of-hearing players,** *Read the sound* shows the clip's text description in the card ("A low horn, then waves on a beach"). It's always one tap away, never hidden in a menu.
- **With a TV paired** (§21), the sound plays on the TV and the phones show "Listen to the screen" with *Play on this phone* for anyone who can't hear it.
- **The clock:** sound questions add the clip's length to the time limit, so listening never costs time. Clips are at most 10 s and 80 KB.
- Sound stays opt-in in host setup (R5): many phones are muted.

### R5 · Host setup: rounds, surprises and teams

A new section in Host setup (§13, 4), under the questions and time:
- **Round types:** a row of toggle chips: *Four answers* (always on, can't be turned off), *True or false*, *Closest number*, *Picture*, *Sound*. A quick game starts with the first four on.
- **The mix:** per 10 questions, at most 2 true or false, 1 closest number, 1 picture and 1 sound (scaled down and rounded down, so a 5-question game mixes in at most 1 true or false); four answers fill the rest, and fewer appear if the bank can't fill them for the chosen categories (never a question outside them).
- **Surprises:** a switch, on by default: "Double points and the Crown Round". In a crown match ([ADR-0033](../adr/0033-crews-and-the-traveling-crown.md)) it's off and can't be turned on: "Crown matches play on standard points".
- **Teams:** a switch, off by default. When on: *2*, *3* or *4* teams (segmented), and *Players pick* or *Balance for me*.
- The lobby's settings summary (§13, 5) adds a tag for each: "True or false", "Surprises", "3 teams".

### R6 · Surprises: the intro, the reveal and the live crown

- **Double points:** the round intro (§13, 6) adds a gold **×2** badge above the number and the kicker reads "Double points!"; the TV shows the same, large. The server picks one question in a game of 5–10 and two in 15–20, never the first, from the game's stored seed.
- **The Crown Round:** the last question's intro reads "The Crown Round" with the crown mark and "Worth double". It replaces "Final question" when Surprises is on.
- **The reveal** adds a breakdown row: "Double points · ×2", and the total shows the doubled points.
- **The live crown:** on the standings, the TV and the podium, the leader's avatar wears a small gold crown. When someone passes them, the crown hops from one avatar to the other (400 ms; reduced motion: it fades across). Screen readers hear "{name} takes the lead" once per change. In a crown match the live crown is off: the traveling crown is the only crown on screen.

### R7 · Teams in the lobby

- **Team cards** replace the single player grid: one card per team with its **name and icon**, its players' avatars, and a count. Names come from a preset list of our own, easy to translate: **Comets, Owls, Foxes, Lanterns, Rockets, Waves, Pines, Sparks**, each with its own icon. A room gets 2–4 of them at random; the host can tap *New names* for another draw.
- **Players pick:** each player taps *Join* on a card; their avatar moves there. They can switch until the game starts.
- **Balance for me:** cards show "Teams are made when the game starts"; the server balances them by number at Start.
- **Start** needs a player on every team: "The Owls need a player" otherwise. Late joiners go to the smallest team, as the server decides.
- Each team also gets one of the accent colours (violet, cyan, orange, gold) as an edge, never as its only sign.

### R8 · Teams on the standings and in the finale

- **Standings:** a team bar above the players: each team's icon, name and score, best first, with its movement. A team's score is its members' average points per question (ADR-0037), so it reads as "avg" in small type: "Owls · 4,210 avg".
- **Your phone** marks your team with "Your team".
- **Finale:** the team podium comes first: "The Owls win!" with their icon and every member's avatar on the step; then the players' podium and the awards as usual.
- **Results:** your card adds "Your team: Owls · 1st of 3".

### R9 · Reactions

- **Where:** on the reveal and the standings only, never during a question. Not in solo.
- **The tray:** six round buttons at the bottom of the screen, each our own icon with a label for screen readers: **Clap, Laugh, Wow, Fire, Heart, Crown**.
- **Sending:** a tap sends it and floats it up from the button. The tray then rests for 2 seconds (a ring fills around the buttons); taps in that time do nothing.
- **Receiving:** other players' reactions float up from the bottom edge with the sender's avatar, a few at a time; when many arrive together, they bunch into one icon with a count ("Fire · 6"). The TV shows them larger along its bottom edge.
- **Motion:** reduced motion shows each reaction in place for a moment, then fades it. Reactions are never announced to screen readers; your own tap says "Sent".
- **Nothing is stored** but a count per game (ADR-0037).

### R10 · New awards and near misses

- **Every game of 2 or more shows at least 3 awards,** each to a different player where possible, up to 5. The rows and timing are §13, 12.
- **The awards:**

| Award | Reason line | Rule (the engine decides) |
|---|---|---|
| Brainiac | "Highest score · {score}" | as now |
| Speed Demon | "Fastest correct answers · avg {s} s" | as now |
| **Comeback** (renamed from Comeback King) | "{from} at halftime → {to}" | as now |
| Unlucky Genius | "{n} right, still {place}" | as now |
| **Photo Finish** | "2nd by just {n} points" | the closest second place |
| **Lightning** | "{s} s on question {n}" | the fastest single correct answer |
| **Steady Hand** | "Answered all {n} questions" | no missed question |
| **Late Bloomer** | "Best second half · {points}" | the most points after halftime |
| **Bold Guess** | "{n} right that most of the room missed" | the most correct answers on questions most of the room got wrong |

- **Comeback King** becomes **Comeback**: the old name is gendered, and our copy never is.
- **As built (engine, `classic@v3`):** in priority order Brainiac, Speed Demon, Comeback, Photo Finish, Lightning, Bold Guess, Late Bloomer, Unlucky Genius, Steady Hand. A first pass gives each award to a player without one; only if that leaves fewer than 3 does a second pass repeat a winner. Photo Finish needs second place within 1,000 points of first; Bold Guess counts rounds of 3 or more players where fewer than half got it right; Lightning times taps only, not typed numbers; Steady Hand counts the questions a late joiner played.
- **Near misses** on results, under your place: "You were {n} points from {place}. Rematch?" when the gap to the next place up is 500 points or less (half a right answer). With teams: "The Owls were {n} points from the Foxes." Never shown to first place, and never mocking.

### Accessibility and speed

- **Every control is a real button** with a visible focus ring; the number pad, the reaction tray and team cards included.
- **Screen readers:** the picture's alt text and the sound's description are read with the question; the number pad reads the number as it's typed; a lead change and a surprise intro are announced once.
- **Motion:** every float, hop and pop has its reduced-motion path; nothing flashes.
- **Speed:** pictures ≤ 60 KB, sounds ≤ 10 s and ≤ 80 KB, from a public bucket; each format's code loads only when its first question comes; the room page keeps its budget.

### Analytics (ADR-0025, ADR-0037)

`game_started` adds the round types, Surprises and Teams (with the number of teams) · `answer_submitted` adds the question type · `reactions_counted` once per game, with the total and the count per reaction, never who sent them · `rematch_voted` as now, so games with teams and surprises can be compared on rematches.

### Copy keys

`round.trueFalse` "True or false" · `round.true` "True" · `round.false` "False" · `round.closest` "Closest number" · `round.pad.label` "Type a number" · `round.pad.lock` "Lock in" · `round.pad.locked` "Locked · {value}" · `round.closest.off` "{n} off" · `round.closest.best` "Closest!" · `round.closest.exact` "Spot on!" · `round.closest.world` "The world's middle guess: {value}" · `round.picture` "Picture" · `round.picture.enlarge` "Enlarge picture" · `round.sound` "Sound question" · `round.sound.play` "Play" · `round.sound.again` "Play again" · `round.sound.read` "Read the sound" · `round.sound.screen` "Listen to the screen" · `round.sound.here` "Play on this phone" · `round.tv.typeOnPhone` "Type your answer on your phone" · `setup.rounds` "Round types" · `setup.rounds.classic` "Four answers" · `setup.surprises` "Surprises" · `setup.surprises.note` "Double points and the Crown Round" · `setup.surprises.crown` "Crown matches play on standard points" · `setup.teams` "Teams" · `setup.teams.pick` "Players pick" · `setup.teams.balance` "Balance for me" · `intro.double` "Double points!" · `intro.crownRound` "The Crown Round" · `intro.worthDouble` "Worth double" · `reveal.breakdown.double` "Double points · ×2" · `board.lead` "{name} takes the lead" · `team.comets` "Comets" · `team.owls` "Owls" · `team.foxes` "Foxes" · `team.lanterns` "Lanterns" · `team.rockets` "Rockets" · `team.waves` "Waves" · `team.pines` "Pines" · `team.sparks` "Sparks" · `team.join` "Join" · `team.yours` "Your team" · `team.newNames` "New names" · `team.balanced` "Teams are made when the game starts" · `team.needsPlayer` "The {team} need a player" · `team.avg` "{points} avg" · `team.wins` "The {team} win!" · `team.result` "Your team: {team} · {place} of {n}" · `react.clap` "Clap" · `react.laugh` "Laugh" · `react.wow` "Wow" · `react.fire` "Fire" · `react.heart` "Heart" · `react.crown` "Crown" · `react.sent` "Sent" · `award.comeback` "Comeback" · `award.photo` "Photo Finish" / "2nd by just {n} points" · `award.lightning` "Lightning" / "{s} s on question {n}" · `award.steady` "Steady Hand" / "Answered all {n} questions" · `award.bloomer` "Late Bloomer" / "Best second half · {points}" · `award.bold` "Bold Guess" / "{n} right that most of the room missed" · `final.nearMiss` "You were {n} points from {place}. Rematch?" · `final.nearMissTeam` "The {team} were {n} points from the {other}."

## 23. Scenes and their music (ADR-0044)

The host picks the room's scene with *Scene*, after *Pace*: the Crown Room (the default), the Library, the Observatory or the Night Garden. It's a look and a sound, never a rule: questions, timing and points don't change.

### Where a scene shows

- **Behind the lobby, the round intro and the podium** (phones and a paired TV): the scene's room alone, without the crown, under a veil of `bg.base` at 0.55, so every text colour keeps 4.5:1 (`pnpm design:check`, from `docs/design/scenes.json`). Phone picture below 1024 px, desk picture from there; it fades in after the screen is ready, and holds still with reduced motion.
- **At the crown moment:** the crown on its stand, with the holder's name on the plaque, in the scene's room.
- **Plain:** questions, reveals, standings, awards and results, as before. Home and the Daily keep the Crown Room.

### Music

| Scene | Theme | Tempo |
|---|---|---|
| The Crown Room | string-like pads and a harp arpeggio; C, A minor, F, G | 66 |
| The Library | soft piano notes over a warm low drone; F, D minor, B flat, C | 60 |
| The Observatory | bell tones and wide, airy pads; D, G, B minor, A | 54 |
| The Night Garden | plucked bass, a marimba line and a soft night hiss; G, E minor, C, D | 84 |

- **Synthesised in the browser** (Web Audio), eight bars looped; the code loads only when music is on.
- **Levels:** full in the lobby, the round intro and the results; low under a question; paused for 1.6 s while the reveal's sting plays, then low; a swell for the podium; low for the crown moment and the awards. Paused while the page is hidden.
- **Who hears it:** the host's phone and a paired TV by default; players' phones are silent until the player turns music on. While a TV is paired it plays for the room and the host's phone goes quiet, unless the host turns music on again.
- **The Music switch** sits beside the sound switch in the lobby header: a note, crossed out when off, pressed means on, labelled "Music". Remembered per phone (`qc.music`). Sound off silences music too; turning music on turns sound on. On the TV, the mute button silences both.
- Music never carries information: every moment it follows has its own picture and words.

### Analytics (ADR-0025)

`room_created` and `game_started` carry `scene` · `music_toggled`: on or off, who switched (host, player or screen) and whether a screen is paired. None carries a name.

### Copy keys

`setup.host.scene` "Scene" · `scene.crownRoom.name` "The Crown Room" · `scene.library.name` "The Library" · `scene.observatory.name` "The Observatory" · `scene.nightGarden.name` "The Night Garden" · `music.label` "Music" · `music.on` "Music on" · `music.off` "Music off"
