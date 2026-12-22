import { describe, expect, it } from 'vitest';
import { DailySquare, LocalDate, StreakState } from '../src';

describe('LocalDate', () => {
  it('accepts real calendar dates only', () => {
    expect(LocalDate.safeParse('2026-12-22').success).toBe(true);
    expect(LocalDate.safeParse('2028-02-29').success).toBe(true);
    expect(LocalDate.safeParse('2027-02-29').success).toBe(false);
    expect(LocalDate.safeParse('2026-13-01').success).toBe(false);
    expect(LocalDate.safeParse('22-12-2026').success).toBe(false);
  });
});

describe('StreakState', () => {
  it('holds a streak and the ISO weeks whose freeze is spent', () => {
    const state = { current: 3, best: 9, lastDate: '2026-12-22', freezeWeeks: ['2026-W52'] };
    expect(StreakState.parse(state)).toEqual(state);
    expect(StreakState.safeParse({ ...state, freezeWeeks: ['2026-52'] }).success).toBe(false);
    expect(StreakState.safeParse({ ...state, current: -1 }).success).toBe(false);
  });
});

describe('DailySquare', () => {
  it('has the four result squares', () => {
    expect(DailySquare.options).toEqual(['right', 'fast', 'wrong', 'missed']);
  });
});
