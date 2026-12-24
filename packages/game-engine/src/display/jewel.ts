/**
 * `classic@v1`'s speed bonus and `daily@v1`'s fast time. Display helpers may not import the
 * rulesets (docs/tech/05), so a test holds these to them.
 */
export const SPEED_BONUS_MAX = 500;
export const FAST_MS = 5_000;

/** One question's jewel in a room (ADR-0043): right, right and fast, or not this time. */
export type RoundJewel = 'right' | 'fast' | 'wrong';

/**
 * The Daily's fast rule (`daily@v1`: locked within 5 seconds), read back from a room's result.
 * A room's result has no answer time, but speed points fall evenly with it, so a time of 5
 * seconds or less is exactly the speed points that time would score, or more. The multiplier of
 * double points or the Crown Round comes off first. A round with no speed bonus is never fast.
 */
export function roundJewel(
  result: { correct: boolean; speedPoints: number; multiplier?: number },
  timeLimitMs: number,
): RoundJewel {
  if (!result.correct) return 'wrong';
  const speed = result.speedPoints / (result.multiplier ?? 1);
  const atFast = Math.round((SPEED_BONUS_MAX * Math.max(0, timeLimitMs - FAST_MS)) / timeLimitMs);
  return speed > 0 && speed >= atFast ? 'fast' : 'right';
}
