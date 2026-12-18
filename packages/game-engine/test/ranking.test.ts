import { describe, expect, it } from 'vitest';
import { rankPlayers, type RankInput } from '../src';

const p = (playerId: string, score: number, correctTMs = 0): RankInput => ({
  playerId,
  score,
  correctTMs,
});
const ranks = (players: RankInput[]) =>
  rankPlayers(players).map(({ playerId, rank }) => `${String(rank)}:${playerId}`);

describe('rankPlayers (ADR-0005)', () => {
  it('orders by score, highest first', () => {
    expect(ranks([p('a', 1_000), p('b', 3_000), p('c', 2_000)])).toEqual(['1:b', '2:c', '3:a']);
  });

  it('breaks ties by total t on correct answers, lowest first', () => {
    expect(ranks([p('a', 2_000, 9_000), p('b', 2_000, 4_000)])).toEqual(['1:b', '2:a']);
  });

  it('lets players still tied share a rank, then skips (1, 1, 3)', () => {
    expect(ranks([p('c', 1_000), p('b', 2_000, 500), p('a', 2_000, 500)])).toEqual([
      '1:a',
      '1:b',
      '3:c',
    ]);
  });

  it('gives fast wrong answers no advantage: only correct-answer time counts', () => {
    // Both scored 1,000 from one correct answer in 3 s; "fast" also guessed wrong quickly,
    // which isn't in correctTMs, so the tie stands.
    expect(ranks([p('fast', 1_000, 3_000), p('slow', 1_000, 3_000)])).toEqual(['1:fast', '1:slow']);
  });

  it('ranks an all-zero game as one shared first place', () => {
    expect(ranks([p('a', 0), p('b', 0), p('c', 0)])).toEqual(['1:a', '1:b', '1:c']);
  });

  it('handles one player and no players', () => {
    expect(ranks([p('solo', 500)])).toEqual(['1:solo']);
    expect(rankPlayers([])).toEqual([]);
  });

  it('does not depend on input order', () => {
    const players = [p('d', 1_000, 10), p('a', 2_000, 5), p('c', 1_000, 10), p('b', 3_000, 1)];
    expect(rankPlayers(players)).toEqual(rankPlayers([...players].reverse()));
  });

  it('does not mutate its input', () => {
    const players = [p('b', 1), p('a', 2)];
    rankPlayers(players);
    expect(players.map((x) => x.playerId)).toEqual(['b', 'a']);
  });
});
