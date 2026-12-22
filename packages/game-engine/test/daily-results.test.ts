import { describe, expect, it } from 'vitest';
import {
  calibratedDifficulty,
  dailyV1,
  pickLearned,
  playerCount,
  resultGrid,
  squareFor,
  worldSplit,
  worldStanding,
  type DailyAnswer,
} from '../src';

const answer = (position: number, change: Partial<DailyAnswer> = {}): DailyAnswer => ({
  questionId: `q${String(position)}`,
  position,
  outcome: 'correct',
  tMs: 8_000,
  worldRate: 0.5,
  ...change,
});

describe('result squares', () => {
  it('marks a right answer within 5 seconds as fast', () => {
    expect(squareFor(dailyV1, { outcome: 'correct', tMs: 5_000 })).toBe('fast');
    expect(squareFor(dailyV1, { outcome: 'correct', tMs: 5_001 })).toBe('right');
    expect(squareFor(dailyV1, { outcome: 'correct', tMs: null })).toBe('right');
  });

  it('marks wrong, missed and late answers', () => {
    expect(squareFor(dailyV1, { outcome: 'wrong', tMs: 2_000 })).toBe('wrong');
    expect(squareFor(dailyV1, { outcome: 'missed', tMs: null })).toBe('missed');
    expect(squareFor(dailyV1, { outcome: 'late', tMs: null })).toBe('missed');
  });

  it('builds the grid in play order', () => {
    const grid = resultGrid(dailyV1, [
      answer(3, { outcome: 'wrong' }),
      answer(1, { tMs: 2_900 }),
      answer(2),
    ]);
    expect(grid).toEqual(['fast', 'right', 'wrong']);
  });
});

describe('3 things you learned', () => {
  it('puts wrong and missed answers first, then the rarest right ones', () => {
    const picked = pickLearned(dailyV1, [
      answer(1, { worldRate: 0.9 }),
      answer(2, { worldRate: 0.2 }),
      answer(3, { outcome: 'wrong', worldRate: 0.6 }),
      answer(4, { worldRate: 0.4 }),
      answer(5, { outcome: 'missed', worldRate: 0.3 }),
      answer(6, { worldRate: 0.7 }),
      answer(7, { worldRate: 0.1 }),
    ]);
    expect(picked).toEqual(['q5', 'q3', 'q7']);
  });

  it('prefers questions with a world rate, then the later question', () => {
    const picked = pickLearned(dailyV1, [
      answer(1, { worldRate: null }),
      answer(2, { worldRate: null }),
      answer(3, { worldRate: 0.8 }),
      answer(4, { worldRate: null }),
    ]);
    expect(picked).toEqual(['q3', 'q4', 'q2']);
  });
});

describe('worldStanding', () => {
  it('waits for 50 players', () => {
    expect(worldStanding(dailyV1, { above: 0, below: 48, players: 49 })).toEqual({
      kind: 'first',
    });
  });

  it('says "Top n%" in the top half, never "Top 0%"', () => {
    expect(worldStanding(dailyV1, { above: 0, below: 999, players: 1000 })).toEqual({
      kind: 'top',
      percent: 1,
    });
    expect(worldStanding(dailyV1, { above: 8, below: 91, players: 100 })).toEqual({
      kind: 'top',
      percent: 9,
    });
    expect(worldStanding(dailyV1, { above: 49, below: 50, players: 100 })).toEqual({
      kind: 'top',
      percent: 50,
    });
  });

  it('says "Better than n%" below the top half, and nothing for the last place', () => {
    expect(worldStanding(dailyV1, { above: 60, below: 30, players: 100 })).toEqual({
      kind: 'better',
      percent: 30,
    });
    expect(worldStanding(dailyV1, { above: 99, below: 0, players: 100 })).toEqual({
      kind: 'none',
    });
  });

  it('rejects counts that do not add up', () => {
    expect(() => worldStanding(dailyV1, { above: 50, below: 50, players: 100 })).toThrow(
      RangeError,
    );
    expect(() => worldStanding(dailyV1, { above: -1, below: 0, players: 100 })).toThrow(RangeError);
    expect(() => worldStanding(dailyV1, { above: 0.5, below: 0, players: 100 })).toThrow(
      RangeError,
    );
  });
});

describe('worldSplit', () => {
  it('shows nothing under 50 answers', () => {
    expect(worldSplit(dailyV1, { picks: [10, 10, 10, 10], missed: 9, correct: 2 })).toEqual({
      kind: 'first',
    });
  });

  it('reads "Only 18% got this. Most guessed Eight."', () => {
    expect(worldSplit(dailyV1, { picks: [6, 31, 18, 45], missed: 0, correct: 2 })).toEqual({
      kind: 'split',
      percent: 18,
      only: true,
      options: [6, 31, 18, 45],
      mostGuessed: 3,
    });
  });

  it('counts missed answers in the total, and names no leader when the right answer leads', () => {
    expect(worldSplit(dailyV1, { picks: [62, 10, 10, 8], missed: 10, correct: 0 })).toEqual({
      kind: 'split',
      percent: 62,
      only: false,
      options: [62, 10, 10, 8],
      mostGuessed: null,
    });
  });

  it('names no leader on a tie with the right answer', () => {
    const split = worldSplit(dailyV1, { picks: [30, 30, 20, 20], missed: 0, correct: 0 });
    expect(split).toMatchObject({ only: true, mostGuessed: null });
  });

  it('rejects a bad option or count', () => {
    expect(() => worldSplit(dailyV1, { picks: [50, 0, 0, 0], missed: 0, correct: 4 })).toThrow(
      RangeError,
    );
    expect(() => worldSplit(dailyV1, { picks: [50, -1, 0, 0], missed: 0, correct: 0 })).toThrow(
      RangeError,
    );
  });
});

describe('playerCount', () => {
  it('shows from 500 players, rounded down to a hundred past 10,000', () => {
    expect(playerCount(dailyV1, 499)).toBeNull();
    expect(playerCount(dailyV1, 500)).toBe(500);
    expect(playerCount(dailyV1, 10_000)).toBe(10_000);
    expect(playerCount(dailyV1, 184_203)).toBe(184_200);
    expect(() => playerCount(dailyV1, -1)).toThrow(RangeError);
  });
});

describe('calibratedDifficulty (ADR-0025)', () => {
  it("keeps the author's label under 200 answers", () => {
    expect(calibratedDifficulty({ authored: 'hard', answered: 199, correct: 190 })).toBe('hard');
  });

  it('labels by measured correct rate from 200 answers', () => {
    expect(calibratedDifficulty({ authored: 'hard', answered: 200, correct: 140 })).toBe('easy');
    expect(calibratedDifficulty({ authored: 'easy', answered: 200, correct: 139 })).toBe('medium');
    expect(calibratedDifficulty({ authored: 'easy', answered: 200, correct: 70 })).toBe('medium');
    expect(calibratedDifficulty({ authored: 'easy', answered: 200, correct: 69 })).toBe('hard');
  });

  it('rejects impossible counts', () => {
    expect(() => calibratedDifficulty({ authored: 'easy', answered: 10, correct: 11 })).toThrow(
      RangeError,
    );
    expect(() => calibratedDifficulty({ authored: 'easy', answered: 10.5, correct: 1 })).toThrow(
      RangeError,
    );
  });
});
