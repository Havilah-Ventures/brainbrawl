import { z } from 'zod';
import { LocalDate } from './daily.ts';
import { AgeRating, CategoryId, Difficulty, QUESTION_REF_PREFIX, QuestionRef } from './question.ts';
import { Regions, capKeys } from './regions.ts';

// The question bank's file format, for `pnpm seed:build` (docs/tech/04#question-bank-files). Its
// own entry point (`@quizcrown/contracts/bank`), so the region table stays out of phone bundles.

const option = z.string().trim().min(1).max(60);
const sameText = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

const shared = {
  ref: QuestionRef,
  text: z.string().trim().min(10).max(140),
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
};

const fourOptions = z
  .tuple([option, option, option, option])
  .refine((opts) => opts.every((o, i) => opts.findIndex((p) => sameText(o, p)) === i), {
    error: 'The four options must all be different',
  });
const correct = z.int().min(0).max(3);

/**
 * A picture or a sound (ADR-0037): the file under `supabase/seed/assets/`, with a random name
 * that never gives the answer away; the alt text or the sound's description, read with the
 * question so no one is shut out; and its licence (ADR-0010).
 */
const asset = (folder: 'pictures' | 'sounds', extensions: string) => ({
  file: z.string().regex(new RegExp(`^${folder}/[0-9a-f]{32}\\.(${extensions})$`), {
    error: `A file in ${folder}/ with a random 32-character name`,
  }),
  alt: z.string().trim().min(10).max(250),
  licence: z.string().trim().min(2).max(200),
});

/**
 * Four answers: every question until ADR-0037, and still the default, so a question without a
 * `type` is one. The Daily uses these only (ADR-0024).
 */
export const SeedChoice = z.strictObject({
  ...shared,
  type: z.literal('choice').default('choice'),
  options: fourOptions,
  correct,
});

/** True or false (ADR-0037): `text` is a statement, `answer` whether it's true. */
export const SeedTrueFalse = z.strictObject({
  ...shared,
  type: z.literal('trueFalse'),
  answer: z.boolean(),
});

/**
 * Closest number (ADR-0037): the answer, its unit ("m"), the decimal places a guess may have,
 * and the answer in a second unit where it matters ("19,341 ft"). The question names the unit.
 */
export const SeedClosest = z
  .strictObject({
    ...shared,
    type: z.literal('closest'),
    answer: z.number().refine(Number.isFinite, { error: 'A finite number' }),
    unit: z.string().trim().min(1).max(12),
    decimals: z.int().min(0).max(3).default(0),
    altAnswer: z.string().trim().min(1).max(40).optional(),
  })
  .refine((q) => Number(q.answer.toFixed(q.decimals)) === q.answer, {
    path: ['answer'],
    error: 'The answer has more decimal places than a guess may',
  });

/** Picture (ADR-0037): four answers under a picture. WebP, at most 60 KB. */
export const SeedPicture = z.strictObject({
  ...shared,
  type: z.literal('picture'),
  options: fourOptions,
  correct,
  picture: z.strictObject(asset('pictures', 'webp')),
});

/** Sound (ADR-0037): four answers after a clip of 1–10 s. MP3 or M4A, at most 80 KB. */
export const SeedSound = z.strictObject({
  ...shared,
  type: z.literal('sound'),
  options: fourOptions,
  correct,
  sound: z.strictObject({ ...asset('sounds', 'mp3|m4a'), clipMs: z.int().min(1000).max(10_000) }),
});

/**
 * One curated question as written in `supabase/seed/questions/{category}.json` (docs/tech/04).
 * Limits match the `questions` table, so a file that passes here also loads.
 */
export const SeedQuestion = z.union([
  SeedChoice,
  SeedTrueFalse,
  SeedClosest,
  SeedPicture,
  SeedSound,
]);
export type SeedQuestion = z.infer<typeof SeedQuestion>;

/** The largest files, so a question loads fast on a cheap phone (design guide §22). */
export const ASSET_MAX_BYTES = { pictures: 60 * 1024, sounds: 80 * 1024 } as const;

/** A true-or-false question's statement is true in 40–60% of a category's live ones, from 10. */
export function trueFalseBalance(category: CategoryId, answers: readonly boolean[]): string[] {
  if (answers.length < 10) return [];
  const share = answers.filter(Boolean).length / answers.length;
  return share < 0.4 || share > 0.6
    ? [
        `${category}: ${String(Math.round(share * 100))}% of live true-or-false questions are true (40–60%)`,
      ]
    : [];
}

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

/** A written Daily's play order of difficulty (ADR-0024): 2 easy, 3 medium, 2 hard. */
export const DAILY_CURVE = ['easy', 'easy', 'medium', 'medium', 'medium', 'hard', 'hard'] as const;

/**
 * One question of a written Daily: a bank question with its category and the Go deeper fact,
 * which every Daily question has (ADR-0024). After its day it joins the room pool.
 */
export const SeedDailyQuestion = SeedChoice.omit({ status: true, type: true }).extend({
  category: CategoryId,
  deeper: z.string().trim().min(40).max(600),
});
export type SeedDailyQuestion = z.infer<typeof SeedDailyQuestion>;

/**
 * A written Daily, as in `supabase/seed/dailies/{date}.json`: a theme and seven questions in play
 * order. It holds to ADR-0024 and ADR-0026: the 2/3/2 curve, family-safe, at most one question
 * leaning on any one country or region, and never a faith question.
 */
export const SeedDaily = z
  .strictObject({
    date: LocalDate,
    theme: z.string().trim().min(3).max(60),
    questions: z.array(SeedDailyQuestion).length(7),
  })
  .superRefine((daily, ctx) => {
    const leanings = new Map<string, number>();
    daily.questions.forEach((q, i) => {
      const issue = (field: string, message: string) => {
        ctx.addIssue({ code: 'custom', path: ['questions', i, field], message });
      };
      if (q.difficulty !== DAILY_CURVE[i]) {
        issue(
          'difficulty',
          `Question ${String(i + 1)} is ${String(DAILY_CURVE[i])} (2 easy, 3 medium, 2 hard)`,
        );
      }
      if (!q.ref.startsWith(`${QUESTION_REF_PREFIX[q.category]}-`)) {
        issue('ref', `Refs in ${q.category} start with "${QUESTION_REF_PREFIX[q.category]}-"`);
      }
      if (q.ageRating !== 'all') issue('ageRating', 'Every Daily question is family-safe');
      if (q.category === 'faith') issue('category', 'A Daily never quizzes one faith');
      for (const key of capKeys(q.regions)) {
        const before = leanings.get(key);
        if (before !== undefined) {
          issue(
            'regions',
            `Questions ${String(before + 1)} and ${String(i + 1)} both lean on ${key} (1 at most)`,
          );
        }
        leanings.set(key, i);
      }
    });
  });
export type SeedDaily = z.infer<typeof SeedDaily>;
