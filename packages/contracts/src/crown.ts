import { z } from 'zod';

const positiveInt = z.number().int().positive();

/**
 * The traveling crown's versioned rules (ADR-0033), `crown@v1`. Published versions are never
 * edited; a change is a new version. The rules themselves live in `@quizcrown/game-engine`.
 */
export const CrownRuleset = z.object({
  id: z.literal('crown'),
  version: positiveInt,
  /** A crown match needs at least this many questions. */
  minQuestions: positiveInt,
  /** ...and at least this many eligible members. */
  minEligible: positiveInt,
  /** The defence deadlines an owner may pick, in days; the first is the default. */
  deadlineDays: z.array(positiveInt).nonempty(),
  /** Crown matches a crew may start in one day. */
  matchesPerDay: positiveInt,
});
export type CrownRuleset = z.infer<typeof CrownRuleset>;

/**
 * A crew's crown as stored. "Up for grabs" is never stored: it is true whenever `defendBy` has
 * passed (ADR-0033). Instants are milliseconds from the database clock.
 */
export const CrownState = z.object({
  /** The holding member, or null before the first crown and after the holder left. */
  holder: z.string().nullable(),
  heldSince: z.number().int().nullable(),
  defendBy: z.number().int().nullable(),
  /** Defences in the current reign. */
  defences: z.number().int().nonnegative(),
  /**
   * This reign's defence deadline in days, fixed when it began. The owner's change waits for the
   * next reign (ADR-0033: "between reigns").
   */
  reignDays: z.number().int().positive().nullable(),
});
export type CrownState = z.infer<typeof CrownState>;

/** What a crown match did, as history stores it. */
export const CrownResultKind = z.enum(['claimed', 'stolen', 'defended', 'absent', 'void']);
export type CrownResultKind = z.infer<typeof CrownResultKind>;

/** Why a match didn't count. */
export const CrownVoidReason = z.enum(['questions', 'members', 'unfinished', 'noScore']);
export type CrownVoidReason = z.infer<typeof CrownVoidReason>;
