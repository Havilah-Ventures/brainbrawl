# ADR-0010: Visual identity and original assets

- Status: Accepted. The look (base, accents, glows), the answer colours and shapes, and the feedback colours are superseded by [ADR-0043](0043-the-crown-room.md).
- Date: 2026-12-17

## Context
The reference images in `docs/design/references/` come from other products and AI art, and several carry third-party watermarks. They show the feeling we want, a premium neon game show, but we cannot ship them or imitate their branding.

## Decision
- **All shipped assets are original**: created by us, generated under licences that allow commercial use, or properly licensed. Reference images are a private mood board only.
- **Design tokens** are the single source of visual truth and map into the Tailwind theme. That includes colour, type, spacing, radius, elevation/glow and motion durations and easings.
  - Base: deep navy / near-black. Accents: electric purple, cyan, orange/gold.
  - Answer colours are fixed: **A amber · B purple · C blue · D green**, and each answer also has a letter and a shape, so colour is never the only cue.
  - Feedback: correct = green glow, wrong = red, locked = neutral highlight.
- **Formats**:
  - SVG for icons, logo and avatar parts
  - AVIF/WebP with responsive sizes for backgrounds
  - Licensed or original audio, kept short and preloaded
- **Motion**: CSS and a React animation library in Phase 1; Rive is deferred to the polish phase. Reduced-motion settings are always respected.
- **An arena is a theme config**: tokens, background, sound set and effect presets. Phase 1 ships one, the **Nexus Arena**. Golden Dome, Cyber City, Cosmic Battlefield and Global Village come later as data, with no change to game code.
- **Approval gate**: a screen-by-screen design guide and mockups must be approved before Phase 1 UI work begins.

## Consequences
- No legal exposure from third-party art, and a distinctive brand.
- Some time is needed for asset creation and generation, kept consistent with one written style guide.

## Alternatives considered
- **Using reference images as placeholders in the app**: rejected; they tend to stay in.
- **Stock UI kit look**: rejected; the brief explicitly forbids a generic dashboard look.
