# ADR-0029: Quiz Crown everywhere

- Status: Accepted
- Date: 2026-12-21
- Supersedes: the "Kept as they are" list in [ADR-0022](0022-rename-to-quiz-crown.md) (the repo, package and project names). The rest of ADR-0022 stands.

## Context
ADR-0022 renamed the product but kept the old name inside the project: the repo, the local folder, the `@brainbrawl/*` packages, the Vercel and Supabase projects, the design-token prefix and the address `brainbrawl-psi.vercel.app`. The reasoning was that players never see them.

The trademark checks are clear and the rename is live. The owner decided to leave nothing of the old brand: an acquirer, a partner or a new contributor should meet one name everywhere. Doing it now, before the Daily launches and before there are many players, costs least.

## Decision
One name, Quiz Crown, everywhere it can change:
- **Address:** `https://quizcrown.vercel.app` is the public address (`NEXT_PUBLIC_SITE_URL`). The old address redirects there.
- **Projects:** the Vercel project, the GitHub repository (`Havilah-Ventures/quizcrown`) and the local folder (`C:\dev\quizcrown`) are named `quizcrown`. The local Supabase project id is `quizcrown`.
- **Code:**
  - packages are `@quizcrown/*`;
  - design tokens are `--qc-*`;
  - storage keys on the phone are `qc.*`;
  - the answer-shape ids are `qc-shape-*`.
- **Avatars:** they are "avatars" in copy, code and docs. The "Brawler" name goes with the old brand.
- **Docs:** every guide, plan, mockup and CLAUDE.md say Quiz Crown.

What keeps the old name, because it's a dated record or can't change:
- accepted ADRs, and their file names;
- the original inputs in `docs/product/source/`, and the Playtest 1 findings;
- applied migrations;
- git history;
- the hosted Supabase project's display name, until the owner renames it in the dashboard. Its reference id never changes.

## Consequences
- **Phones start fresh once.** A phone's sign-in and saved nickname belong to the address it was opened on. On the new address, a player enters a nickname again and can't resume a game that was in progress on the old one. Switch between playtest games.
- **Links keep working.** GitHub redirects the old repo URLs and Vercel follows the rename. The old site address redirects to the new one.
- **Contributors:**
  - update the git remote, or re-clone;
  - rename the local folder;
  - run `pnpm install`;
  - restart the local database under the new project id.
- **A guard:** a copy test fails on any user-facing text that says the old name or "brawl".
