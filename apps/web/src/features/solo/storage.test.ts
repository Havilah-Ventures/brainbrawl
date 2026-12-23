import { CATEGORY_IDS } from '@quizcrown/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  QUICK_GAME,
  loadBest,
  loadSoloSettings,
  rateToday,
  recordGame,
  saveSoloSettings,
  soloSettings,
} from './storage';

const store = new Map<string, string>();
vi.stubGlobal('window', {
  localStorage: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  },
});
afterEach(() => {
  store.clear();
});

describe('Quick game (design guide §17)', () => {
  it('is 10 Mixed questions, 20 seconds, family-friendly, every topic but Faith', () => {
    expect(QUICK_GAME).toEqual({
      categories: CATEGORY_IDS.filter((id) => id !== 'faith'),
      difficulty: 'mixed',
      questionCount: 10,
      timeLimitMs: 20_000,
      familyFriendly: true,
    });
    expect(QUICK_GAME.categories).not.toContain('faith');
  });

  it('plays the last Choose once there is one', () => {
    expect(soloSettings()).toEqual(QUICK_GAME);
    const chosen = { ...QUICK_GAME, categories: ['science' as const], questionCount: 5 };
    saveSoloSettings(chosen);
    expect(loadSoloSettings()).toEqual(chosen);
    expect(soloSettings()).toEqual(chosen);
  });

  it('ignores settings storage made up or broken', () => {
    store.set('qc.solo.settings', '{"categories":["nope"],"difficulty":"mixed"}');
    expect(loadSoloSettings()).toBeNull();
    store.set('qc.solo.settings', 'not json');
    expect(soloSettings()).toEqual(QUICK_GAME);
  });
});

describe('best score, on this phone only', () => {
  it('has no best before the first game, then keeps the higher score per length', () => {
    expect(loadBest(10)).toBeNull();
    expect(recordGame('g1', 10, 5_000)).toEqual({ previous: null, best: 5_000 });
    expect(recordGame('g2', 10, 7_250)).toEqual({ previous: 5_000, best: 7_250 });
    expect(recordGame('g3', 10, 6_000)).toEqual({ previous: 7_250, best: 7_250 });
    expect(loadBest(10)).toBe(7_250);
    expect(loadBest(5)).toBeNull();
  });

  it('counts a game once, even when its results are shown again after a reload', () => {
    recordGame('g1', 10, 5_000);
    expect(recordGame('g2', 10, 9_000)).toEqual({ previous: 5_000, best: 9_000 });
    expect(recordGame('g2', 10, 9_000)).toEqual({ previous: 5_000, best: 9_000 });
  });
});

describe('the rating card', () => {
  it('asks after the first solo game of the day only', () => {
    expect(rateToday('g1', '2027-01-06')).toBe(true);
    expect(rateToday('g1', '2027-01-06')).toBe(true);
    expect(rateToday('g2', '2027-01-06')).toBe(false);
    expect(rateToday('g3', '2027-01-07')).toBe(true);
  });
});
