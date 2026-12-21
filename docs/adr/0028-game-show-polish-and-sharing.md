# ADR-0028: Game-show polish, share images, and every room recruits

- Status: Accepted
- Date: 2026-12-21
- Builds on:
  - the sound styles already shipped (classic, arcade, soft);
  - [ADR-0010](0010-visual-identity-and-assets.md): original assets;
  - [ADR-0023](0023-daily-first-strategy.md): pillars 2 and 5.

## Context
Pillar 5 is **crown-worthy polish**: it should feel like a premium game show, not a web form. The review found the drama missing:
- the reveal is a plain switch;
- the winner appears with no build-up;
- after the podium, the last thing on screen is a form.

It also found the cheapest growth win missing. A game ends with ten excited people holding phones, and nothing asks them to host their own game or play today's Daily.

**Benchmarks:**
- **Jackbox** times every reveal like television.
- **Kahoot**'s podium music is famous.
- **Wordle** spread through one shareable artefact.

We need all three moments, done better, and without excluding anyone who plays silently or has motion turned off.

## Decision

### Drama in every round
- **Music beds** under the lobby and the questions, and a **drumroll or sting before each reveal**. They follow the room's sound style. Original, generated audio only, [ADR-0010](0010-visual-identity-and-assets.md).
- **Vibration on lock-in**, where the phone supports it (`navigator.vibrate`), short and once.
- **An animated answer split** on the reveal: bars grow to each option's share. With world stats, the same bars show the world ([ADR-0025](0025-answer-stats-and-analytics.md)).
- **The winner is revealed last:** the podium shows third, then second, then first, with confetti on the crown.
- **Never the only signal:** every sound and vibration has a visual equivalent. A **mute control is always visible**. With `prefers-reduced-motion`, motion is replaced by simple fades: no confetti burst, no bar growth.
- **Budget:** music loads after the first screen is interactive, and only when sound is on. Phones on slow networks are never kept waiting for audio.

### Share images
- A **results image** made for WhatsApp Status and Instagram Story (9:16), plus a square version:
  - the player's avatar, place, score and the room's top three by nickname;
  - for the Daily, the grid and the streak;
  - the Quiz Crown mark and the link.
- Generated on the phone from our own components. No player data is sent anywhere to make it, and nicknames appear only on the image the player chooses to share.
- Uses the phone's share sheet (Web Share API), falling back to a download.
- Never shows the questions or answers of a Daily before that day is over everywhere.

### Every room recruits
- The end screen shows **Rematch** first. Under it, for guests, **Host your own game** and **Play today's Daily** (once the Daily exists). Feedback becomes a one-tap rating below those ([Phase A](../product/phase-a.md) B6).
- **Invite rewards,** once streaks exist: bringing a new player earns a streak freeze or a cosmetic unlock. **Never cash.**
- Shared invite links carry a per-room preview image (Phase A, B1).
- Referral source is recorded on the analytics events, so we can measure new players per game ([ADR-0025](0025-answer-stats-and-analytics.md)).

## Consequences
- Design guide sections for reveal timing, the podium sequence, share-image layouts and the end screen, approved before code.
- Sound recipes extend the existing sound module. Tests cover mute, the reduced-motion paths and the share fallback.
- End-to-end test: the end screen at 390 × 700 shows Rematch without scrolling, and guests see Host your own game.
- No cost: no audio licences, no image service, no new provider.

## Alternatives considered
- **Licensed music:** recognisable, but costly, region-restricted and against [ADR-0010](0010-visual-identity-and-assets.md).
- **Server-rendered share images:** consistent, but sends nicknames to the server for a picture, and costs compute. Rendering on the phone keeps data local.
- **Cash or gift-card invite rewards:** rejected. It invites fraud and breaks the "never cash" rule ([ADR-0023](0023-daily-first-strategy.md)).
