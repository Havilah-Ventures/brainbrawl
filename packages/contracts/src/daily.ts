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

// ── Commands (docs/tech/05#commands) ────────────────────────────────────────
// Inputs of the Daily's server actions. The browser is never trusted: the server parses each one,
// takes the player from the session and checks everything else in the database.

/** The phone's IANA time zone, from `Intl`: the server checks it is real (ADR-0024). */
export const TimeZoneInput = z.string().min(1).max(64);

/** A friend's challenge from a shared link (`?c=`): the server checks its signature. */
export const ChallengeToken = z.string().max(64);

/** Home: today's Daily as this player sees it, and a friend's challenge if the link carried one. */
export const DailyLoadInput = z.strictObject({
  timeZone: TimeZoneInput,
  challenge: ChallengeToken.optional(),
});
export type DailyLoadInput = z.infer<typeof DailyLoadInput>;

/** Start (or resume) today's Daily, or yesterday's as a catch-up. */
export const DailyStartInput = z.strictObject({
  timeZone: TimeZoneInput,
  kind: z.enum(['today', 'catchup']),
  /** Started from a friend's challenge: recorded as referral `challenge` (ADR-0025). */
  challenge: ChallengeToken.optional(),
});
export type DailyStartInput = z.infer<typeof DailyStartInput>;

const AttemptId = z.uuid();
const Position = z.int().min(1).max(7);

/** Open question n, or close it once its time has run out. */
export const DailyQuestionInput = z.strictObject({ attemptId: AttemptId, position: Position });
export type DailyQuestionInput = z.infer<typeof DailyQuestionInput>;

/** Tap an answer: the display slot (0–3). The database stamps the time (ADR-0004). */
export const DailyAnswerInput = z.strictObject({
  attemptId: AttemptId,
  position: Position,
  choice: z.int().min(0).max(3),
});
export type DailyAnswerInput = z.infer<typeof DailyAnswerInput>;

/** Finish, or reload the result of, an attempt; with a challenge, the result compares scores. */
export const DailyAttemptInput = z.strictObject({
  attemptId: AttemptId,
  challenge: ChallengeToken.optional(),
});

/** The grid or a challenge was shared (ADR-0025 `daily_shared`). */
export const DailyShareInput = z.strictObject({
  attemptId: AttemptId,
  method: z.enum(['grid', 'challenge']),
});
export type DailyShareInput = z.infer<typeof DailyShareInput>;
export type DailyAttemptInput = z.infer<typeof DailyAttemptInput>;

/** The two events the phone causes on its own (ADR-0025). */
export const DailyNoteInput = z.strictObject({
  attemptId: AttemptId,
  position: Position,
  type: z.enum(['go_deeper_opened', 'fact_saved']),
});
export type DailyNoteInput = z.infer<typeof DailyNoteInput>;
