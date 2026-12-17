# ADR-0011: Operating cost policy

- Status: Accepted
- Date: 2026-12-17

## Context
The total monthly budget for AI and tooling is **$40, including Claude Pro**. Prototype infrastructure must fit inside it, and recurring costs must not creep in unnoticed.

## Decision

| Service | Policy | Approx. cost |
|---|---|---|
| Claude Pro (Claude Code) | Primary development tool | ~$20 |
| Cursor | Cancelled | $0 |
| OpenAI API | Prepaid credits, hard spend limit, **auto-recharge off**, ≤ $10/month; usage reviewed weekly during Phase 2 | ≤ $10 |
| Supabase | Free tier | $0 |
| Vercel | Hobby tier | $0 |
| Sentry | Free tier | $0 |
| PostHog | Deferred | $0 |
| Domain | When ready to share publicly | ~$10–25/year |
| Reserve | Unallocated | ~$5–10 |

Rules:
- **No new paid service, plan upgrade or usage-billed feature without explicit approval.** Claude Code must ask first.
- AI is never used during gameplay ([ADR-0007](0007-ai-question-pipeline.md)).
- Re-check free-tier limits and terms before any public launch.

## Known future cost triggers
- **Vercel Hobby is for personal, non-commercial use.** Any monetization requires Vercel Pro (~$20/month per seat) or another host. Re-check the terms at that point.
- **Supabase Free pauses inactive projects** and has realtime connection and message limits. Load-test against the published limits before any large event.
- Growth past free tiers will need a revised budget ADR.

## Consequences
- Some conveniences (analytics, feature flags, paid monitoring) wait.
- Every cost-bearing change is visible and deliberate.
