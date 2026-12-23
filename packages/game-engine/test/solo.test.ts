import { describe, expect, it } from 'vitest';
import {
  classicV1,
  closeRound,
  computeAwards,
  planGame,
  type CandidateQuestion,
  type PlayerState,
} from '../src';
import { worldSplit } from '../src/display';
import { dailyV1 } from '../src/rulesets';
import { round, settings } from './helpers';

// Solo play (ADR-0031): a room of one on the same rules. Nothing new in the engine; these tests
// pin that a one-player game plans, scores and finishes exactly as a room's does.

const candidates: CandidateQuestion[] = Array.from({ length: 12 }, (_, i) => ({
  id: `q${String(i + 1)}`,
  categoryId: 'science',
  difficulty: 'medium',
  ageRating: 'all',
  regions: ['global'],
  lastSeenAt: null,
}));

describe('a solo game', () => {
  it('plans for one player, starting at round 1', () => {
    const plan = planGame({
      ruleset: classicV1,
      settings: settings({ questionCount: 10, categories: ['science'] }),
      seed: 9,
      candidates,
      players: ['me'],
    });
    expect(plan.rounds).toHaveLength(10);
    expect(plan.players.map((p) => [p.playerId, p.firstRoundNo, p.rank])).toEqual([['me', 1, 1]]);
  });

  it('scores each round by classic@v1, as in a room', () => {
    let players: PlayerState[] = [
      {
        playerId: 'me',
        firstRoundNo: 1,
        score: 0,
        streak: 0,
        bestStreak: 0,
        correctCount: 0,
        correctTMs: 0,
        rank: 1,
        prevRank: null,
        halftimeRank: null,
      },
    ];
    const outcomes: string[] = [];
    // Right at once, right at 10 s, wrong, missed, right at once.
    const plays: (readonly [number | null, number])[] = [
      [2, 250],
      [2, 10_250],
      [0, 1_000],
      [null, 0],
      [2, 250],
    ];
    for (const [i, [choice, after]] of plays.entries()) {
      const r = round(i + 1);
      const out = closeRound({
        ruleset: classicV1,
        questionCount: 5,
        round: r,
        players,
        answers:
          choice === null ? [] : [{ playerId: 'me', choice, receivedAt: r.revealedAt + after }],
      });
      outcomes.push(out.results[0]?.outcome ?? 'none');
      players = out.players;
    }
    expect(outcomes).toEqual(['correct', 'correct', 'wrong', 'missed', 'correct']);
    const [me] = players;
    // 1,500 (full speed) + 1,350 (half speed, streak 2) + 0 + 0 + 1,500 (streak reset to 1).
    expect(me).toMatchObject({ correctCount: 3, bestStreak: 2, streak: 1, rank: 1 });
    expect(me?.score).toBe(1500 + 1250 + 100 + 1500);
  });

  it('finishes with the usual awards for one player, which solo results leave unshown', () => {
    const me: PlayerState = {
      playerId: 'me',
      firstRoundNo: 1,
      score: 4350,
      streak: 1,
      bestStreak: 2,
      correctCount: 3,
      correctTMs: 10_500,
      rank: 1,
      prevRank: 1,
      halftimeRank: 1,
    };
    expect(computeAwards(classicV1, [me]).map((a) => a.kind)).toContain('brainiac');
  });
});

describe('the world card on a solo reveal', () => {
  it('rounds the world by the Daily rules, from the display entry, and shows nothing under 50', () => {
    const world = (picks: number[]) => worldSplit(dailyV1, { picks, missed: 0, correct: 0 });
    expect(world([10, 39, 0, 0])).toEqual({ kind: 'first' });
    expect(world([12, 30, 5, 3])).toMatchObject({
      kind: 'split',
      percent: 24,
      only: true,
      mostGuessed: 1,
    });
  });
});
