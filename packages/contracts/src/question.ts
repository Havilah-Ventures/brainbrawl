import { z } from 'zod';

/**
 * The categories (strategy §Phase 1; faith, civics and tech from ADR-0017). New ones go at the end,
 * since this order is each category's stored sort. Display names are UI copy: `category.{id}`.
 */
export const CATEGORY_IDS = [
  'general',
  'sports',
  'music',
  'movies-tv',
  'science',
  'geography',
  'history',
  'fun-weird',
  'faith',
  'civics',
  'tech',
] as const;
export const CategoryId = z.enum(CATEGORY_IDS);
export type CategoryId = z.infer<typeof CategoryId>;

/** Each category's question refs start with its own prefix, e.g. `gk-0001`. */
export const QUESTION_REF_PREFIX = {
  general: 'gk',
  sports: 'sp',
  music: 'mu',
  'movies-tv': 'tv',
  science: 'sc',
  geography: 'geo',
  history: 'hi',
  'fun-weird': 'fw',
  faith: 'fb',
  civics: 'cv',
  tech: 'te',
} as const satisfies Record<CategoryId, string>;

export const Difficulty = z.enum(['easy', 'medium', 'hard']);
export type Difficulty = z.infer<typeof Difficulty>;

/** `all` is family-friendly; `adult` is drawn only when the host turns family-friendly off. */
export const AgeRating = z.enum(['all', 'adult']);
export type AgeRating = z.infer<typeof AgeRating>;

export const QuestionRef = z.string().regex(/^[a-z]+-[0-9]{4}$/);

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
