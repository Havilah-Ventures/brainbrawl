import { describe, expect, it } from 'vitest';
import {
  beatAt,
  CROWN_MOMENT_MS,
  estimateMinutes,
  secondsLeft,
  type RoundTimes,
} from '../src/display';
import { classicV1, classicV2 } from '../src';

const pacing = classicV1.pacing;
const game: { questionCount: number; awardCount: number; crownMoment?: boolean } = {
  questionCount: 10,
  awardCount: 3,
};
// Intro at 0, question 3 000–23 000.
const open: RoundTimes = {
  roundNo: 1,
  introAt: 0,
  revealedAt: 3_000,
  endsAt: 23_000,
  closedAt: null,
};
const beat = (round: RoundTimes, now: number, g = game) => beatAt(pacing, g, round, now);

describe('beatAt: a normal round', () => {
  it.each([
    [-1, 'waiting', 0],
    [0, 'intro', 3_000],
    [2_999, 'intro', 3_000],
    [3_000, 'question', 23_000],
    [22_999, 'question', 23_000],
    [23_000, 'timesUp', null],
    [60_000, 'timesUp', null],
  ] as const)('at %i: %s until %s', (now, name, endsAt) => {
    expect(beat(open, now)).toEqual({ beat: name, endsAt });
  });

  const closed = { ...open, closedAt: 23_400 };
  it.each([
    [23_400, 'reveal', 28_400],
    [28_399, 'reveal', 28_400],
    [28_400, 'board', 33_400],
    [33_399, 'board', 33_400],
    [33_400, 'next', null],
  ] as const)('closed, at %i: %s until %s', (now, name, endsAt) => {
    expect(beat(closed, now)).toEqual({ beat: name, endsAt });
  });
});

describe('beatAt: an early close', () => {
  it('shows the reveal from the close, even before ends_at', () => {
    expect(beat({ ...open, closedAt: 9_000 }, 9_000)).toEqual({ beat: 'reveal', endsAt: 14_000 });
  });
});

describe('beatAt: the last round has no leaderboard (ADR-0034)', () => {
  const last = { ...open, roundNo: 10, closedAt: 23_000 };
  it.each([
    [23_000, 'reveal', 28_000],
    [27_999, 'reveal', 28_000],
    [28_000, 'podium', 34_000],
    [33_999, 'podium', 34_000],
    [34_000, 'awards', 38_500],
    [38_499, 'awards', 38_500],
    [38_500, 'results', null],
    [999_999, 'results', null],
  ] as const)('at %i: %s until %s', (now, name, endsAt) => {
    expect(beat(last, now)).toEqual({ beat: name, endsAt });
  });

  it('skips the awards when there are none', () => {
    expect(beat(last, 34_000, { questionCount: 10, awardCount: 0 })).toEqual({
      beat: 'results',
      endsAt: null,
    });
  });
});

describe('beatAt: a crown match (ADR-0033, design guide §20 C9)', () => {
  const last = { ...open, roundNo: 10, closedAt: 23_000 };
  const crown = { questionCount: 10, awardCount: 3, crownMoment: true };
  // The crown first, so no podium names the winner before it (ADR-0043).
  it.each([
    [28_000, 'crown', 28_000 + CROWN_MOMENT_MS],
    [28_000 + CROWN_MOMENT_MS, 'podium', 34_000 + CROWN_MOMENT_MS],
    [34_000 + CROWN_MOMENT_MS, 'awards', 38_500 + CROWN_MOMENT_MS],
    [38_500 + CROWN_MOMENT_MS, 'results', null],
  ] as const)('at %i: %s until %s', (now, name, endsAt) => {
    expect(beat(last, now, crown)).toEqual({ beat: name, endsAt });
  });

  it('shows the crown moment even with no awards, and never in a game that does not count', () => {
    const noAwards = { questionCount: 10, awardCount: 0, crownMoment: true };
    expect(beat(last, 28_000, noAwards).beat).toBe('crown');
    expect(beat(last, 34_000 + CROWN_MOMENT_MS, noAwards).beat).toBe('results');
    expect(beat(last, 34_000, { ...crown, crownMoment: false }).beat).toBe('awards');
  });
});

describe('secondsLeft', () => {
  it.each([
    [10_000, 0, 10],
    [10_000, 1, 10],
    [10_000, 9_001, 1],
    [10_000, 10_000, 0],
    [10_000, 12_000, 0],
  ])('ends %i, now %i → %i', (endsAt, now, expected) => {
    expect(secondsLeft(endsAt, now)).toBe(expected);
  });
});

describe('estimateMinutes', () => {
  it('matches the design guide: 10 questions at 20 s ≈ 6 minutes', () => {
    expect(estimateMinutes(pacing, { questionCount: 10, timeLimitMs: 20_000 })).toBe(6);
  });

  it.each([
    [5, 10_000, 2],
    [20, 30_000, 14],
  ])('%i questions at %i ms ≈ %i minutes', (questionCount, timeLimitMs, minutes) => {
    expect(estimateMinutes(pacing, { questionCount, timeLimitMs })).toBe(minutes);
  });

  it('is shorter at the classic@v2 quick pace: 10 questions at 20 s ≈ 5 minutes', () => {
    expect(estimateMinutes(classicV2.pacing, { questionCount: 10, timeLimitMs: 20_000 })).toBe(5);
  });
});
