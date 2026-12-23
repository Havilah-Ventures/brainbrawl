# ADR-0035: TV and big-screen mode

- Status: Accepted
- Date: 2026-12-22
- Brings forward: TV mode from Phase D ([ADR-0023](0023-daily-first-strategy.md), [feature specs](../product/feature-specs.md)), as [ADR-0032](0032-build-complete-then-prove.md) decided.

## Context
A game night happens around one screen. On a laptop or a TV today, Quiz Crown is a phone-sized column in empty space. The review ranked TV mode first among the features that would make the game world class.

**Benchmarks, and how we beat them:**
- **Kahoot** and **Jackbox** are built around a shared screen.
- **Kahoot** puts the question only on the big screen. Our phones keep the question text by default, so anyone who can't see the TV, or uses a screen reader, can still play.
- **Jackbox** needs a paid game for each party pack. Ours is free and runs in any browser, with no app or console.

## Decision

### The big screen
- On the host's phone, **Show on a big screen** gives a link and a short pairing code for `/tv`. Open it on a laptop, a smart-TV browser, or a computer connected to a TV or projector.
- **What the screen shows:**
  - **Lobby:** the room code and a large QR code, with avatars arriving as players join.
  - **Question:** the question, the four answers with their shapes (hexagon, star, circle, diamond) and the timer.
  - **Reveal:** the right answer, the animated answer split, and the world's split when there is one.
  - **Standings.**
  - **Finale:** the podium sequence, or the steal scene in a crown match ([ADR-0033](0033-crews-and-the-traveling-crown.md)).
- **Sound** plays on the screen. Music and stings follow the room's sound style, and a mute control is always visible ([ADR-0028](0028-game-show-polish-and-sharing.md)). Phones go quiet by default when a screen is attached, so a room doesn't echo.
- **Layout:** full screen in any modern browser, laid out for 16:9 and readable from across a room.
  - Large type from the design tokens.
  - High contrast, and shapes as well as colour.
  - The reduced-motion path is kept.
- **Casting** (Chromecast, AirPlay) is a later bonus. Opening the link on the TV's own browser covers most homes.

### The phones
- With a screen attached, phones show the four answer buttons, large, with their shapes.
- The question text stays on the phone by default. The host can turn on **Buttons only** for the full show feel.
- Keys 1 to 4 still answer.
- Without a screen, nothing changes.

### Wide screens without TV mode
A host or player on a laptop gets a two-column layout: the question and answers on one side, standings and players on the other. No more phone column in empty space.

### Authority and security
- The screen is a **viewer**: it holds no seat, can't answer, and is never counted as a player.
- It reads the same room snapshot as everyone else, so it never sees an answer key before the round closes ([ADR-0004](0004-game-authority-boundary.md)).
- **Pairing:**
  - the screen shows a 4-digit code that the host types on their phone, or opens a one-time link the host's phone made;
  - the server then issues the screen a viewer token for that room only, which ends with the room;
  - a room has at most 2 screens, for example a TV and a projector.
- The screen uses one more realtime connection per room. That counts toward the load test of [ADR-0032](0032-build-complete-then-prove.md).

## Consequences
- **New route `/tv`** with its own bundle budget. It reuses the room's question, reveal and podium components at a large size.
- **Database:**
  - viewer tokens, with RLS;
  - a pairing function for the host;
  - a "screen attached" flag in the snapshot, so phones switch to buttons;
  - pgTAP tests show a viewer can't answer and can't read answer keys early.
- **The design guide** gets a TV section first, with a mockup, for approval: lobby, question, reveal, standings and finale at 1920 × 1080 and 1280 × 720.
- **End-to-end:** a host, two players and a screen play a full game, and the screen follows every phase.
- **Measured:**
  - `screen_paired`, with share of games played with a screen;
  - whether games with a screen rematch more.
- No cost: no casting SDK and no new service.

## Alternatives considered
- **The host's laptop as host and screen at once:** awkward. The host needs controls the room shouldn't see, such as Next and settings.
- **Question text only on the TV,** as Kahoot does: rejected as the default. It excludes players who can't see the screen well. The host can still choose it.
- **A native TV app:** native apps need their own ADR, and a browser covers the need for free.
