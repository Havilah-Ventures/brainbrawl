import type { Ruleset } from '@quizcrown/contracts';
import { seededRandom, shuffle } from './rng';

/** Which rounds play for more points (ADR-0037). Announced on each round's intro. */
export interface SurprisePlan {
  /** Double-points rounds, in order. Never the first round or the last. */
  doubleRounds: number[];
  /** The Crown Round: the last round, or null without surprises. */
  crownRound: number | null;
  multiplier: number;
}

const NONE: SurprisePlan = { doubleRounds: [], crownRound: null, multiplier: 1 };

/**
 * Plans a game's surprises from its stored seed, so a game replays exactly (ADR-0037).
 *
 * - None when the host turns surprises off, the ruleset has none, or it's a crown match: the
 *   traveling crown is settled on standard points (ADR-0033).
 * - Doubles: the ruleset's count for the game's length (one in 5–10 questions, two in 15–20 in
 *   `classic@v3`), drawn from rounds 2 to n − 1.
 * - The Crown Round is always the last question.
 */
export function planSurprises(input: {
  ruleset: Readonly<Ruleset>;
  questionCount: number;
  seed: number;
  enabled: boolean;
  crownMatch: boolean;
}): SurprisePlan {
  const { ruleset, questionCount, seed, enabled, crownMatch } = input;
  if (!Number.isInteger(questionCount) || questionCount < 1) {
    throw new RangeError('questionCount must be a positive integer');
  }
  const s = ruleset.surprises;
  if (!enabled || crownMatch || !s) return NONE;

  const tier = s.doubles.find((d) => questionCount <= d.maxQuestions);
  const middle = Array.from({ length: Math.max(0, questionCount - 2) }, (_, i) => i + 2);
  // A stream of its own, so adding surprises never changes the questions a seed picks.
  const random = seededRandom((seed ^ 0x5eed5eed) | 0);
  const doubleRounds = shuffle(middle, random)
    .slice(0, tier?.count ?? 0)
    .sort((a, b) => a - b);
  return { doubleRounds, crownRound: questionCount, multiplier: s.multiplier };
}

/** The multiplier for one round: the plan's on a double or the Crown Round, otherwise 1. */
export function multiplierFor(plan: SurprisePlan, roundNo: number): number {
  return plan.doubleRounds.includes(roundNo) || plan.crownRound === roundNo ? plan.multiplier : 1;
}
