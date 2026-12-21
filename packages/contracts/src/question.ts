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
