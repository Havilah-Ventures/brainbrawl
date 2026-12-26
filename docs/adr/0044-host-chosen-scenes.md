# ADR-0044: Host-chosen scenes, each with its own music

- Status: Accepted
- Date: 2026-12-25
- Builds on: [ADR-0010](0010-visual-identity-and-assets.md)'s "an arena is a theme config" (tokens, background, sound set), brought back in the crown room's look; [ADR-0028](0028-game-show-polish-and-sharing.md)'s music beds ("original, generated audio only"); [ADR-0043](0043-the-crown-room.md)'s scene and its rules.
- Adds to [ADR-0032](0032-build-complete-then-prove.md): a step, behind its own switch, `SCENES`.
- Note, 2026-12-25 (owner's choice, in PR 2): behind the lobby, the round intro and the podium a scene shows its room without the crown; the crown on its stand, in that room, keeps the crown moment. See *Who chooses, and where it shows*.

## Context
Testers want a party to feel like their own. Today every room looks the same, and the room is silent apart from the game's sound effects. The owner asked for "backgrounds a host can choose, to make it more fun", and chose both a different setting and music.

**How others do it:**
- **Kahoot**'s lobby music is one of the best-known things about it. It sets the mood before the first question. But it is one track for everyone, and the look never changes.
- **Jackbox** gives each game its own world, with its own music and host. The host can't choose; the world comes with the game.
- **Among Us** and **Fall Guys** sell maps and cosmetics; players choose where to play.

**How ours beats them:** the host picks the room, as you'd pick music for a dinner party. Each scene changes the place around the crown and brings its own music. On a TV it fills the wall. It costs the host nothing, never changes the game, and still feels like Quiz Crown, because the crown, the cushion, the stand and the plaque are in every scene.

Pillars: **Instant party** and **Crown-worthy polish** ([ADR-0023](0023-daily-first-strategy.md)).

## Decision

### What a scene is
- **A scene is data:** an id, two images, a music recipe and a name (`scene.<id>.name`, through `t()`). Adding one later changes no game code (ADR-0010).
- **The crown stays.** Every scene shows the same crown, cushion, marble stand and brass plaque, in the same place and at the same size as the crown room's images. Only the room around them changes. So the plaque's live HTML name keeps its place, and every rule of ADR-0043 holds: one crown per screen, one gold button, purple only for correct, no cards.
- **Four scenes at launch:** the Crown Room (the default, already made), the Library, the Observatory and the Night Garden. Briefs are below. None shows a country, flag, landmark, person, brand or text, so every scene fits every player in the world.

### Who chooses, and where it shows
- **The host chooses** with a new *Scene* setting in the room settings, after *Pace*, and can change it in the lobby. A crew's own game and a solo game can choose too. The default is the Crown Room.
- **It's a room setting:** `scene` in the room's settings (contracts, Zod-validated, one of the known ids). Unknown or missing means the Crown Room. The engine ignores it: a scene never affects questions, timing or points.
- **It shows wherever a room shows the scene:** the lobby, the round intro, the crown moment and the podium, on every phone in the room and on a paired TV ([ADR-0035](0035-tv-mode.md)). Question and reveal screens stay plain, as today. Home and the Daily keep the Crown Room.
- **The room behind the words, the crown at its moment** (note, 2026-12-25). Behind the lobby, the round intro and the podium, a scene shows its room alone, under a veil, because the crown behind text made the scenes look alike on a phone and sat under the player list. The crown on its stand, with the holder's name on the plaque, appears in the chosen room at the crown moment. Each scene therefore has three pictures: the room at phone and desk size, and the crown in the room.

### Music
- **Each scene has its own theme, synthesised in the browser with the Web Audio API**, like the sound effects today. It's original by construction (ADR-0010), adds no audio files and costs nothing. The recipes, in short:
  - Crown Room: slow string-like pads and a harp arpeggio;
  - Library: soft piano-like notes over a warm low drone;
  - Observatory: bell tones and airy pads, slow and wide;
  - Night Garden: plucked notes, a gentle marimba line, quiet night texture.
- **When it plays:** the lobby and the round intro at full music volume; under questions it drops low; it pauses for the reveal sting and returns after; the podium gets its own short swell. It loops quietly and never speeds up the game.
- **Where it plays:** on the host's phone, and on the TV when one is paired (the TV then plays it, and the host's phone goes quiet, as sound does today). On players' phones music is **off by default**: thirty phones playing music in one room is noise. Any player can turn it on for themselves.
- **Controls:** *Music* is its own switch, next to the existing sound switch and its styles (classic, arcade, soft), and is remembered per phone (`qc.music`). The mute control stays visible. Music never carries information: every cue has a visual equivalent (ADR-0028).

