import { z } from 'zod';

const positiveInt = z.number().int().positive();
const share = z.number().min(0).max(1);

/** A calendar date, `YYYY-MM-DD`, in one player's own time zone (ADR-0024). */
export const LocalDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => {
    const [y, m, d] = s.split('-').map(Number) as [number, number, number];
    const back = new Date(Date.UTC(y, m - 1, d));
    return back.getUTCFullYear() === y && back.getUTCMonth() === m - 1 && back.getUTCDate() === d;
  }, 'Not a real date');
export type LocalDate = z.infer<typeof LocalDate>;

/**
 * The Daily's versioned rules (ADR-0024), like `classic@v1` for rooms (ADR-0005). Published
 * versions are never edited; a change is a new version. Points come from the scoring ruleset it
 * names, so a Daily answer scores exactly as a room answer does.
 */
export const DailyRuleset = z.object({
  id: z.literal('daily'),
  version: positiveInt,
  /** Points per answer, from this room ruleset. */
  scoring: z.object({ id: z.string(), version: positiveInt }),
  questionCount: positiveInt,
  /** The difficulty curve, in play order: easy first, the world stumper last. */
  curve: z.object({ easy: positiveInt, medium: positiveInt, hard: positiveInt }),
  timeLimitMs: positiveInt,
  /** A right answer locked within this time is "right and fast" (the bolt). */
  fastMs: positiveInt,
  /** Free streak freezes per ISO week (Monday to Sunday), used on missed days. */
  freezesPerWeek: z.number().int().nonnegative(),
  /** How many days back a missed Daily can be played, unscored for the streak. */
  catchUpDays: z.number().int().nonnegative(),
  /** World stats and standing need this many first answers or players (ADR-0025). */
  statsMinAnswers: positiveInt,
  /** "Only 18% got this" at or below this share; otherwise "62% got this". */
  onlyMaxShare: share,
  /** "{n} players have played today" shows from this many. */
  playerCountMin: positiveInt,
  /** Facts on the result screen. */
  learnedCount: positiveInt,
  /** At most this many questions from one category in a classic mix. */
  mixCategoryMax: positiveInt,
  /** The schedule guard alerts below this many days written ahead. */
  scheduleAheadDays: positiveInt,
});
export type DailyRuleset = z.infer<typeof DailyRuleset>;

/** How one Daily answer ended, as the result grid shows it. */
export const DailySquare = z.enum(['right', 'fast', 'wrong', 'missed']);
export type DailySquare = z.infer<typeof DailySquare>;

/**
 * A player's streak, kept on the server against their anonymous id (ADR-0024).
 * `freezeWeeks` lists the ISO weeks (`2026-W51`) whose free freeze is spent.
 */
export const StreakState = z.object({
  current: z.number().int().nonnegative(),
  best: z.number().int().nonnegative(),
  lastDate: LocalDate.nullable(),
  freezeWeeks: z.array(z.string().regex(/^\d{4}-W\d{2}$/)),
});
export type StreakState = z.infer<typeof StreakState>;
