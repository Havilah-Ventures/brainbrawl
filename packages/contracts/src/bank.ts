import { z } from 'zod';
import {
  AgeRating,
  type CategoryId,
  Difficulty,
  QUESTION_REF_PREFIX,
  QuestionRef,
} from './question.ts';
import { Regions } from './regions.ts';

// The question bank's file format, for `pnpm seed:build` (docs/tech/04#question-bank-files). Its
// own entry point (`@quizcrown/contracts/bank`), so the region table stays out of phone bundles.

const option = z.string().trim().min(1).max(60);
const sameText = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * One curated question as written in `supabase/seed/questions/{category}.json` (docs/tech/04).
 * Limits match the `questions` table, so a file that passes here also loads.
 */
export const SeedQuestion = z.strictObject({
  ref: QuestionRef,
  text: z.string().trim().min(10).max(140),
  options: z
    .tuple([option, option, option, option])
    .refine((opts) => opts.every((o, i) => opts.findIndex((p) => sameText(o, p)) === i), {
      error: 'The four options must all be different',
    }),
  correct: z.int().min(0).max(3),
  explanation: z.string().trim().min(1).max(200),
  source: z.strictObject({
    url: z.url({ protocol: /^https$/ }),
    quote: z.string().trim().min(1),
  }),
  difficulty: Difficulty,
  ageRating: AgeRating,
  /** `["global"]`, or the countries and regions it needs knowledge of (ADR-0026). */
  regions: Regions,
  tags: z.array(z.string().regex(/^[a-z0-9-]{1,24}$/)).default([]),
  /** Questions are retired, never deleted, so past games can still be replayed. */
  status: z.enum(['approved', 'retired']).default('approved'),
});
export type SeedQuestion = z.infer<typeof SeedQuestion>;

/** A whole category file: every ref unique and carrying the category's prefix. */
export const seedQuestionFile = (category: CategoryId) =>
  z
    .array(SeedQuestion)
    .min(1)
    .superRefine((questions, ctx) => {
      const prefix = `${QUESTION_REF_PREFIX[category]}-`;
      const seen = new Set<string>();
      questions.forEach((q, i) => {
        if (!q.ref.startsWith(prefix)) {
          ctx.addIssue({
            code: 'custom',
            path: [i, 'ref'],
            message: `Refs in ${category} start with "${prefix}"`,
          });
        }
        if (seen.has(q.ref)) {
          ctx.addIssue({ code: 'custom', path: [i, 'ref'], message: `Duplicate ref ${q.ref}` });
        }
        seen.add(q.ref);
      });
    });

/** ADR-0026 rule 8: across a category's live questions, each answer slot holds 20–30% of answers. */
export const ANSWER_POSITION_SHARE = { min: 0.2, max: 0.3 } as const;

/**
 * How often the correct answer sits in each slot (A–D), with a problem for every slot outside
 * {@link ANSWER_POSITION_SHARE}. Play shuffles options anyway; this keeps the bank itself honest.
 */
export function answerPositionBalance(
  category: CategoryId,
  correct: readonly number[],
): { counts: [number, number, number, number]; problems: string[] } {
  const counts: [number, number, number, number] = [0, 0, 0, 0];
  for (const slot of correct) counts[slot] = (counts[slot] ?? 0) + 1;
  const problems = counts.flatMap((n, slot) => {
    const share = correct.length === 0 ? 0 : n / correct.length;
    return share < ANSWER_POSITION_SHARE.min || share > ANSWER_POSITION_SHARE.max
      ? [
          `${category}: ${'ABCD'.charAt(slot)} is the answer to ${String(Math.round(share * 100))}% of live questions (ADR-0026: 20–30%)`,
        ]
      : [];
  });
  return { counts, problems };
}
