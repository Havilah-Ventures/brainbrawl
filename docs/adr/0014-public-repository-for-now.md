# ADR-0014: Public repository during early development

- Status: Accepted
- Date: 2026-12-17
- Supersedes: the "Private GitHub repository" line of [ADR-0013](0013-quality-gates-and-observability.md). The rest of ADR-0013 stands.

## Context
ADR-0013 assumed a private repository. The repository `Havilah-Ventures/brainbrawl` is public, and the organisation is on GitHub Free. On that plan, visibility changes what is available:

- Public repos get branch rulesets, secret scanning with push protection and unlimited standard GitHub Actions minutes at no cost. Private repos on GitHub Free get none of the first two and 2,000 Actions minutes a month.
- Testing deployments on Vercel Hobby from a private organisation repository is restricted. Working through that is a cost question ([ADR-0011](0011-cost-policy.md)).

## Decision
- The repository **stays public for now**. The owner may make it private later; that change needs no new ADR, only an update to this one's status.
- Because it is public, the free protections are used: a ruleset on `main` (pull request required, CI must pass, no force-push or deletion) and secret scanning with push protection. Both are turned on in Phase 0.
- Nothing secret is ever committed, whatever the visibility (CLAUDE.md). The repo's rules are written so that it would be safe to open at any time.
- The README states that no licence has been granted: all rights are reserved, including the BrainBrawl name, logo and artwork.

## Consequences
- Strategy, ADRs and design are readable by anyone with the link. Competitors could read them; that is accepted for now.
- `.gitignore` already keeps third-party reference images out ([ADR-0010](0010-visual-identity-and-assets.md)); this matters more on a public repo.
- The release flow deploys through the Vercel CLI from GitHub Actions ([technical plan](../tech/03-environments-and-secrets.md#release-flow)), which is meant to work whatever the visibility. That is verified at the first deploy, before any switch to private.

## Alternatives considered
- **Private now.** Rejected for the moment: no enforced protection on `main` or push protection on the free plan, and a harder path to Vercel testing.
- **Paid GitHub plan.** Not needed yet, and outside the budget without approval ([ADR-0011](0011-cost-policy.md)).
