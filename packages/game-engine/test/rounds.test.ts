import { Ruleset } from '@quizcrown/contracts';
import { describe, expect, it } from 'vitest';
import {
  classicV2,
  classicV3,
  closeRound,
  getRuleset,
  newPlayerState,
  scoreClosest,
  type PlayerState,
} from '../src';
import { players, round } from './helpers';

const T0 = 1_000_000;
const at = (ms: number) => T0 + 250 + ms; // after the speed grace

describe('classic@v3 (ADR-0037)', () => {
  it('matches the Ruleset contract, is published and frozen', () => {
    expect(Ruleset.safeParse(classicV3).success).toBe(true);
    expect(getRuleset({ id: 'classic', version: 3 })).toBe(classicV3);
    expect(Object.isFrozen(classicV3.closest)).toBe(true);
  });

  it('keeps classic@v2 points and pace for four answers', () => {
    expect(classicV3.scoring).toEqual(classicV2.scoring);
    expect(classicV3.pacing).toEqual(classicV2.pacing);
    expect(classicV3.paces).toEqual(classicV2.paces);
    expect(classicV3.game).toEqual(classicV2.game);
  });
});

describe('scoreClosest: closest@v1', () => {
  const base = { revealedAt: T0, endsAt: T0 + 20_000, streakBefore: 0, answer: 5_895 };
  const guess = (value: number, bestDistance: number, change = {}) =>
    scoreClosest(classicV3, { ...base, receivedAt: at(4_000), value, bestDistance, ...change });

  it('gives the closest guess 1,000 and continues the streak, with no speed bonus', () => {
    expect(guess(5_800, 95)).toEqual({
      outcome: 'correct',
      tMs: 4_000,
      speedPoints: 0,
      streakPoints: 0,
      points: 1_000,
      streak: 1,
      distance: 95,
      exactPoints: 0,
    });
    expect(guess(5_990, 95, { streakBefore: 2 })).toMatchObject({ points: 1_200, streak: 3 });
  });

  it('adds the exact bonus for the right number', () => {
    expect(guess(5_895, 0)).toMatchObject({ outcome: 'correct', points: 1_500, exactPoints: 500 });
  });

  it('gives others less the further they are, reaching 0 at 50% off', () => {
    // 1,000 off 5,895 is 16.96% off: 1,000 × (1 − 0.1696 / 0.5) = 660.7
    expect(guess(4_895, 95)).toMatchObject({ outcome: 'near', points: 661, streak: 0 });
    expect(guess(8_843, 95)).toMatchObject({ outcome: 'near', points: 0 }); // 50.0% off
    expect(guess(20_000, 95)).toMatchObject({ outcome: 'near', points: 0, distance: 14_105 });
  });

  it('measures an answer of 0 against 1, not 0', () => {
    expect(
      scoreClosest(classicV3, {
        ...base,
        answer: 0,
        receivedAt: at(0),
        value: 0.25,
        bestDistance: 0,
      }),
    ).toMatchObject({ outcome: 'near', points: 500 });
  });

  it('scores missed and late guesses 0', () => {
    expect(guess(1, 0, { receivedAt: null })).toMatchObject({ outcome: 'missed', distance: null });
    expect(guess(1, 0, { receivedAt: T0 + 20_501 })).toMatchObject({ outcome: 'late', points: 0 });
  });

  it('refuses impossible input', () => {
    expect(() =>
      scoreClosest(classicV2, { ...base, receivedAt: at(0), value: 1, bestDistance: 0 }),
    ).toThrow(/no closest rounds/);
    expect(() => guess(5_000, 900)).toThrow(/closer than bestDistance/);
    expect(() => guess(Number.NaN, 0)).toThrow(/finite/);
    expect(() => guess(1, -1)).toThrow(/finite/);
    expect(() => guess(1, 0, { endsAt: T0 })).toThrow(/endsAt/);
    expect(() => guess(1, 0, { streakBefore: -1 })).toThrow(/streakBefore/);
  });
});

