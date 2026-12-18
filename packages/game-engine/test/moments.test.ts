import { describe, expect, it } from 'vitest';
import { classicV1, pickMoment } from '../src';
import { state } from './helpers';

const pick = (allCorrect: boolean, ...players: ReturnType<typeof state>[]) =>
  pickMoment(classicV1, { allCorrect, players });

describe('pickMoment', () => {
  it('everyone correct beats any climb or streak', () => {
    expect(pick(true, state('a', { prevRank: 5, rank: 1, streak: 6 }))).toEqual({
      kind: 'allCorrect',
    });
  });

  it('a climb of 2 places or more beats a streak', () => {
    expect(
      pick(false, state('a', { prevRank: 4, rank: 2 }), state('b', { rank: 1, streak: 6 })),
    ).toEqual({
      kind: 'climb',
      playerId: 'a',
      places: 2,
    });
  });

  it('a climb of 1 place is not a moment', () => {
    expect(pick(false, state('a', { prevRank: 2, rank: 1 }))).toBeNull();
  });

  it('the biggest climb wins; equal climbs go to the better rank', () => {
    expect(
      pick(
        false,
        state('a', { prevRank: 6, rank: 3 }),
        state('b', { prevRank: 5, rank: 2 }),
        state('c', { prevRank: 8, rank: 4 }),
      ),
    ).toEqual({
      kind: 'climb',
      playerId: 'c',
      places: 4,
    });
    expect(
      pick(false, state('a', { prevRank: 6, rank: 3 }), state('b', { prevRank: 5, rank: 2 })),
    ).toMatchObject({ playerId: 'b' });
  });

  it('a player without a previous rank is not a climber', () => {
    expect(pick(false, state('a', { prevRank: null, rank: 1 }))).toBeNull();
  });

  it('a streak of 3 or more; the longest wins, ties to the better rank, then player id', () => {
    expect(pick(false, state('a', { streak: 2 }))).toBeNull();
    expect(
      pick(false, state('a', { streak: 3, rank: 2 }), state('b', { streak: 5, rank: 3 })),
    ).toEqual({
      kind: 'streak',
      playerId: 'b',
      streak: 5,
    });
    expect(
      pick(false, state('a', { streak: 4, rank: 2 }), state('b', { streak: 4, rank: 1 })),
    ).toMatchObject({ playerId: 'b' });
    expect(
      pick(false, state('b', { streak: 4, rank: 1 }), state('a', { streak: 4, rank: 1 })),
    ).toMatchObject({ playerId: 'a' });
  });

  it('no qualifying player means no moment', () => {
    expect(pick(false)).toBeNull();
  });
});
