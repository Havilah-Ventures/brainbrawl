import { describe, expect, it } from 'vitest';
import { classicV1, scoreAnswer, type ScoreInput } from '../src';

const REVEALED = 1_700_000_000_000;
const T = 20_000;
const ENDS = REVEALED + T;
const G = 250;

function score(overrides: Partial<ScoreInput>) {
  return scoreAnswer(classicV1, {
    revealedAt: REVEALED,
    endsAt: ENDS,
    receivedAt: REVEALED + 5_000,
    correct: true,
    streakBefore: 0,
    ...overrides,
  });
}

describe('response time t (ADR-0005)', () => {
  it.each([
    ['at revealed_at', REVEALED, 0, 500],
    ['before revealed_at (clamps to 0)', REVEALED - 100, 0, 500],
    ['exactly at the speed grace g', REVEALED + G, 0, 500],
    ['just after g', REVEALED + G + 1, 1, 500],
    ['the design guide example: t = 5.84 s', REVEALED + 5_840 + G, 5_840, 354],
    ['halfway', REVEALED + 10_000 + G, 10_000, 250],
    ['exactly at ends_at (t = T − g)', ENDS, T - G, 6],
    ['within the acceptance grace (t clamps to T)', ENDS + 300, T, 0],
    ['at the last accepted moment, ends_at + 500 ms', ENDS + 500, T, 0],
  ])('%s', (_label, receivedAt, tMs, speedPoints) => {
    const result = score({ receivedAt });
    expect(result.outcome).toBe('correct');
    expect(result.tMs).toBe(tMs);
    expect(result.speedPoints).toBe(speedPoints);
    expect(result.points).toBe(1000 + speedPoints);
  });

  it('refuses an answer 1 ms after the acceptance grace', () => {
    expect(score({ receivedAt: ENDS + 501 })).toEqual({
      outcome: 'late',
      tMs: null,
      speedPoints: 0,
      streakPoints: 0,
      points: 0,
      streak: 0,
    });
  });

  it.each([
    [10_000, 2_500, 375],
    [15_000, 3_000, 400],
    [30_000, 6_000, 400],
  ])('scales speed with the time limit: T = %i ms, t = %i ms → %i', (limit, t, speed) => {
    const result = score({ endsAt: REVEALED + limit, receivedAt: REVEALED + t + G });
    expect(result.speedPoints).toBe(speed);
  });
});

describe('points', () => {
  it('matches the design guide reveal: 4th correct in a row, t = 5.84 s → 1,654', () => {
    expect(score({ receivedAt: REVEALED + 5_840 + G, streakBefore: 3 })).toEqual({
      outcome: 'correct',
      tMs: 5_840,
      speedPoints: 354,
      streakPoints: 300,
      points: 1_654,
      streak: 4,
    });
  });

  it('peaks at 2,000: instant answer on a capped streak', () => {
    expect(score({ receivedAt: REVEALED, streakBefore: 5 }).points).toBe(2_000);
    expect(score({ receivedAt: REVEALED, streakBefore: 40 }).points).toBe(2_000);
  });

  it('gives nothing for a wrong answer, but records t', () => {
    expect(score({ correct: false, receivedAt: REVEALED + 1_250, streakBefore: 4 })).toEqual({
      outcome: 'wrong',
      tMs: 1_000,
      speedPoints: 0,
      streakPoints: 0,
      points: 0,
      streak: 0,
    });
  });

  it('gives nothing for a missed answer', () => {
    expect(score({ receivedAt: null, streakBefore: 4 })).toEqual({
      outcome: 'missed',
      tMs: null,
      speedPoints: 0,
      streakPoints: 0,
      points: 0,
      streak: 0,
    });
  });

  it('ignores `correct` when the player did not answer', () => {
    expect(score({ receivedAt: null, correct: true }).outcome).toBe('missed');
  });
});

describe('streaks', () => {
  it.each([
    [0, 1, 0],
    [1, 2, 100],
    [2, 3, 200],
    [3, 4, 300],
    [4, 5, 400],
    [5, 6, 500],
    [6, 7, 500],
    [19, 20, 500],
  ])('streak before %i → streak %i, bonus +%i', (streakBefore, streak, bonus) => {
    const result = score({ streakBefore });
    expect(result.streak).toBe(streak);
    expect(result.streakPoints).toBe(bonus);
  });

  it.each([
    ['a wrong answer', { correct: false }],
    ['a miss', { receivedAt: null }],
    ['a late answer', { receivedAt: ENDS + 501 }],
  ])('resets after %s', (_label, overrides: Partial<ScoreInput>) => {
    expect(score({ ...overrides, streakBefore: 7 }).streak).toBe(0);
  });

  it('builds up, caps and resets over a run of rounds', () => {
    const answers = [true, true, true, true, true, true, true, false, true, true];
    let streak = 0;
    const bonuses = answers.map((correct) => {
      const result = score({ correct, streakBefore: streak });
      streak = result.streak;
      return result.streakPoints;
    });
    expect(bonuses).toEqual([0, 100, 200, 300, 400, 500, 500, 0, 0, 100]);
  });
});

describe('input checks', () => {
  it('rejects a round that ends before it starts', () => {
    expect(() => score({ endsAt: REVEALED })).toThrow(RangeError);
  });

  it.each([-1, 1.5])('rejects streakBefore = %d', (streakBefore) => {
    expect(() => score({ streakBefore })).toThrow(RangeError);
  });
});
