import type { StreakState } from '@quizcrown/contracts';
import { describe, expect, it } from 'vitest';
import { canCatchUp, dailyV1, newStreak, playStreak, viewStreak } from '../src';

// 2026-12-22 is a Tuesday. ISO week 2026-W52 runs Monday 21 to Sunday 27 December.
const streak = (change: Partial<StreakState> = {}): StreakState => ({
  ...newStreak(),
  ...change,
});

describe('playStreak', () => {
  it('starts at 1 on the first Daily', () => {
    const after = playStreak(dailyV1, newStreak(), '2026-12-22');
    expect(after).toEqual({
      state: { current: 1, best: 1, lastDate: '2026-12-22', freezeWeeks: [] },
      frozen: [],
      restarted: false,
      newBest: true,
    });
  });

  it('grows by one on the next day', () => {
    const after = playStreak(
      dailyV1,
      streak({ current: 4, best: 9, lastDate: '2026-12-21' }),
      '2026-12-22',
    );
    expect(after.state).toMatchObject({ current: 5, best: 9 });
    expect(after.newBest).toBe(false);
  });

  it('refuses a date that is not after the last play', () => {
    const state = streak({ current: 1, best: 1, lastDate: '2026-12-22' });
    expect(() => playStreak(dailyV1, state, '2026-12-22')).toThrow(RangeError);
    expect(() => playStreak(dailyV1, state, '2026-12-21')).toThrow(RangeError);
  });

  it("uses the week's free freeze on one missed day", () => {
    const after = playStreak(
      dailyV1,
      streak({ current: 6, best: 6, lastDate: '2026-12-21' }),
      '2026-12-23',
    );
    expect(after.frozen).toEqual(['2026-12-22']);
    expect(after.state).toMatchObject({ current: 7, best: 7, freezeWeeks: ['2026-W52'] });
    expect(after.newBest).toBe(true);
  });

  it('restarts when two days are missed in one week', () => {
    const after = playStreak(
      dailyV1,
      streak({ current: 6, best: 6, lastDate: '2026-12-21' }),
      '2026-12-24',
    );
    expect(after).toMatchObject({ frozen: [], restarted: true, newBest: false });
    expect(after.state).toMatchObject({ current: 1, best: 6, freezeWeeks: [] });
  });

  it("restarts when this week's freeze is already spent", () => {
    const after = playStreak(
      dailyV1,
      streak({ current: 3, best: 3, lastDate: '2026-12-24', freezeWeeks: ['2026-W52'] }),
      '2026-12-26',
    );
    expect(after.restarted).toBe(true);
    expect(after.state.current).toBe(1);
  });

  it('bridges a Sunday and a Monday with one freeze from each week', () => {
    const after = playStreak(
      dailyV1,
      streak({ current: 10, best: 12, lastDate: '2026-12-26' }),
      '2026-12-29',
    );
    expect(after.frozen).toEqual(['2026-12-27', '2026-12-28']);
    expect(after.state).toMatchObject({
      current: 11,
      best: 12,
      freezeWeeks: ['2026-W52', '2026-W53'],
    });
  });

  it('remembers only the latest freezes', () => {
    const weeks = Array.from({ length: 9 }, (_, i) => `2026-W${String(40 + i)}`);
    const after = playStreak(
      dailyV1,
      streak({ current: 2, best: 2, lastDate: '2026-12-21', freezeWeeks: weeks }),
      '2026-12-23',
    );
    expect(after.state.freezeWeeks).toHaveLength(8);
    expect(after.state.freezeWeeks.at(-1)).toBe('2026-W52');
  });

  it('gives no freezes under a ruleset without them', () => {
    const strict = { ...dailyV1, freezesPerWeek: 0 };
    const after = playStreak(
      strict,
      streak({ current: 6, best: 6, lastDate: '2026-12-21' }),
      '2026-12-23',
    );
    expect(after.state.current).toBe(1);
  });

  it('counts two freezes in one week when a ruleset allows two', () => {
    const generous = { ...dailyV1, freezesPerWeek: 2 };
    const once = playStreak(
      generous,
      streak({ current: 2, best: 2, lastDate: '2026-12-21' }),
      '2026-12-23',
    );
    const twice = playStreak(generous, once.state, '2026-12-25');
    expect(twice.state).toMatchObject({ current: 4, freezeWeeks: ['2026-W52', '2026-W52'] });
    const third = playStreak(generous, twice.state, '2026-12-27');
    expect(third.restarted).toBe(true);
  });
});

describe('viewStreak', () => {
  it('shows nothing before the first Daily', () => {
    expect(viewStreak(dailyV1, newStreak(), '2026-12-22')).toEqual({
      current: 0,
      best: 0,
      playedToday: false,
      atRisk: false,
      freezing: [],
    });
  });

  it('shows the streak as played today', () => {
    const view = viewStreak(
      dailyV1,
      streak({ current: 5, best: 5, lastDate: '2026-12-22' }),
      '2026-12-22',
    );
    expect(view).toMatchObject({ current: 5, playedToday: true, atRisk: false });
  });

  it('marks a streak at risk when today is still to play', () => {
    const view = viewStreak(
      dailyV1,
      streak({ current: 5, best: 5, lastDate: '2026-12-21' }),
      '2026-12-22',
    );
    expect(view).toMatchObject({ current: 5, atRisk: true, freezing: [] });
  });

  it('says which missed day a freeze will cover', () => {
    const view = viewStreak(
      dailyV1,
      streak({ current: 5, best: 5, lastDate: '2026-12-21' }),
      '2026-12-23',
    );
    expect(view).toMatchObject({ current: 5, atRisk: true, freezing: ['2026-12-22'] });
  });

  it('shows 0, and keeps the best, once a streak cannot be saved', () => {
    const view = viewStreak(
      dailyV1,
      streak({ current: 5, best: 8, lastDate: '2026-12-21' }),
      '2026-12-25',
    );
    expect(view).toMatchObject({ current: 0, best: 8, atRisk: false });
  });
});

describe('canCatchUp', () => {
  it("allows yesterday's Daily once", () => {
    const today = '2026-12-22';
    expect(canCatchUp(dailyV1, { today, date: '2026-12-21', attempted: false })).toBe(true);
    expect(canCatchUp(dailyV1, { today, date: '2026-12-21', attempted: true })).toBe(false);
  });

  it('never covers today or older Dailies', () => {
    const today = '2026-12-22';
    expect(canCatchUp(dailyV1, { today, date: today, attempted: false })).toBe(false);
    expect(canCatchUp(dailyV1, { today, date: '2026-12-20', attempted: false })).toBe(false);
    expect(canCatchUp(dailyV1, { today, date: '2026-12-23', attempted: false })).toBe(false);
  });
});
