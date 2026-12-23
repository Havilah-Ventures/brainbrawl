// The category ids without Zod, for screens that must stay small (Home's solo card reads them
// before any game code loads). `CategoryId` in question.ts is built from this list.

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

export type CategoryIdValue = (typeof CATEGORY_IDS)[number];
