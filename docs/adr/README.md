# Architecture Decision Records

Each significant decision is recorded as a short, numbered ADR. ADRs are never edited after acceptance, except to change their status. To change a decision, write a new ADR that **supersedes** the old one.

Statuses: `Proposed` · `Accepted` · `Superseded by ADR-XXXX` · `Deprecated`

| # | Title | Status |
|---|---|---|
| [0001](0001-record-architecture-decisions.md) | Record architecture decisions | Accepted |
| [0002](0002-monorepo-lean-packages.md) | Monorepo with a lean initial package set | Accepted |
| [0003](0003-technology-stack.md) | Technology stack | Accepted |
| [0004](0004-game-authority-boundary.md) | Game authority: engine, database and realtime boundary | Accepted |
| [0005](0005-scoring-ruleset.md) | Scoring ruleset `classic@v1` | Accepted |
| [0006](0006-guest-identity.md) | Guest identity via Supabase anonymous sign-in | Accepted |
| [0007](0007-ai-question-pipeline.md) | OpenAI question pipeline | Accepted |
| [0008](0008-avatar-model.md) | Avatar data model and phasing | Accepted |
| [0009](0009-children-and-privacy.md) | Children, privacy and safety | Accepted |
| [0010](0010-visual-identity-and-assets.md) | Visual identity and original assets | Accepted |
| [0011](0011-cost-policy.md) | Operating cost policy | Accepted |
| [0012](0012-defer-dedicated-room-server.md) | Defer a dedicated room server | Accepted |
| [0013](0013-quality-gates-and-observability.md) | Quality gates and observability | Accepted (visibility line superseded by 0014) |
| [0014](0014-public-repository-for-now.md) | Public repository during early development | Accepted |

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
