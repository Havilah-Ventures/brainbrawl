import { describe, expect, it } from 'vitest';
import { firstEligibleRound, latePlayerState } from '../src';
import { state } from './helpers';

const rounds = (introAts: (number | null)[]) =>
  introAts.map((introAt, i) => ({ roundNo: i + 1, introAt }));

describe('firstEligibleRound', () => {
  it('before round 1’s intro: round 1', () => {
    expect(firstEligibleRound(rounds([1000, null, null]), 999)).toBe(1);
  });

  it('once an intro has started (including its first instant): the next round', () => {
    expect(firstEligibleRound(rounds([1000, null, null]), 1000)).toBe(2);
    expect(firstEligibleRound(rounds([1000, null, null]), 5000)).toBe(2);
  });

  it('during a later round: the round after it', () => {
    expect(firstEligibleRound(rounds([0, 100, 200, null]), 250)).toBe(4);
  });

  it('once the last intro has started: none (wait for the rematch)', () => {
    expect(firstEligibleRound(rounds([0, 100, 200]), 200)).toBeNull();
  });

  it('does not depend on the order rounds are given in', () => {
    expect(firstEligibleRound([...rounds([0, 100, null])].reverse(), 150)).toBe(3);
  });
});

describe('latePlayerState', () => {
  it('ties with anyone on 0, or comes last, without moving anyone else', () => {
    const players = [
      state('a', { score: 3000, correctTMs: 900, rank: 1 }),
      state('b', { score: 1000, correctTMs: 400, rank: 2 }),
      state('c', { rank: 3 }),
    ];
    expect(latePlayerState(players, 'z', 4)).toMatchObject({
      playerId: 'z',
      firstRoundNo: 4,
      score: 0,
      rank: 3,
    });
    expect(latePlayerState(players.slice(0, 2), 'z', 4).rank).toBe(3);
  });

  it('refuses a player already in the game', () => {
    expect(() => latePlayerState([state('a')], 'a', 2)).toThrow(RangeError);
  });
});
