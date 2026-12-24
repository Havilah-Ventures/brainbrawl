import { describe, expect, it } from 'vitest';
import { FAST_MS, roundJewel, SPEED_BONUS_MAX } from '../src/display';
import { classicV1, dailyV1, scoreAnswer } from '../src';

/** The speed points of a right answer locked `tMs` into a `limitMs` timer, by the real rules. */
function speedAt(tMs: number, limitMs: number): number {
  return scoreAnswer(classicV1, {
    correct: true,
    revealedAt: 0,
    endsAt: limitMs,
    receivedAt: tMs + classicV1.scoring.speedGraceMs,
    streakBefore: 0,
  }).speedPoints;
}

describe('roundJewel', () => {
  it('uses the rulesets’ own numbers', () => {
    expect(SPEED_BONUS_MAX).toBe(classicV1.scoring.speedBonusMax);
    expect(FAST_MS).toBe(dailyV1.fastMs);
  });

  it('crosses out a wrong or missed answer', () => {
    expect(roundJewel({ correct: false, speedPoints: 0 }, 20_000)).toBe('wrong');
  });

  it.each([10_000, 15_000, 20_000, 30_000])(
    "uses the Daily's 5 seconds on a %i ms timer",
    (limit) => {
      expect(roundJewel({ correct: true, speedPoints: speedAt(5_000, limit) }, limit)).toBe('fast');
      expect(roundJewel({ correct: true, speedPoints: speedAt(0, limit) }, limit)).toBe('fast');
      expect(roundJewel({ correct: true, speedPoints: speedAt(5_100, limit) }, limit)).toBe(
        'right',
      );
    },
  );

  it('reads speed before a multiplier, so double points is not faster', () => {
    const slow = speedAt(10_000, 20_000);
    expect(roundJewel({ correct: true, speedPoints: slow * 2, multiplier: 2 }, 20_000)).toBe(
      'right',
    );
    const quick = speedAt(2_000, 20_000);
    expect(roundJewel({ correct: true, speedPoints: quick * 2, multiplier: 2 }, 20_000)).toBe(
      'fast',
    );
  });

  it('is never fast without speed points, as in a closest-number round', () => {
    expect(roundJewel({ correct: true, speedPoints: 0 }, 5_000)).toBe('right');
  });
});
