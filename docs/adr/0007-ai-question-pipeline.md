# ADR-0007: OpenAI question pipeline

- Status: Accepted (implementation in Phase 2; the question schema applies from Phase 1); AI drafts for hosts in the quiz maker, off until approved, added by [ADR-0038](0038-host-made-quizzes.md)
- Date: 2026-12-17

## Context
Fresh, personalized question packs are a core differentiator. Models can produce plausible but false facts, and a second model can confidently "verify" them. AI calls during play would add latency and unpredictable cost.

## Decision

### Principles
- **OpenAI** is the provider, behind a thin adapter interface in `packages/ai` (which keeps switching providers cheap).
- AI is **never called during live gameplay**. Games draw only from the approved bank.
- **Human approval is mandatory** before any question goes live. Revisit only once measured accuracy justifies it.

### Pipeline (offline, admin-triggered)
1. **Generate**: Responses API with **Structured Outputs** (strict JSON schema derived from the `contracts` question schema). Use the Batch API for bulk runs, *if* official pricing confirms the saving at implementation time.
2. **Grounded verification**: a separate verifier call uses **web search** to find real evidence. It must return a source URL **and the exact supporting quote**. If no quote is found, the question is rejected or flagged. The verifier also checks that exactly one option is correct, that the distractors are plausible but wrong, that the question is unambiguous, the age rating, and how well the facts will hold over time.
3. **Dedupe**: exact match on normalized text, plus embedding similarity (pgvector) to flag near-duplicates for review. Similarity is a signal, not proof.
4. **Moderate**: `omni-moderation` (free) on the question text.
5. **Human review**: an admin screen shows the question, options, explanation, source and quote side by side. The reviewer approves, edits or rejects, and adds notes.
6. **Publish**: approved questions go into packs; rotation avoids repeats for the same group.
7. **Learn**: real play data (percent correct, mean `t`) calibrates difficulty empirically and replaces the model's guess.

### Question record (applies to curated Phase 1 questions too)
`id, text, options[4], correct_index, explanation, source_url, source_quote, category, difficulty_declared, difficulty_observed, age_rating, locale, tags, generation_model, prompt_version, verifier_model, verification_status, confidence, reviewer_id, reviewer_notes, status (draft | approved | retired), created_at, approved_at`

### Operations
- Prompts are versioned files in the repo. A golden evaluation set is scored whenever prompts or models change.
- Model ids are pinned in config and chosen by **benchmark on our evaluation set** in Phase 2. They are not chosen now; the published lineup and prices vary by source.
- Cost is logged per generation job. The OpenAI hard spend limit is set and auto-recharge stays off ([ADR-0011](0011-cost-policy.md)).
- Calls use retries with backoff and an idempotency key per job.

## Consequences
- A trustworthy, auditable question bank, with a reviewable source behind every fact.
- Human review is the throughput bottleneck. That's acceptable at our scale.
- The Phase 1 curated bank uses the same schema, sources included, so no migration is needed later.

## Alternatives considered
- **Model-only verification**: rejected, because models confirm their own wrong facts.
- **Live generation per game**: rejected for latency, cost and safety.
- **Storing a source without a quote**: rejected, because model-supplied URLs can be fabricated or irrelevant.
