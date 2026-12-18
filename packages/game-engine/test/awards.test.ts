import { describe, expect, it } from 'vitest';
import { classicV1, computeAwards } from '../src';
import { state } from './helpers';

const kinds = (players: ReturnType<typeof state>[]) =>
  computeAwards(classicV1, players).map((a) => a.kind);
const award = (kind: string, players: ReturnType<typeof state>[]) =>
  computeAwards(classicV1, players).find((a) => a.kind === kind);

describe('computeAwards', () => {
  it('Brainiac goes to the winner, but not for 0 points', () => {
    expect(
      award('brainiac', [state('a', { rank: 2, score: 10 }), state('b', { rank: 1, score: 20 })]),
    ).toEqual({
      kind: 'brainiac',
      playerId: 'b',
      score: 20,
    });
    expect(award('brainiac', [state('a'), state('b')])).toBeUndefined();
  });

  it('Brainiac with a shared first place goes to the lower player id', () => {
    expect(award('brainiac', [state('b', { score: 5 }), state('a', { score: 5 })])).toMatchObject({
      playerId: 'a',
    });
  });

  it('Speed Demon needs 3 correct, not 2, and picks the lowest mean t', () => {
    expect(award('speed', [state('a', { correctCount: 2, correctTMs: 2000 })])).toBeUndefined();
    expect(
      award('speed', [
        state('a', { correctCount: 3, correctTMs: 9000, rank: 1 }),
        state('b', { correctCount: 4, correctTMs: 10_000, rank: 2 }),
      ]),
    ).toEqual({ kind: 'speed', playerId: 'b', avgTMs: 2500 });
  });

  it('Speed Demon ties go to the better rank', () => {
    expect(
      award('speed', [
        state('a', { correctCount: 3, correctTMs: 9000, rank: 2 }),
        state('b', { correctCount: 3, correctTMs: 9000, rank: 1 }),
      ]),
    ).toMatchObject({ playerId: 'b' });
  });

  it('Comeback King needs a gain of 2 places, not 1, and takes the biggest', () => {
    expect(award('comeback', [state('a', { halftimeRank: 2, rank: 1 })])).toBeUndefined();
    expect(
      award('comeback', [
        state('a', { halftimeRank: 4, rank: 2 }),
        state('b', { halftimeRank: 6, rank: 3 }),
      ]),
    ).toEqual({
      kind: 'comeback',
      playerId: 'b',
      from: 6,
      to: 3,
    });
  });

  it('Comeback King skips players who joined after halftime', () => {
    expect(award('comeback', [state('a', { halftimeRank: null, rank: 1 })])).toBeUndefined();
  });

  it('Unlucky Genius needs 4 players, not 3', () => {
    const three = [
      state('a', { rank: 1 }),
      state('b', { rank: 2 }),
      state('c', { rank: 4, correctCount: 5 }),
    ];
    expect(award('unlucky', three)).toBeUndefined();
    expect(award('unlucky', [...three, state('d', { rank: 3 })])).toEqual({
      kind: 'unlucky',
      playerId: 'c',
      correct: 5,
      place: 4,
    });
  });

  it('Unlucky Genius picks the most correct outside the top 3, tie-break lower total t', () => {
    const top = [
      state('a', { rank: 1, correctCount: 9 }),
      state('b', { rank: 2 }),
      state('c', { rank: 3 }),
    ];
    expect(
      award('unlucky', [
        ...top,
        state('d', { rank: 4, correctCount: 6, correctTMs: 30_000 }),
        state('e', { rank: 5, correctCount: 6, correctTMs: 20_000 }),
      ]),
    ).toMatchObject({ playerId: 'e', correct: 6, place: 5 });
  });

  it('Unlucky Genius never goes to the top 3, even with the most correct answers', () => {
    const players = [
      state('a', { rank: 1 }),
      state('b', { rank: 2 }),
      state('c', { rank: 3, correctCount: 9 }),
      state('d', { rank: 4, correctCount: 2 }),
    ];
    expect(award('unlucky', players)).toMatchObject({ playerId: 'd', place: 4 });
  });

  it('Unlucky Genius needs at least one correct answer', () => {
    const four = [
      state('a', { rank: 1 }),
      state('b', { rank: 2 }),
      state('c', { rank: 3 }),
      state('d', { rank: 4 }),
    ];
    expect(award('unlucky', four)).toBeUndefined();
  });

  it('one player can win several, in display order', () => {
    const players = [
      state('a', { rank: 1, score: 9000, correctCount: 8, correctTMs: 16_000, halftimeRank: 4 }),
      state('b', { rank: 2, score: 8000, correctCount: 8, correctTMs: 40_000, halftimeRank: 1 }),
    ];
    expect(kinds(players)).toEqual(['brainiac', 'speed', 'comeback']);
  });

  it('leaves every award out when nobody qualifies', () => {
    expect(kinds([state('a'), state('b')])).toEqual([]);
  });
});
