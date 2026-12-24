import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readDoneToday, rememberDoneToday } from './done-today';

describe("today's finished Daily on this phone", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
      },
    });
  });
  afterEach(() => {
    store.clear();
    vi.unstubAllGlobals();
  });

  it("keeps it until the player's midnight, then forgets it", () => {
    rememberDoneToday({ until: 1_000, correct: 6, points: 8_866, streak: 4 });
    expect(readDoneToday(999)).toEqual({ until: 1_000, correct: 6, points: 8_866, streak: 4 });
    expect(readDoneToday(1_000)).toBeNull();
  });

  it('ignores anything else in storage', () => {
    store.set('qc.daily.done', JSON.stringify({ until: 5_000, correct: 9, points: 1, streak: 1 }));
    expect(readDoneToday(0)).toBeNull();
    store.set('qc.daily.done', 'not json');
    expect(readDoneToday(0)).toBeNull();
  });
});
