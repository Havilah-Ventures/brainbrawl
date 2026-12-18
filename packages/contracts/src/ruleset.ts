import { z } from 'zod';

const positiveInt = z.number().int().positive();
const nonNegativeInt = z.number().int().nonnegative();

/** Identifies a published ruleset. Games store this, so old games can be rescored exactly (ADR-0005). */
export const RulesetRef = z.object({
  id: z.string().regex(/^[a-z][a-z0-9-]*$/),
  version: positiveInt,
});
export type RulesetRef = z.infer<typeof RulesetRef>;

/**
 * A versioned, data-driven ruleset (ADR-0005). Published versions are never edited;
 * a change is a new version. All times are milliseconds measured by the database clock.
 */
/** How long each beat is shown (design guide §13). Snapshots carry it, so phones move together. */
export const Pacing = z.object({
  introMs: positiveInt,
  revealMs: positiveInt,
  boardMs: positiveInt,
  podiumMs: positiveInt,
  awardMs: positiveInt,
  closeFallbackMs: positiveInt,
});
export type Pacing = z.infer<typeof Pacing>;

export const Ruleset = RulesetRef.extend({
  game: z.object({
    questionCounts: z.array(positiveInt).nonempty(),
    defaultQuestionCount: positiveInt,
    timeLimitsMs: z.array(positiveInt).nonempty(),
    defaultTimeLimitMs: positiveInt,
  }),
  scoring: z.object({
    basePoints: positiveInt,
    speedBonusMax: nonNegativeInt,
    /** `g`: subtracted from every response time, to absorb network delay. */
    speedGraceMs: nonNegativeInt,
    /** Answers are accepted up to this long after `ends_at`. */
    acceptanceGraceMs: nonNegativeInt,
    streakStep: nonNegativeInt,
    streakCap: nonNegativeInt,
  }),
  pacing: Pacing,
  awards: z.object({
    speedDemonMinCorrect: positiveInt,
    comebackMinGain: positiveInt,
    unluckyMinPlayers: positiveInt,
  }),
  moments: z.object({
    climbMinPlaces: positiveInt,
    streakMin: positiveInt,
  }),
});
export type Ruleset = z.infer<typeof Ruleset>;
