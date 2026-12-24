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
  /**
   * How long a reveal or standings must show before the host's Next can move on (ADR-0034).
   * Absent in `classic@v1`, which has no Next.
   */
  nextMinMs: positiveInt.optional(),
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
  /** The default pace: what new games use unless the host picks another. */
  pacing: Pacing,
  /** The paces a host may pick (ADR-0034); `quick` equals `pacing`. Absent in `classic@v1`. */
  paces: z.object({ quick: Pacing, relaxed: Pacing }).optional(),
  awards: z.object({
    speedDemonMinCorrect: positiveInt,
    comebackMinGain: positiveInt,
    unluckyMinPlayers: positiveInt,
    /**
     * From `classic@v3` (ADR-0037): at least this many awards in a game of 2 or more, each to a
     * different player where possible, up to `maxAwards`. Absent before: every award whose rule
     * is met is given.
     */
    minAwards: positiveInt.optional(),
    maxAwards: positiveInt.optional(),
    /** Photo Finish: second place, at most this many points behind first. */
    photoFinishMaxGap: positiveInt.optional(),
    /** Bold Guess counts rounds with at least this many players in them. */
    boldMinPlayers: positiveInt.optional(),
  }),
  moments: z.object({
    climbMinPlaces: positiveInt,
    streakMin: positiveInt,
  }),
  /**
   * The round types a game may mix in, and how many per 10 questions (ADR-0037). Absent before
   * `classic@v3`: four answers only. Four-answer questions fill the rest.
   */
  rounds: z
    .object({
      perTen: z.object({
        trueFalse: nonNegativeInt,
        closest: nonNegativeInt,
        picture: nonNegativeInt,
        sound: nonNegativeInt,
      }),
      /** Added to a picture question's time limit, so a slow network never costs the answer. */
      pictureExtraMs: nonNegativeInt,
    })
    .optional(),
  /**
   * `closest@v1` (ADR-0037), for closest-number rounds. The closest players earn `basePoints`;
   * the others earn less the further they are, reaching 0 at `zeroAtPercent` off the answer;
   * an exact answer adds `exactBonus`. No speed bonus: typing a number takes longer than a tap.
   */
  closest: z
    .object({
      basePoints: positiveInt,
      exactBonus: nonNegativeInt,
      zeroAtPercent: positiveInt,
    })
    .optional(),
  /**
   * Surprises (ADR-0037): `doubles` questions in a game of up to `maxQuestions` play for
   * `multiplier` times the points, and the last question is the Crown Round, also multiplied.
   */
  surprises: z
    .object({
      multiplier: positiveInt,
      doubles: z.array(z.object({ maxQuestions: positiveInt, count: nonNegativeInt })).nonempty(),
    })
    .optional(),
  /** Team play (ADR-0037): how many teams a host may choose. */
  teams: z.object({ min: positiveInt, max: positiveInt }).optional(),
});
export type Ruleset = z.infer<typeof Ruleset>;