### Speed and accessibility
- Only the chosen scene's images load, after the screen is interactive, through `next/image`, sized and compressed as the crown room's (about 80 KB each). The music code loads only when music is switched on. Every page stays within its `pnpm size` budget.
- Each scene's images are dark and quiet behind text; `pnpm design:check` gains each scene's text pairs, sampled from the images where text sits.
- With `prefers-reduced-motion`, scenes are still pictures (they are anyway: nothing in a scene moves).

### Money and fairness
- **All four scenes are free.** Scenes never buy points, answers, time or rank ([ADR-0023](0023-daily-first-strategy.md)). Whether later scenes join the host pass ([ADR-0039](0039-host-pass.md)) as cosmetics is a separate decision, made in that ADR, never by default.

### Measured
- The existing `room_created` and `game_started` events gain a `scene` property, and `music_toggled` records the switch (on or off, and whether a TV is paired). No new personal data ([ADR-0025](0025-answer-stats-and-analytics.md)). The question it answers: do rooms with a chosen scene or music play more games per room, and do they rematch more?

### Build order
In three PRs, behind `SCENES`:
1. **Settings and the picker:** the `scene` setting in contracts, the *Scene* setting, the Crown Room only, the analytics property. Tests and e2e.
2. **The three new scenes:** their images (made by the owner from the briefs below, approved before use), placed in the lobby, round intro, crown moment, podium and TV. Screenshots for approval.
3. **Music:** the four recipes, the *Music* switch, the TV and host rules above. Unit tests for the music state (on, off, ducking, pausing), and an e2e check that players' phones are silent by default.

The owner places this step in the ADR-0032 order; the suggestion is right after the current step, before host-made quizzes.

## Consequences
- A party gets a mood, and the host a small choice that makes the room theirs, at no cost to speed or fairness.
- Two images per scene to make and keep consistent with the stand's position; the brief makes that a hard rule.
- Synthesised music is limited in texture compared with recorded music; the recipes must be tuned by ear, and the owner approves each before it ships.
- The design guide gains a section for scenes and music, and `/privacy` needs no change (no new data).

## Alternatives considered
- **Recorded music files:** richer sound, but each track must be original or licensed, adds 1–3 MB to download, and an AI music tool may need a paid plan (ADR-0011). Kept as an option for later if synthesised themes fall short, with the owner's approval of any cost.
- **Licensed songs:** recognisable, but costly, region-restricted and against ADR-0010 (as in ADR-0028).
- **Backgrounds without the crown:** more variety, but it breaks the crown room's one idea, the crown everyone plays for, and the plaque would need a new place per scene. (Partly taken up by the 2026-12-25 note: the room alone sits behind the words, and the crown keeps its moment and its plaque.)
- **Players each choosing their own scene:** fun alone, but a room would no longer share one mood, and a TV couldn't follow everyone. Solo players get it anyway, as the host of their own room.
- **Music on every phone:** a room of phones playing out of step is noise; the host's phone or the TV is enough.

## Scene briefs

For each scene make two images, exactly like the crown room's: `scene-phone.webp` 780 × 1160 and `scene-desk.webp` 1800 × 1125. The plaque image stays the crown room's. Keep the crown room's images open beside the new ones while making them.

**Rules for every scene:**
1. The crown, the velvet cushion, the marble stand and the brass plaque are the same objects, in the same position, at the same size and from the same camera angle as the crown room's images. The plaque stays blank: names are added by the app.
2. Only the room around the stand changes: walls, light, objects in the background.
3. Dark and quiet, low-key light, so cream text stays readable over it. Most of the frame is in shadow; the stand is the brightest thing.
4. No people, faces, animals, text, numbers, letters, logos, flags, maps of a country, landmarks or religious symbols.
5. Gold, cream, deep purple and dark wood or stone, as in the crown room. Nothing neon.
6. Made with a tool whose terms allow commercial use; record it in `THIRD-PARTY-NOTICES.md` as for the crown room.

**The Library.** A private library at night. Tall dark-wood shelves of old leather-bound books fill the walls behind the stand, too far and too soft to read any spine. A rolling ladder leans on one shelf. A single brass reading lamp with a green glass shade glows on the left; a plain globe with no visible country names sits in the shadows on the right. Warm amber light on the stand, deep brown shadows everywhere else.

**The Observatory.** A round stone room under a dome. The dome's slit is open to a clear night sky full of soft stars, deep blue fading to violet. A large brass telescope on a wooden mount points up through the slit, behind and to one side of the stand. A few brass instruments (an orrery, a sextant) rest on a shelf in shadow. Cool moonlight from above, with a warm glow on the stand.

**The Night Garden.** A stone terrace in a formal garden at night. Clipped dark hedges and a low stone balustrade behind the stand; beyond them, tall trees and a moonlit sky. Paper lanterns hang along a line on one side, glowing softly gold. A small stone fountain, still water, in the background. Cool blue-green night with the warm lantern light picking out the stand.