describe('closeRound with classic@v3', () => {
  const game = (ps: PlayerState[], change: Record<string, unknown> = {}, answers = []) =>
    closeRound({
      ruleset: classicV3,
      questionCount: 10,
      round: round(),
      players: ps,
      answers,
      ...change,
    });

  it('scores a closest-number round from the closest accepted guess', () => {
    const out = game(players(3), {
      round: { ...round(), correctChoice: undefined, answer: 100 },
      answers: [
        { playerId: 'p1', value: 90, receivedAt: at(1_000) },
        { playerId: 'p2', value: 100, receivedAt: T0 + 30_000 }, // late: doesn't set the best
        { playerId: 'p3', value: 130, receivedAt: at(2_000) },
      ],
    });
    expect(out.results.map((r) => [r.outcome, r.points, r.distance])).toEqual([
      ['correct', 1_000, 10],
      ['late', 0, null],
      ['near', 400, 30],
    ]);
    expect(out.summary.counts).toEqual([0, 0, 0, 0]);
    expect(out.summary.gotIt).toBe(1);
  });

  it('scores a round nobody answered', () => {
    const out = game(players(2), { round: { ...round(), correctChoice: undefined, answer: 7 } });
    expect(out.results.map((r) => r.outcome)).toEqual(['missed', 'missed']);
  });

  it('multiplies every point of a double round, and says so', () => {
    const out = game(players(2), {
      round: { ...round(), multiplier: 2 },
      answers: [{ playerId: 'p1', choice: 2, receivedAt: at(0) }],
    });
    expect(out.results[0]).toMatchObject({ points: 3_000, speedPoints: 1_000, multiplier: 2 });
    expect(out.players[0]?.score).toBe(3_000);
  });

  it('multiplies the exact bonus too', () => {
    const out = game(players(1), {
      round: { ...round(), correctChoice: undefined, answer: 7, multiplier: 2 },
      answers: [{ playerId: 'p1', value: 7, receivedAt: at(0) }],
    });
    expect(out.results[0]).toMatchObject({ points: 3_000, exactPoints: 1_000 });
  });

  it('plays true or false with two answers', () => {
    const out = game(players(2), {
      round: { ...round(), correctChoice: 1, optionCount: 2 },
      answers: [
        { playerId: 'p1', choice: 1, receivedAt: at(0) },
        { playerId: 'p2', choice: 0, receivedAt: at(0) },
      ],
    });
    expect(out.summary.counts).toEqual([1, 1, 0, 0]);
    expect(() =>
      game(players(1), {
        round: { ...round(), correctChoice: 1, optionCount: 2 },
        answers: [{ playerId: 'p1', choice: 2, receivedAt: at(0) }],
      }),
    ).toThrow(/choice must be 0–1/);
  });

  it('tracks the new awards’ measures', () => {
    const out = game(players(3), {
      round: round(5), // halftime of 10
      answers: [
        { playerId: 'p1', choice: 2, receivedAt: at(1_200) },
        { playerId: 'p2', choice: 0, receivedAt: at(800) },
      ],
    });
    const [p1, p2, p3] = out.players;
    expect(p1).toMatchObject({
      answeredCount: 1,
      halftimeScore: p1?.score,
      fastestTMs: 1_200,
      fastestRoundNo: 5,
      boldCount: 1, // 1 of 3 right: most of the room got it wrong
    });
    expect(p2).toMatchObject({ answeredCount: 1, fastestTMs: null, boldCount: 0 });
    expect(p3).toMatchObject({ answeredCount: 0, halftimeScore: 0 });
  });

  it('keeps the fastest answer, and counts no bold round with fewer than 3 players', () => {
    const quick = { ...newPlayerState('p1'), fastestTMs: 500, fastestRoundNo: 2 };
    const out = game([quick, newPlayerState('p2')], {
      answers: [{ playerId: 'p1', choice: 2, receivedAt: at(900) }],
    });
    expect(out.players[0]).toMatchObject({ fastestTMs: 500, fastestRoundNo: 2, boldCount: 0 });
  });

  it('gives no Lightning for a typed number', () => {
    const out = game(players(1), {
      round: { ...round(), correctChoice: undefined, answer: 3 },
      answers: [{ playerId: 'p1', value: 3, receivedAt: at(100) }],
    });
    expect(out.players[0]?.fastestTMs).toBeNull();
  });

  it('times the next round as asked', () => {
    expect(game(players(1), { nextTimeLimitMs: 25_000 }).schedule?.timeLimitMs).toBe(25_000);
    expect(game(players(1)).schedule?.timeLimitMs).toBe(20_000);
  });

  it('refuses rounds that are neither kind, or both, and bad values', () => {
    const bad =
      (change: Record<string, unknown>, answers: unknown[] = []) =>
      () =>
        game(players(1), { round: { ...round(), ...change }, answers });
    expect(bad({ answer: 3 })).toThrow(/either correctChoice or answer/);
    expect(bad({ correctChoice: undefined })).toThrow(/either correctChoice or answer/);
    expect(bad({ correctChoice: undefined, answer: Infinity })).toThrow(/finite/);
    expect(bad({ optionCount: 3 })).toThrow(/optionCount/);
    expect(bad({ multiplier: 1.5 })).toThrow(/multiplier/);
    expect(bad({ multiplier: 0 })).toThrow(/multiplier/);
    expect(
      bad({ correctChoice: undefined, answer: 3 }, [
        { playerId: 'p1', choice: 1, receivedAt: at(0) },
      ]),
    ).toThrow(/finite value/);
    expect(bad({}, [{ playerId: 'p1', choice: 2, value: 4, receivedAt: at(0) }])).toThrow(
      /choice must/,
    );
    expect(() => game(players(1), { nextTimeLimitMs: 0 })).toThrow(/nextTimeLimitMs/);
  });
});

describe('closeRound with classic@v2 is unchanged', () => {
  it('adds none of the new fields', () => {
    const out = closeRound({
      ruleset: classicV2,
      questionCount: 10,
      round: round(),
      players: players(1),
      answers: [{ playerId: 'p1', choice: 2, receivedAt: at(0) }],
    });
    expect(Object.keys(out.results[0] ?? {}).sort()).toEqual(
      ['outcome', 'playerId', 'points', 'speedPoints', 'streak', 'streakPoints', 'tMs'].sort(),
    );
    expect(out.players[0]).toEqual({
      ...newPlayerState('p1'),
      score: 1_500,
      streak: 1,
      bestStreak: 1,
      correctCount: 1,
      correctTMs: 0,
      prevRank: null,
    });
  });
});
