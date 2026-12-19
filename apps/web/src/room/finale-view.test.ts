import type { StandingEntry } from '@brainbrawl/contracts';
import { describe, expect, it } from 'vitest';
import { podiumPlaces, reactionFor } from './finale-view';

const entry = (playerId: string, rank: number, score: number): StandingEntry => ({
  playerId,
  rank,
  prevRank: rank,
  score,
  streak: 0,
  rightAnswers: 0,
  bestStreak: 0,
});

describe('podiumPlaces', () => {
  it('puts the top three on their pedestals', () => {
    const places = podiumPlaces([
      entry('a', 1, 900),
      entry('b', 2, 800),
      entry('c', 3, 700),
      entry('d', 4, 600),
    ]);
    expect(places.map((p) => p.map((e) => e.playerId))).toEqual([['a'], ['b'], ['c']]);
  });

  it('lets tied players share a pedestal and skips the empty one', () => {
    const places = podiumPlaces([entry('a', 1, 900), entry('b', 1, 900), entry('c', 3, 700)]);
    expect(places.map((p) => p.map((e) => e.playerId))).toEqual([['a', 'b'], ['c']]);
  });

  it('shows only 1st and 2nd with two players', () => {
    expect(podiumPlaces([entry('a', 1, 900), entry('b', 2, 100)])).toHaveLength(2);
  });
});

describe('reactionFor', () => {
  const standings = [entry('a', 1, 14210), entry('b', 2, 12480), entry('c', 3, 11905)];

  it('crowns the winner', () => {
    expect(reactionFor(standings, 'a')).toEqual({ kind: 'win' });
  });

  it('measures a near miss in 2nd from the winner', () => {
    expect(reactionFor(standings, 'b')).toEqual({ kind: 'close', gap: 1730, leaderId: 'a' });
  });

  it('cheers everyone else, and anyone not in the standings', () => {
    expect(reactionFor(standings, 'c')).toEqual({ kind: 'other' });
    expect(reactionFor(standings, 'z')).toEqual({ kind: 'other' });
  });
});
