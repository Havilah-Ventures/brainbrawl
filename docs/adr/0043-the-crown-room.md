# ADR-0043: The crown room

- Status: Accepted
- Date: 2026-12-24
- Supersedes:
  - in [ADR-0010](0010-visual-identity-and-assets.md): the neon look (base, accents and glows), the fixed answer colours and shapes, and the feedback colours (green correct, red wrong);
  - in [ADR-0022](0022-rename-to-quiz-crown.md): "Fonts stay Unbounded (display) and Inter (body)", and the logo's Unbounded wordmark;
  - in the design guide, §1 "a premium neon game show in your living room" and §7, the answer system.
- Keeps: ADR-0010's rule that every shipped asset is original or licensed, design tokens as the single source of truth, and the approval gate; ADR-0022's name, tagline, voice and "no emoji in the interface".
- Changes `CLAUDE.md`: the strength "answer shapes: A hexagon, B star, C circle, D diamond" becomes "answers lettered A–D, never told apart by colour alone".

## Context
The owner commissioned a redesign, "the crown room", and approved its home page and six game screens. The brief and the references are kept locally in `new-design/` (not committed: it holds working material).

**The idea:** one crown, on a velvet cushion, on a marble stand with a brass plaque. Whoever holds the crown has their name on the plaque. Each right answer sets a jewel. It should feel like a quiet room in a museum, not a game show.

**Why it's better than what we have:**
- **The traveling crown becomes the brand.** Today the crown is a logo; in the crown room it's the object everyone plays for, with a real name on it. No other quiz game has this.
- **The Daily gets a premium, calm look,** as NYT Games has for its puzzles, which suits a daily habit better than the loud look of Kahoot or Trivia Crack.
- **The jewel row is ours.** Wordle's squares are copied everywhere; a row of set jewels is distinctive, and it shares as well.
- The neon look reads as one more party quiz. The crown room reads as a product people would pay for, and brands would want to be in (ADR-0023).

The brief deliberately keeps everything below the surface: game rules, scoring, timing, SQL, row-level security and analytics event names don't change.

## Decision

### The look
- **The scene:** the crown, cushion, stand and plaque, as three images: `scene-phone.webp` (780 × 1160, below 1024 px), `scene-desk.webp` (1800 × 1125, from 1024 px) and `plaque.webp` (702 × 204, the Daily result). They go in `apps/web/public/brand/crown-room/`, served with `next/image`, one scene per page.
- **The plaque's words are live HTML,** placed in percentages of the image box, never part of the image. A 16-character name shrinks to fit on one line; it's never cut off.
- **Rules that never bend:**
  1. One crown per screen. Where the scene shows, the logo is the words "Quiz Crown" with no crown mark.
  2. Gold fill means "do this next": one gold button per screen, at most.
  3. Purple fill means "correct". Nothing else gets a purple fill.
  4. No cards: space and 1 px lines separate things. No boxes in boxes, glows, gradients on controls or pill shapes.
  5. Never colour alone: every state also has a word, a letter or a shape.
- **Motion is calm:** 200 ms page fades, a jewel setting in 300 ms, the name on the plaque changing in 400 ms out and 600 ms in. Nothing loops; reduced motion shows the end state at once. The reveal and the crown moment still land with weight: that's where the party gets its energy.

### Colour
Token names stay; their values change in `docs/design/tokens.json`, the single source, checked by `pnpm design:check`:

| Role | Value | Contrast on the page |
|---|---|---|
| Page (`bg-base`, and `bg-surface`, `bg-raised`: no cards) | `#0a0712` | |
| Text fields (`bg-input`) | `#15101f` | text 15.6:1 |
| Text primary / secondary / muted | `#f4ead6` / `#ddd3c1` / `#c9bfae` | 16.7 / 13.5 / 11.0 |
| Out of play (new, `text-dim`) | `#a79bb8` | 7.6 |
| Gold action / hover / focus ring | `#e2b35a` / `#f0c97a` / `#f0c97a` | text on gold 9.7; focus 12.7 |
| Correct (a fill) | `#5a22b8` | text on it 7.5 |
| Wrong | `#c9bfae`: no red anywhere | 11.0 |
| Timer, last 5 seconds | `#f0c97a` | 12.7 |
| Field outline / hairline | `#8f7f9f` / `#3f3650` | 5.4 / decoration only |
| Text on brass (new, `plaque-ink`) | `#2a1a08` | 8.5 |

Radius is 4 px; shadows are none. `feedback-correct` changes from a text colour to a fill: where it colours text or a thin line today, that becomes `text-primary`.

### Answers
- **Answers are lettered A–D, in italic gold,** in hairline rows near the thumb. The four answer colours and the four shapes (hexagon, star, circle, diamond) are retired.
- **Never colour alone still holds:** the letter, the row's place and, at the reveal, the words "Correct" and "Your answer" carry every state. Keys 1–4 still answer A–D.
- On tap, that row says "Locked" and the others dim; nothing changes colour until the server replies.

