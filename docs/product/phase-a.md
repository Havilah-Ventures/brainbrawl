# Phase A: fix and rebrand

The first phase of the Daily-first roadmap ([ADR-0023](../adr/0023-daily-first-strategy.md)), targeted at weeks 1–2.

**Gate:** a clean playtest on a phone (390 px) and on desktop, with every item below verified on both.

The bugs come from the product review of 20 December 2026 (a full 10-question, two-player game). Each fix ships as a small PR with a test that would have caught it.

## Bugs and polish

| # | Issue | Fix | Verified by |
|---|---|---|---|
| B1 | No `og:title`, `og:description` or `og:image`: an invite shared in a chat app shows a bare URL | Open Graph and Twitter tags site-wide. A **per-room preview image** ("Join my game · code ABC123") generated on the server, with no player data beyond the code. Later, per-Daily images ([ADR-0024](../adr/0024-daily-challenge.md)) | Unit test on the metadata; a manual check in WhatsApp, iMessage and Telegram. **Done** 2026-12-21: site-wide tags and image with the rename; each invite link (`/join/CODE`) now previews as "Join my game" with its code, drawn on the server from the code alone (`/og/invite/[code]`). Covered by `e2e/phase-a.spec.ts`; the manual check in chat apps follows the deploy |
| B2 | Award cards cut names off ("You (Tester2") and clip the top of the avatar | Names wrap, or end in an ellipsis inside a wider column; the avatar gets room | End-to-end check with a 16-character nickname at 390 px. **Done** 2026-12-21: the name wraps to two lines in a wider column and the avatar is no longer clipped; `e2e/phase-a.spec.ts` checks a 16-character name at 390 px |
| B3 | After question 1, the leaderboard shows a rank change (down 1) though nobody had a rank yet | No rank-change arrows until there is a previous rank | Engine or unit test: no movement on the first standings. **Done** 2026-12-21: a player has no previous rank until their first round has closed, late joiners included (engine tests) |
| B4 | An empty gap between leaderboard rows 1 and 2 | Fix the row layout or the animation spacing | Visual check at 2, 6 and 30 players. **Done** 2026-12-21: not reproduced after the B3 fix: the gap was the second row sliding up from its false "down 1" place. Checked at 2 players; 6 and 30 to recheck in the next playtest |
| B5 | With 2 players the podium shows 2nd place off-centre, with empty space | Centre the podium for 1–2 players | Visual check with 1 and 2 players. **Done** 2026-12-21: one or two places stand centred; `e2e/phase-a.spec.ts` checks the centre with 2 players |
| B6 | The feedback form pushes "I want a rematch!" below the fold on phones | **Rematch first.** Feedback becomes a one-tap rating under it, with the comment optional | End-to-end check: Rematch is visible without scrolling at 390 × 700. **Done** 2026-12-21: rematch and Share / Leave come right after your card; the rating sends on two taps, the comment is optional. `e2e/phase-a.spec.ts` checks 390 × 700 |
| B7 | Distractors too easy ("Automatic internet" for AI); Easy mode gave 9/10 to both players | The content audit ([ADR-0026](../adr/0026-content-standard.md)), then calibrated difficulty ([ADR-0025](../adr/0025-answer-stats-and-analytics.md)) | Audit report in the content PR |
| B8 | General Knowledge leaned regional: 2 of 10 questions on Nigeria and Africa | World-fair rebalance: region tags, a 2% cap per country in each category, a 1-in-10 cap per region in any mixed set, enforced by `seed:build` and the selector ([ADR-0026](../adr/0026-content-standard.md)) | Before and after regional counts in the content PR. **Done:** the rebalance (#39) is live; the rules landed 2026-12-22 (region tags in the schema, the 1-in-10 cap in the engine, the 2% and fill checks in `seed:build`). The reviewed tags followed: 110 of 1,294 live questions carry a country or region (US 14, GB 13, ZA and IN 8, NG 7), and 9 British and US questions moved to the opt-in packs `pack-gb` and `pack-us` to meet the 2% cap in History and Civics |
| B9 | No `apple-touch-icon` | Icons for home-screen installs on iOS and Android | Manual check on both. **Done** 2026-12-21 with the rename (180 px Apple icon, 192 and 512 px manifest icons, maskable) |
| B10 | "Quiz Crown" branding everywhere | Rename to Quiz Crown: UI, metadata, manifest, emails, preview images and docs ([ADR-0022](../adr/0022-rename-to-quiz-crown.md)), after the name checks pass | A test that no user-facing string says Quiz Crown. **Done** 2026-12-21: UI copy, metadata, manifest, favicon, Apple touch icon, site link preview, share card and docs. |

## Also in Phase A
- The opt-in mailing list ([ADR-0019](../adr/0019-tester-mailing-list.md)). **Step 1 built** 2026-12-21 (collect, send nothing): the Get news page at `/news`, linked from the home fine print, Privacy and the end screen; the `mailing_list` table, apart from play; sign-ups per source in `metrics.mailing_list_signups`; `/privacy` updated. The consent wording was updated after the rename, with the owner's approval: "Send me news about Quiz Crown: new features, the Daily and events. I can unsubscribe at any time." (`v1`). Step 2 (sending) waits for an owned domain and an approved provider.
- Analytics events ([ADR-0025](../adr/0025-answer-stats-and-analytics.md)), so Phase B starts with a baseline. **Done** 2026-12-21: the six room and game events, with language, country, mode and referral (`?via=` on invite links, the QR code and the share sheet); daily return rates, new players per game, reach and correct rate by difficulty, as views in the `metrics` schema; `/privacy` updated. See [the data model](../tech/04-data-model.md#analytics-events-adr-0025).
- **Every room recruits** ([ADR-0028](../adr/0028-game-show-polish-and-sharing.md)): the end screen offers guests "Host your own game". **Done** 2026-12-22: under the rematch vote, for guests only, in view at 390 × 700; the room it opens is recorded with referral `room`, and `metrics.rooms_recruited` counts them and their new hosts. Covered by `e2e/phase-a.spec.ts`.
- Feedback forms remind people to leave out personal details.

## Strengths to protect (no regressions)
- Joining with no sign-up; the fast pace (the reveal fires as soon as everyone has answered).
- The points breakdown and explanation; awards; avatars locking when taken.
- Keys 1–4 answer A–D.
- No console errors; every page within its JavaScript budget (`pnpm size`, [the budgets](../tech/02-tooling-and-ci.md#javascript-budget)). **Budget added** 2026-12-21: the home page fell from 246 to 145 KB on first load (its own code from 112 to 11 KB), Join from 260 to 192 KB, Host from 263 to 195 KB and Get news from 257 to 158 KB, by loading Supabase and the snapshot code only when needed.
