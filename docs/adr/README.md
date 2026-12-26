# Architecture Decision Records

Each significant decision is recorded as a short, numbered ADR. ADRs are never edited after acceptance, except to change their status. To change a decision, write a new ADR that **supersedes** the old one.

Statuses: `Proposed` · `Accepted` · `Superseded by ADR-XXXX` · `Deprecated`

| # | Title | Status |
|---|---|---|
| [0001](0001-record-architecture-decisions.md) | Record architecture decisions | Accepted |
| [0002](0002-monorepo-lean-packages.md) | Monorepo with a lean initial package set | Accepted |
| [0003](0003-technology-stack.md) | Technology stack | Accepted |
| [0004](0004-game-authority-boundary.md) | Game authority: engine, database and realtime boundary | Accepted |
| [0005](0005-scoring-ruleset.md) | Scoring ruleset `classic@v1` | Accepted; `classic@v2` pace added by 0034, new rounds by 0037 |
| [0006](0006-guest-identity.md) | Guest identity via Supabase anonymous sign-in | Accepted (for hosts, partly superseded by 0015) |
| [0007](0007-ai-question-pipeline.md) | OpenAI question pipeline | Accepted; AI drafts for hosts added by 0038 |
| [0008](0008-avatar-model.md) | Avatar data model and phasing | Accepted |
| [0009](0009-children-and-privacy.md) | Children, privacy and safety | Accepted (for hosts, partly superseded by 0015) |
| [0010](0010-visual-identity-and-assets.md) | Visual identity and original assets | Accepted; the look, answer colours and shapes superseded by 0043 |
| [0011](0011-cost-policy.md) | Operating cost policy | Accepted |
| [0012](0012-defer-dedicated-room-server.md) | Defer a dedicated room server | Accepted |
| [0013](0013-quality-gates-and-observability.md) | Quality gates and observability | Accepted (visibility line superseded by 0014) |
| [0014](0014-public-repository-for-now.md) | Public repository during early development | Accepted |
| [0015](0015-host-accounts.md) | Host accounts from age 13; players stay guests | Accepted; account needed only for crews, quizzes and the pass, and Google sign-in, by 0036 |
| [0016](0016-school-subject-categories.md) | Maths and Words categories for school subjects | Accepted |
| [0017](0017-faith-civics-tech-categories.md) | Faith & Beliefs, Civics & World, and Tech & Innovation categories | Accepted |
| [0018](0018-larger-rooms-and-more-brawlers.md) | Rooms of up to 30 players, and 36 avatars | Accepted |
| [0019](0019-tester-mailing-list.md) | An opt-in mailing list for adults, kept apart from play | Accepted |
| [0020](0020-solo-mode.md) | Solo mode | Superseded by [0024](0024-daily-challenge.md) |
| [0021](0021-crews.md) | Crews: groups that keep their scores between games | Superseded by [0033](0033-crews-and-the-traveling-crown.md) |
| [0022](0022-rename-to-quiz-crown.md) | Rename to Quiz Crown | Accepted; its kept-names list superseded by 0029, its fonts by 0043 |
| [0023](0023-daily-first-strategy.md) | Daily-first strategy: a habit, a party, and curiosity | Accepted; roadmap and gates superseded by 0032 |
| [0024](0024-daily-challenge.md) | The Daily challenge | Accepted; solo play added beside it by 0031 |
| [0025](0025-answer-stats-and-analytics.md) | World answer stats, calibrated difficulty and analytics | Accepted; where reports are shown superseded by 0030 |
| [0026](0026-content-standard.md) | The content standard | Accepted |
| [0027](0027-translation-layer.md) | A translation layer from now on | Accepted |
| [0028](0028-game-show-polish-and-sharing.md) | Game-show polish, share images, and every room recruits | Accepted |
| [0029](0029-quiz-crown-everywhere.md) | Quiz Crown everywhere: repo, address, packages, tokens | Accepted |
| [0030](0030-reports-after-the-game.md) | Question reports after the game, not on the reveal | Accepted |
| [0031](0031-solo-play.md) | Solo play beside the Daily | Accepted |
| [0032](0032-build-complete-then-prove.md) | Build the complete game, prove it with testers, then move | Accepted |
| [0033](0033-crews-and-the-traveling-crown.md) | Crews and the traveling crown | Accepted |
| [0034](0034-faster-pace-and-launch-basics.md) | A faster pace, a spoiler-free ending, and launch basics | Accepted; the Daily category rule narrowed to mixes by 0041 |
| [0035](0035-tv-mode.md) | TV and big-screen mode | Accepted |
| [0036](0036-host-sign-in-and-moving-phones.md) | Sign-in for hosts who want it, and a code to move to a new phone | Accepted |
| [0037](0037-rounds-teams-and-reactions.md) | New rounds, team play, reactions and more awards | Accepted |
| [0038](0038-host-made-quizzes.md) | Host-made quizzes | Accepted |
| [0039](0039-host-pass.md) | The host pass, built now and switched on later | Accepted |
| [0040](0040-moving-to-aws.md) | Moving the backend to AWS, when and how | Accepted as a plan; the move is confirmed by a later ADR |
| [0041](0041-one-category-rule-for-mixes.md) | One question per category applies to classic mixes, not themed Dailies | Accepted |
| [0042](0042-crowns-on-for-every-crew.md) | The crown is on for every crew | Accepted |
| [0043](0043-the-crown-room.md) | The crown room: the redesign of the whole app | Accepted |
| [0044](0044-host-chosen-scenes.md) | Host-chosen scenes, each with its own music | Accepted |

## Template

```markdown
# ADR-XXXX: Title

- Status: Proposed
- Date: YYYY-MM-DD

## Context
What problem or force makes a decision necessary?

## Decision
What we will do.

## Consequences
What becomes easier, harder, or must be done as a result.

## Alternatives considered
Options rejected, and why.
```