### Type
- **Display: Bodoni Moda** (400, 500, 600 and italic 500), through `next/font/google`, served from our own site. Unbounded is removed. The `opsz` axis is not loaded, and `font-optical-sizing: none` is set on `body`, `button` and `input`: with it on, thin strokes vanish at large sizes.
- **Interface: Inter** (400 and 500), as now.
- Sizes are in `rem`, so text follows the reader's settings. Questions step down 34, 28 and 24 px so all four answers stay visible at 375 × 667.
- **Other scripts:** Bodoni Moda covers Latin scripts only. When a language needs Cyrillic, Greek, Arabic or another script, its display text falls back to a matching serif chosen in that language's ADR.

### Jewels
- One per question: **right** (purple cut), **right and fast** (teal cut; "fast" is the Daily's existing very-fast rule, ADR-0024), **missed** (a dark stone with a cross), **current** (a gold ring) and **not reached** (a faint ring).
- They replace the Daily's square grid. The shared text uses 🟣 right, 🔵 right and fast and ⚪ missed, so it matches the jewels; emoji stay out of the interface itself.
- The row is labelled once for screen readers ("Question 6 of 7. Four right, one missed so far.") and the result screen has a key in words.
- Up to 10 on one row; games of 15 or 20 use two rows.

### The plaque on Home
- It shows the first crew from `crew_list` (most urgent first): the holder's nickname, "Up for grabs" when the defense deadline has passed, or "This crown belongs to" over a blank line when there's no crew, no holder or the crown is off.
- **A nickname is never shown to anyone outside the crew,** in the page, its source or a link preview (ADR-0033).
- Tapping it opens that crew, or *Start a crew* with none.

### Avatars
- **Kept, smaller.** The picker, the 36 avatars, taken avatars locking and all player data stay. Game screens, standings and results show names only; the lobby keeps a small avatar beside each name, so friends still recognise each other while they join.
- Whether to drop them for good or replace them with engraved-style portraits is decided after Playtest 2, in its own ADR.

### Words
- **US spelling on screen** ("defense", "color"), even where the data says `defences`. Docs keep their spelling.
- Short, calm sentences; no exclamation marks in the interface. Copy we already have is restyled, not rewritten, unless a screen of the brief gives new words.
- Claim only what is true: no "the whole world plays".

### What it changes in designs we already have
- **ADR-0037 (§22):** the live crown becomes a small jewel by the leader's name (one crown per screen); the *Crown* reaction becomes another of our icons; teams lose their colour edges and keep names and icons; true or false uses the letters A and B. §22 is redrawn in the crown room before its screens are built.
- **Crews (§20) and TV (§21):** redrawn in the same language. The TV keeps its rule that nothing is smaller than 28 px at 1080p.

### Order of work
On the branch `redesign/crown-room`, one pull request per step, each with before and after screenshots and a preview link, and production only on the owner's yes:
1. Tokens and fonts; every existing screen still works, even half-finished.
2. Shared parts: button, link row, field, hairline list, jewel row and plaque.
3. Home.
4. The Daily: question, reveal, result and sharing.
5. The live room: question, reveal, standings and the crown moment.
6. The screens the brief leaves for us to design (host setup and lobby, join, standings and results, crews, TV, account and moving phones, solo setup, the information pages, the shared crown link, states, the link preview, the app icon), each shown to the owner as a screenshot before it's built.
7. Remove Unbounded, unused tokens and dead styles.

ADR-0037's engine and database work has no screens, so it goes ahead alongside; its screens wait for step 5.

## Consequences
- **Before step 1:** the owner confirms who made the three scene images and that we hold the rights to use them commercially (ADR-0010). If they were made with an AI image tool, its terms must allow commercial use, and the tool is recorded in `THIRD-PARTY-NOTICES.md`.
- **The design guide** is rewritten section by section as each step lands: §1 personality, §3 colour, §4 type, §7 answers, and every screen spec. `docs/design/mockups/` gets crown-room versions; the old mockups are kept until their screens are restyled.
- **The Daily's share text** changes from squares to jewels.
- **Speed:** each scene is about 75 KB, and only one loads per page, as the main image of the page. It must show within 2.5 seconds on a mid-range phone over 4G, with no layout shift when fonts load. Home's own JavaScript stays under 15 KB, and every page stays within its bundle budget.
- **Tests:** visual changes only, so the existing tests, type checks and lint must pass unchanged, apart from assertions on retired words or colours. The copy test still rejects the old brand.
- **Accessibility:** contrast as in the table; tap targets at least 48 px; works at 320 to 1440 px wide, at 200% text size, with a keyboard and with a screen reader.
- **Cost:** none. The fonts are free and served from our own site.

## Alternatives considered
- **Keep the neon look and add the crown scene to Home only:** two visual languages would make the product feel unfinished, and the jewels and the plaque only work if the whole game speaks the same way.
- **Keep the answer colours and shapes alongside the letters:** four colours and shapes break rules 2 to 4 (gold for action, purple for correct, no boxes), and the letter rows read clearly on their own, with "Correct" and "Your answer" in words at the reveal.
- **Drop the avatars now, as the brief allows:** they're part of the fun of joining for families and children, and taken avatars locking is a strength we protect. The decision waits for what Playtest 2 shows.
- **Keep Unbounded for the display font:** it belongs to the game-show look; Bodoni Moda carries the museum feel the design is built on.
