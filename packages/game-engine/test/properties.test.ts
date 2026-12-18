import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { classicV1, rankPlayers, scoreAnswer, type ScoreInput } from '../src';

const REVEALED = 1_700_000_000_000;

/** Any valid answer in a round of any host time limit, including misses and late answers. */
const anyInput = fc
  .record({
    limit: fc.constantFrom(...classicV1.game.timeLimitsMs),
    offset: fc.option(fc.integer({ min: -1_000, max: 32_000 }), { nil: null }),
    correct: fc.boolean(),
    streakBefore: fc.nat({ max: 30 }),
  })
  .map(({ limit, offset, correct, streakBefore }): ScoreInput => ({
    revealedAt: REVEALED,
    endsAt: REVEALED + limit,
    receivedAt: offset === null ? null : REVEALED + offset,
    correct,
    streakBefore,
  }));

describe('scoring properties', () => {
  it('keeps every part of a score within its bounds', async () => {
    await fc.assert(
      fc.property(anyInput, (input) => {
        const r = scoreAnswer(classicV1, input);
        expect(r.speedPoints).toBeGreaterThanOrEqual(0);
        expect(r.speedPoints).toBeLessThanOrEqual(500);
        expect(r.streakPoints).toBeGreaterThanOrEqual(0);
        expect(r.streakPoints).toBeLessThanOrEqual(500);
        expect(Number.isInteger(r.points)).toBe(true);
        if (r.outcome === 'correct') {
          expect(r.points).toBeGreaterThanOrEqual(1000);
          expect(r.points).toBeLessThanOrEqual(2000);
          expect(r.points).toBe(1000 + r.speedPoints + r.streakPoints);
        } else {
          expect(r.points).toBe(0);
          expect(r.streak).toBe(0);
        }
      }),
    );
  });

  it('never scores a faster answer lower than a slower one', async () => {
    await fc.assert(
      fc.property(anyInput, fc.integer({ min: 0, max: 5_000 }), (input, delay) => {
        fc.pre(input.receivedAt !== null);
        const fast = scoreAnswer(classicV1, input);
        const slow = scoreAnswer(classicV1, {
          ...input,
          receivedAt: input.receivedAt + delay,
        });
        expect(fast.points).toBeGreaterThanOrEqual(slow.points);
      }),
    );
  });

  it('is deterministic', async () => {
    await fc.assert(
      fc.property(anyInput, (input) => {
        expect(scoreAnswer(classicV1, input)).toEqual(scoreAnswer(classicV1, input));
      }),
    );
  });
});

describe('ranking properties', () => {
  const players = fc.uniqueArray(
    fc.record({
      playerId: fc.string({ minLength: 1, maxLength: 4 }),
      score: fc.integer({ min: 0, max: 40_000 }),
      correctTMs: fc.integer({ min: 0, max: 600_000 }),
    }),
    { selector: (x) => x.playerId, maxLength: 12 },
  );

  it('ranks each player one more than the number of players strictly ahead', async () => {
    await fc.assert(
      fc.property(players, (list) => {
        for (const s of rankPlayers(list)) {
          const ahead = list.filter(
            (o) => o.score > s.score || (o.score === s.score && o.correctTMs < s.correctTMs),
          ).length;
          expect(s.rank).toBe(ahead + 1);
        }
      }),
    );
  });

  it('returns every player once, in non-decreasing rank order', async () => {
    await fc.assert(
      fc.property(players, (list) => {
        const standings = rankPlayers(list);
        expect(standings.map((s) => s.playerId).sort()).toEqual(list.map((p) => p.playerId).sort());
        for (let i = 1; i < standings.length; i++) {
          expect(standings[i]?.rank).toBeGreaterThanOrEqual(standings[i - 1]?.rank ?? 0);
        }
      }),
    );
  });
});
