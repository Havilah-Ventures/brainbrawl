import { describe, expect, it } from 'vitest';
import { classicV1, classicV2, closeRound, type PlayerState, type SubmittedAnswer } from '../src';
import { players, round, state } from './helpers';

const R = round(1);
/** An answer t ms after reveal, before the 250 ms grace is taken off. */
const at = (playerId: string, choice: number, afterRevealMs: number): SubmittedAnswer => ({
  playerId,
  choice,
  receivedAt: R.revealedAt + afterRevealMs,
});
const close = (input: {
  players: PlayerState[];
  answers: SubmittedAnswer[];
  roundNo?: number;
  questionCount?: number;
  eligible?: string[];
}) =>
  closeRound({
    ruleset: classicV1,
    questionCount: input.questionCount ?? 10,
    round: round(input.roundNo ?? 1),
    players: input.players,
    answers: input.answers,
    ...(input.eligible ? { eligible: input.eligible } : {}),
  });

describe('closeRound', () => {
  it('scores everyone correct: points, streaks, ranks by speed, and the all-correct moment', () => {
    const out = close({
      players: players(3),
      answers: [at('p1', 2, 10_250), at('p2', 2, 250), at('p3', 2, 5_250)],
    });
    expect(out.results.map((r) => [r.playerId, r.outcome, r.points])).toEqual([
      ['p1', 'correct', 1250],
      ['p2', 'correct', 1500],
      ['p3', 'correct', 1375],
    ]);
    expect(
      out.players.map((p) => [p.playerId, p.score, p.streak, p.correctCount, p.rank, p.prevRank]),
    ).toEqual([
      ['p1', 1250, 1, 1, 3, null],
      ['p2', 1500, 1, 1, 1, null],
      ['p3', 1375, 1, 1, 2, null],
    ]);
    expect(out.summary).toEqual({ counts: [0, 0, 3, 0], gotIt: 3, moment: { kind: 'allCorrect' } });
  });

  it('scores everyone wrong: no points, streaks reset, everyone still tied', () => {
    const before = [
      state('p1', { streak: 4, score: 5000 }),
      state('p2', { streak: 2, score: 5000 }),
    ];
    const out = close({ players: before, answers: [at('p1', 0, 1000), at('p2', 3, 1000)] });
    expect(out.players.map((p) => [p.score, p.streak, p.bestStreak])).toEqual([
      [5000, 0, 0],
      [5000, 0, 0],
    ]);
    expect(out.summary).toEqual({ counts: [1, 0, 0, 1], gotIt: 0, moment: null });
  });

  // Phase A B3: before a player's first round their rank is a placeholder, so the first
  // standings show no movement.
  it('shows no rank movement on the first standings', () => {
    const out = close({ players: players(3), answers: [at('p3', 2, 250), at('p1', 0, 250)] });
    expect(out.players.map((p) => p.prevRank)).toEqual([null, null, null]);
    expect(out.summary.moment).toBeNull();
  });

  it('records the previous rank from the second round on', () => {
    const before = [state('p1', { rank: 1, score: 1500 }), state('p2', { rank: 2, score: 0 })];
    const out = close({ players: before, roundNo: 2, answers: [at('p2', 2, 250)] });
    expect(out.players.map((p) => [p.playerId, p.rank, p.prevRank])).toEqual([
      ['p1', 1, 1],
      ['p2', 1, 2],
    ]);
  });

  it("shows no movement on a late joiner's first round, and movement for everyone else", () => {
    const before = [
      state('p1', { rank: 1, score: 3000 }),
      state('p2', { rank: 2, score: 0, firstRoundNo: 3 }),
    ];
    const out = close({ players: before, roundNo: 3, answers: [at('p2', 2, 250)] });
    expect(out.players.map((p) => [p.playerId, p.prevRank])).toEqual([
      ['p1', 1],
      ['p2', null],
    ]);
  });

  it('keeps the best streak when a streak breaks', () => {
    const out = close({ players: [state('p1', { streak: 4, bestStreak: 4 })], answers: [] });
    expect(out.players[0]).toMatchObject({ streak: 0, bestStreak: 4 });
  });

  it('treats nobody answering as everyone missed', () => {
    const out = close({ players: players(2), answers: [] });
    expect(out.results.map((r) => r.outcome)).toEqual(['missed', 'missed']);
    expect(out.summary).toEqual({ counts: [0, 0, 0, 0], gotIt: 0, moment: null });
  });

  it('works with one player', () => {
    const out = close({ players: players(1), answers: [at('p1', 2, 250)] });
    expect(out.players[0]).toMatchObject({ score: 1500, rank: 1 });
    expect(out.summary.moment).toEqual({ kind: 'allCorrect' });
  });

  it('handles a full room of 12 with mixed answers', () => {
    const answers = players(12)
      .slice(0, 10)
      .map((p, i) => at(p.playerId, i % 4, 250 + i * 1000));
    const out = close({ players: players(12), answers });
    expect(out.results).toHaveLength(12);
    expect(out.summary.counts).toEqual([3, 3, 2, 2]);
    expect(out.summary.gotIt).toBe(2);
    expect(out.players.filter((p) => p.rank === 1)).toHaveLength(1);
  });

  it('accepts an answer within the acceptance grace with no speed points, and scores a later one as late', () => {
    const out = close({ players: players(2), answers: [at('p1', 2, 20_300), at('p2', 2, 20_600)] });
    expect(out.results.map((r) => [r.outcome, r.points])).toEqual([
      ['correct', 1000],
      ['late', 0],
    ]);
    expect(out.summary.counts).toEqual([0, 0, 1, 0]);
  });

  describe('a late joiner from round 4', () => {
    const before = [
      state('p1', { score: 4000, streak: 3, rank: 1 }),
      state('late', { firstRoundNo: 4, rank: 2 }),
    ];

    it('sits out earlier rounds untouched, with no result', () => {
      const out = close({ roundNo: 3, players: before, answers: [at('p1', 2, 250)] });
      expect(out.results.map((r) => r.playerId)).toEqual(['p1']);
      expect(out.players[1]).toMatchObject({ score: 0, streak: 0, firstRoundNo: 4 });
    });

    it('plays from round 4 and is ranked with everyone', () => {
      const out = close({ roundNo: 4, players: before, answers: [at('late', 2, 250)] });
      expect(out.players.map((p) => [p.playerId, p.score, p.rank])).toEqual([
        ['p1', 4000, 1],
        ['late', 1500, 2],
      ]);
    });

    it('refuses an answer from them before their first round', () => {
      expect(() => close({ roundNo: 3, players: before, answers: [at('late', 2, 250)] })).toThrow(
        RangeError,
      );
    });
  });

  it('only counts eligible players for "Everyone got it!"', () => {
    const answers = [at('p1', 2, 250), at('p2', 2, 250)];
    expect(close({ players: players(3), answers }).summary.moment?.kind).not.toBe('allCorrect');
    expect(close({ players: players(3), answers, eligible: ['p1', 'p2'] }).summary.moment).toEqual({
      kind: 'allCorrect',
    });
    expect(close({ players: players(3), answers: [], eligible: [] }).summary.moment).toBeNull();
  });

  it('records halftime ranks after round ⌊n/2⌋ only', () => {
    const answers = [at('p2', 2, 250)];
    expect(
      close({ roundNo: 4, players: players(2), answers }).players.map((p) => p.halftimeRank),
    ).toEqual([null, null]);
    expect(
      close({ roundNo: 5, players: players(2), answers }).players.map((p) => p.halftimeRank),
    ).toEqual([2, 1]);
    expect(
      close({ roundNo: 2, questionCount: 5, players: players(2), answers }).players.map(
        (p) => p.halftimeRank,
      ),
    ).toEqual([2, 1]);
  });

  it('schedules the next round from the ruleset pacing', () => {
    const out = close({ roundNo: 3, players: players(2), answers: [] });
    expect(out.next).toEqual({ kind: 'round', roundNo: 4 });
    expect(out.schedule).toEqual({ introDelayMs: 10_000, introMs: 3_000, timeLimitMs: 20_000 });
  });

  it("schedules from the game's own pace when it has one (ADR-0034)", () => {
    const out = closeRound({
      ruleset: classicV2,
      questionCount: 10,
      round: round(3),
      players: players(2),
      answers: [],
      pacing: classicV2.paces?.relaxed ?? classicV2.pacing,
    });
    expect(out.schedule).toEqual({ introDelayMs: 10_000, introMs: 3_000, timeLimitMs: 20_000 });
    const quick = closeRound({
      ruleset: classicV2,
      questionCount: 10,
      round: round(3),
      players: players(2),
      answers: [],
    });
    expect(quick.schedule).toEqual({ introDelayMs: 5_500, introMs: 1_500, timeLimitMs: 20_000 });
  });

  it('finishes the game after the last round, with awards', () => {
    const before = [state('p1', { score: 9000, correctCount: 9, correctTMs: 27_000 }), state('p2')];
    const out = close({ roundNo: 10, players: before, answers: [at('p1', 2, 250)] });
    expect(out.schedule).toBeNull();
    expect(out.next).toEqual({
      kind: 'finish',
      awards: [
        { kind: 'brainiac', playerId: 'p1', score: 10_500 },
        { kind: 'speed', playerId: 'p1', avgTMs: 2700 },
      ],
    });
  });

  it('does not change its input', () => {
    const before = players(2);
    const copy = structuredClone(before);
    close({ players: before, answers: [at('p1', 2, 250)] });
    expect(before).toEqual(copy);
  });

  it.each<[string, Partial<Parameters<typeof closeRound>[0]>]>([
    ['round 0', { round: round(0) }],
    ['a round after the last', { round: round(11) }],
    [
      'an end time that does not match the time limit',
      { round: { ...round(1), endsAt: R.endsAt + 1 } },
    ],
    ['a correct choice outside 0–3', { round: { ...round(1), correctChoice: 4 } }],
    ['a duplicate player', { players: [state('p1'), state('p1')] }],
    ['an answer from someone not in the game', { answers: [at('ghost', 2, 250)] }],
    ['two answers from one player', { answers: [at('p1', 2, 250), at('p1', 1, 300)] }],
    ['a choice outside 0–3', { answers: [at('p1', 4, 250)] }],
    ['an eligible player not in the round', { eligible: ['ghost'] }],
  ])('refuses %s', (_name, change) => {
    expect(() =>
      closeRound({
        ruleset: classicV1,
        questionCount: 10,
        round: round(1),
        players: players(2),
        answers: [],
        ...change,
      }),
    ).toThrow(RangeError);
  });
});
