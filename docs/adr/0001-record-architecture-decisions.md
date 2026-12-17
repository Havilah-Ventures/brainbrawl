# ADR-0001: Record architecture decisions

- Status: Accepted
- Date: 2026-12-17

## Context
BrainBrawl is meant to grow from a prototype into a long-lived product. Much of the code will be written with AI assistance. Without a written record, decisions get re-argued or silently reversed, and later contributors (human or AI) can't tell which constraints were deliberate.

## Decision
Record every significant architectural, product-scope or policy decision as a numbered ADR in `docs/adr/`, using the template in the README. Accepted ADRs are immutable; changes are made by superseding ADRs. `docs/strategy.md` summarizes and links them.

## Consequences
- Decisions are reviewable in PRs alongside code.
- Claude Code is instructed (via `CLAUDE.md`) to follow accepted ADRs and to propose a new ADR rather than drift from one.
- There is a small writing overhead for each major decision.

## Alternatives considered
- **Decisions only in chat or PR descriptions**: rejected; they are hard to find and easy to lose.
- **One large design document**: rejected; it is hard to see when and why each decision changed.
