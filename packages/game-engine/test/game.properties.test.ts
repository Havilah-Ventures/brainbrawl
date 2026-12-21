import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { capKeys, regionCap } from '@quizcrown/contracts/regions';
import {
  classicV1,
  closeRound,
  newPlayerState,
  planGame,
  type CandidateQuestion,
  type PlayerState,
  type SubmittedAnswer,
} from '../src';
import { settings } from './helpers';

const REVEALED = 1_700_000_000_000;
const LIMIT = 20_000;

/** A whole game: for each round, each player's answer (slot and delay) or a miss. */
const anyGame = fc
  .record({ playerCount: fc.integer({ min: 1, max: 12 }), questionCount: fc.constantFrom(5, 10) })
  .chain(({ playerCount, questionCount }) =>
    fc.record({
      playerCount: fc.constant(playerCount),
      questionCount: fc.constant(questionCount),
      rounds: fc.array(
        fc.record({
          correctChoice: fc.integer({ min: 0, max: 3 }),
          answers: fc.array(
            fc.option(
              fc.record({
                choice: fc.integer({ min: 0, max: 3 }),
                delay: fc.integer({ min: 0, max: LIMIT + 400 }),
              }),
              {
                nil: null,
              },
            ),
            { minLength: playerCount, maxLength: playerCount },
          ),
        }),
        { minLength: questionCount, maxLength: questionCount },
      ),
    }),
  );

function playGame(game: {
  playerCount: number;
  questionCount: number;
  rounds: { correctChoice: number; answers: ({ choice: number; delay: number } | null)[] }[];
}) {
  let players: PlayerState[] = Array.from({ length: game.playerCount }, (_, i) =>
    newPlayerState(`p${String(i)}`),
  );
  const pointsBy = new Map<string, number>();
  const outcomes = [];
  for (const [i, r] of game.rounds.entries()) {
    const answers: SubmittedAnswer[] = r.answers.flatMap((a, j) =>
      a === null
        ? []
        : [{ playerId: `p${String(j)}`, choice: a.choice, receivedAt: REVEALED + a.delay }],
    );
    const out = closeRound({
      ruleset: classicV1,
      questionCount: game.questionCount,
      round: {
        roundNo: i + 1,
        revealedAt: REVEALED,
        endsAt: REVEALED + LIMIT,
        timeLimitMs: LIMIT,
        correctChoice: r.correctChoice,
      },
      players,
      answers,
    });
    for (const res of out.results)
      pointsBy.set(res.playerId, (pointsBy.get(res.playerId) ?? 0) + res.points);
    players = out.players;
    outcomes.push(out);
  }
  return { players, pointsBy, outcomes };
}

describe('game properties', () => {
  it('total score always equals the sum of round points', async () => {
    await fc.assert(
      fc.property(anyGame, (game) => {
        const { players, pointsBy } = playGame(game);
        for (const p of players) expect(p.score).toBe(pointsBy.get(p.playerId) ?? 0);
      }),
    );
  });

  it('keeps ranks a valid ordering after every round, and ends with a finish', async () => {
    await fc.assert(
      fc.property(anyGame, (game) => {
        const { outcomes } = playGame(game);
        for (const out of outcomes) {
          for (const p of out.players) {
            const ahead = out.players.filter(
              (o) => o.score > p.score || (o.score === p.score && o.correctTMs < p.correctTMs),
            ).length;
            expect(p.rank).toBe(ahead + 1);
          }
        }
        expect(outcomes.at(-1)?.next.kind).toBe('finish');
        expect(outcomes.slice(0, -1).every((o) => o.next.kind === 'round')).toBe(true);
      }),
    );
  });

  it('closeRound is deterministic for the same input', async () => {
    await fc.assert(
      fc.property(anyGame, (game) => {
        expect(playGame(game)).toEqual(playGame(game));
      }),
    );
  });

  it('planGame is deterministic, never repeats a question, and keeps 1 in 10 per region', async () => {
    const pool: CandidateQuestion[] = Array.from({ length: 40 }, (_, i) => ({
      id: `q${String(i)}`,
      categoryId: i % 2 ? 'general' : 'science',
      difficulty: (['easy', 'medium', 'hard'] as const)[i % 3] ?? 'easy',
      ageRating: i % 5 ? 'all' : 'adult',
      // Every seventh question needs one country's knowledge; NG and GH share a region.
      regions: i % 7 ? ['global'] : [(['NG', 'GH', 'JP'] as const)[i % 3] ?? 'NG'],
      lastSeenAt: i % 4 ? null : i * 1000,
    }));
    await fc.assert(
      fc.property(
        fc.integer(),
        fc.constantFrom(5, 10, 15, 20),
        fc.constantFrom('easy', 'mixed', 'hard'),
        fc.boolean(),
        (seed, questionCount, difficulty, familyFriendly) => {
          const input = {
            ruleset: classicV1,
            settings: settings({
              categories: ['general', 'science'],
              questionCount,
              difficulty,
              familyFriendly,
            }),
            seed,
            candidates: pool,
            players: ['a', 'b'],
          };
          const plan = planGame(input);
          expect(planGame(input)).toEqual(plan);
          expect(new Set(plan.rounds.map((r) => r.questionId)).size).toBe(questionCount);
          const keys = plan.rounds.flatMap((r) =>
            capKeys(pool.find((c) => c.id === r.questionId)?.regions ?? []),
          );
          for (const key of new Set(keys)) {
            expect(keys.filter((k) => k === key).length).toBeLessThanOrEqual(
              regionCap(questionCount),
            );
          }
        },
      ),
    );
  });
});
