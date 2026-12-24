# ADR-0022: Rename to Quiz Crown

- Status: Accepted. The kept-names list is superseded by [ADR-0029](0029-quiz-crown-everywhere.md); the fonts and the logo's wordmark by [ADR-0043](0043-the-crown-room.md).
- Date: 2026-12-21
- Changes: the product name and voice in [`docs/strategy.md`](../strategy.md) and the design guide. The lockup in [ADR-0010](0010-visual-identity-and-assets.md) (BRAIN in white, BRAWL in gold) gets a new crown mark. Everything else in ADR-0010 stands: original assets only.

## Context
BrainBrawl is already used by another product, so it can't be our brand. The name also says *fighting*. Our bet is *curiosity plus competition*: a game people return to because they want to know more and want to win.

We tested classic names against existing games. Trivia Royale, Quiz Royale, Trivia Rush, Trivia King, Trivia Champ, Know It All and Quizzard are all taken by trivia apps or games. **Quiz Crown** was free of any game with that exact name in our searches on 2026-12-20:
- it's two words everyone knows, in most languages;
- it says what the product is;
- the crown is the logo, the prize and the verb ("who takes the crown tonight?").

`quizcrown.gg` was free; `quizcrown.com` is taken.

## Decision

### The name
- **Quiz Crown**: two words, both capitalised, in all running text. Never "QuizCrown", "Quizcrown" or "QUIZ CROWN". The wordmark may be styled.
- **Tagline:** "Know more. Win the crown." "Win the crown." is the short form for tight spaces.
- **Voice:** warm, quick, a little playful, never mocking. A wrong answer is "Not this time", never "Wrong!" in red capitals. Plain words that translate well, no slang. The "Beat Your People" tagline and fighting words ("brawl", "smash") are retired.

### Before anything is bought or announced (owner tasks, in order)
1. **Trademark searches** in the US (USPTO), EU (EUIPO) and worldwide (WIPO Global Brand Database), in the classes for games and online entertainment (9 and 41).
2. **App Store and Google Play** search for the same or a confusingly similar name.
3. **Social handles** on the main platforms.
4. **A language check:** how the name sounds and what it means in the 10 largest target languages.
5. **Then the domain.** `quizcrown.gg`, plus a `.com` variant such as `playquizcrown.com` if free. Both are paid, so they need approval first ([ADR-0011](0011-cost-policy.md)).

If a check fails, the backups are Quizmaster and Brain Battle. Both are weaker: Quizmaster is a common phrase and hard to protect.

### What gets renamed, and when
- **At once, in code** (Phase 0, after the checks pass): every user-facing string, page titles, metadata, the web app manifest, icons, Open Graph images, the privacy page, emails and docs.
- **Kept until there's a reason:**
  - the `@brainbrawl/*` package names, the repo name and the Supabase project name. Players never see them, and renaming them is churn with risk;
  - old URLs: the Vercel address keeps working and later redirects to the new domain.
- **The logo:** a gold crown with a purple gem, drawn by us as original SVG ([ADR-0010](0010-visual-identity-and-assets.md)), with an Unbounded wordmark. It must read at 16 px (favicon) and on a phone home screen.

### Colours and type
- **The design tokens in `docs/design/tokens.json` stay the source of truth.** The colour table in the change-of-plan notes was sampled by eye from the live site and doesn't match our tokens exactly (for example, gold `#FBBF24` there and `#FFC53D` here). We keep ours: they're checked for contrast by `pnpm design:check`.
- Fonts stay Unbounded (display) and Inter (body).
- **No emoji in the interface.** Icons are our own inline SVG.

### Avatars
- The 36 illustrated avatars stay. Whether "Brawlers" are renamed (for example "Crowners") or simply called avatars is the owner's call. Until it's decided, the interface says "avatar" wherever it now says "Brawler".

## Consequences
- The CLAUDE.md, strategy, design guide, How to play, privacy page and every ADR that names the product get a one-line note or edit. Accepted ADRs keep their history, with "BrainBrawl" left as it was written.
- The mailing list consent ([ADR-0019](0019-tester-mailing-list.md)) already covers "its new name", so testers can be told.
- Moving to a custom domain changes the site address. The anonymous ids that phones hold are tied to the domain, so players lose their in-progress state once. Before the Daily launches this costs nothing; after it, streaks would be lost. **Move the domain before the Daily launches.**

## Alternatives considered
- **Knowdown, FactFray, Hunchy, Curiq, SmartyClash**: free domains, but the owner preferred a classic, instantly understood name.
- **Keep BrainBrawl**: rejected; the name is taken.
- **Rename the packages and repo too**: rejected for now. It's internal churn with no player benefit; revisit if the company spins out.
