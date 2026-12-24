import { TeamName } from '@quizcrown/contracts';
import { describe, expect, it } from 'vitest';
import {
  assertSettings,
  balanceTeams,
  classicV2,
  classicV3,
  computeAwards,
  drawTeamNames,
  emptyTeams,
  multiplierFor,
  planGame,
  planSurprises,
  rankTeams,
  scoreTeams,
  teamForLateJoiner,
  timeLimitFor,
  type CandidateQuestion,
  type PlayerRoundResult,
} from '../src';
import { leadChanged, leaderOf, nearMiss } from '../src/display';
import { settings, state } from './helpers';

describe('classic@v3 awards (ADR-0037)', () => {
  const kinds = (ps: ReturnType<typeof state>[], n = 10) =>
    computeAwards(classicV3, ps, n).map((a) => `${a.kind}:${a.playerId}`);

  it('gives at least 3 in a two-player game, to different players where possible', () => {
    const a = state('a', {
      rank: 1,
      score: 9_000,
      correctCount: 6,
      correctTMs: 12_000,
      answeredCount: 10,
      halftimeScore: 5_000,
      fastestTMs: 900,
      fastestRoundNo: 4,
    });
    const b = state('b', {
      rank: 2,
      score: 8_400,
      correctCount: 5,
      correctTMs: 14_000,
      answeredCount: 10,
      halftimeScore: 3_000,
      fastestTMs: 1_100,
      fastestRoundNo: 2,
    });
    // a: Brainiac; b: Photo Finish (600 behind); then a second pass for the third.
    expect(kinds([a, b])).toEqual(['brainiac:a', 'speed:a', 'photo:b']);
  });

  it('spreads awards across the room before repeating anyone, up to 5', () => {
    const ps = [
      state('a', { rank: 1, score: 9_000, correctCount: 6, correctTMs: 30_000, answeredCount: 10 }),
      state('b', { rank: 2, score: 8_800, correctCount: 6, correctTMs: 12_000, answeredCount: 10 }),
      state('c', { rank: 3, score: 6_000, halftimeRank: 6, fastestTMs: 700, fastestRoundNo: 3 }),
      state('d', {
        rank: 4,
        score: 5_000,
        boldCount: 2,
        halftimeScore: 0,
        correctCount: 4,
        correctTMs: 20_000,
      }),
      state('e', { rank: 5, score: 4_000, correctCount: 5, correctTMs: 1_000, answeredCount: 10 }),
      state('f', { rank: 6, score: 1_000 }),
    ];
    // Speed Demon goes to e (the fastest mean). Five is the most: Lightning (c, who has Comeback),
    // Late Bloomer, Unlucky Genius and Steady Hand are left out.
    expect(kinds(ps)).toEqual(['brainiac:a', 'speed:e', 'comeback:c', 'photo:b', 'bold:d']);
  });

  it('gives Steady Hand to the best-ranked player without an award', () => {
    const ps = [
      state('a', { rank: 1, score: 1_500, answeredCount: 5 }), // 2nd is too far for Photo Finish
      state('b', { rank: 2, score: 0, answeredCount: 5 }),
      state('c', { rank: 2, score: 0, answeredCount: 4 }),
    ];
    expect(kinds(ps, 5)).toEqual(['brainiac:a', 'steady:b']);
  });

  it('counts a late joiner’s questions from their first round', () => {
    expect(
      kinds([state('a', { rank: 1, score: 0, firstRoundNo: 3, answeredCount: 3 })], 5),
    ).toEqual(['steady:a']);
  });

  it('gives Late Bloomer, Lightning and Unlucky Genius by their rules', () => {
    const ps = [
      state('a', { rank: 1, score: 9_000, halftimeScore: 8_000 }),
      state('b', { rank: 2, score: 2_000, halftimeScore: 0 }),
      state('c', { rank: 3, score: 1_000, fastestTMs: 400, fastestRoundNo: 7 }),
      state('d', { rank: 4, score: 900, correctCount: 2, correctTMs: 9_000 }), // 2: no Speed Demon
    ];
    expect(computeAwards(classicV3, ps, 10)).toEqual([
      { kind: 'brainiac', playerId: 'a', score: 9_000 },
      { kind: 'lightning', playerId: 'c', tMs: 400, roundNo: 7 },
      { kind: 'bloomer', playerId: 'b', points: 2_000 },
      { kind: 'unlucky', playerId: 'd', correct: 2, place: 4 },
    ]);
  });

  it('needs second place within 1,000 points for Photo Finish', () => {
    const ps = [state('a', { rank: 1, score: 3_000 }), state('b', { rank: 2, score: 1_999 })];
    expect(kinds(ps)).toEqual(['brainiac:a']);
  });

  it('gives nothing to a lone player with no rule met, and no minimum alone', () => {
    expect(computeAwards(classicV3, [state('a')], 10)).toEqual([]);
    expect(computeAwards(classicV3, [state('a', { answeredCount: 10 })])).toEqual([]);
  });

  it('leaves classic@v2 awards as they were', () => {
    const ps = [state('a', { rank: 1, score: 5, answeredCount: 10 }), state('b', { rank: 2 })];
    expect(computeAwards(classicV2, ps, 10).map((a) => a.kind)).toEqual(['brainiac']);
  });
});

describe('planSurprises', () => {
  const plan = (change: Partial<Parameters<typeof planSurprises>[0]> = {}) =>
    planSurprises({
      ruleset: classicV3,
      questionCount: 10,
      seed: 7,
      enabled: true,
      crownMatch: false,
      ...change,
    });

  it('picks one double in 5–10 questions and two in 15–20, never first or last', () => {
    for (const [n, count] of [
      [5, 1],
      [10, 1],
      [15, 2],
      [20, 2],
    ] as const) {
      for (let seed = 0; seed < 50; seed++) {
        const p = plan({ questionCount: n, seed });
        expect(p.doubleRounds).toHaveLength(count);
        expect(p.doubleRounds.every((r) => r > 1 && r < n)).toBe(true);
        expect(p.crownRound).toBe(n);
      }
    }
  });

  it('replays from the seed', () => {
    expect(plan({ seed: 42 })).toEqual(plan({ seed: 42 }));
  });

  it('has none when off, in a crown match, or under classic@v2', () => {
    const none = { doubleRounds: [], crownRound: null, multiplier: 1 };
    expect(plan({ enabled: false })).toEqual(none);
    expect(plan({ crownMatch: true })).toEqual(none);
    expect(plan({ ruleset: classicV2 })).toEqual(none);
    expect(() => plan({ questionCount: 0 })).toThrow(/questionCount/);
  });

  it('plays no doubles beyond the longest tier, and multiplies doubles and the Crown Round', () => {
    expect(plan({ questionCount: 25 }).doubleRounds).toEqual([]);
    const p = { doubleRounds: [4], crownRound: 10, multiplier: 2 };
    expect([1, 4, 10].map((r) => multiplierFor(p, r))).toEqual([1, 2, 2]);
  });
});

describe('teams', () => {
  it('draws distinct names of our own from the seed', () => {
    const names = drawTeamNames(3, 4);
    expect(new Set(names).size).toBe(4);
    expect(names.every((n) => TeamName.options.includes(n))).toBe(true);
    expect(drawTeamNames(3, 4)).toEqual(names);
    expect(() => drawTeamNames(3, 9)).toThrow(/count/);
    expect(() => drawTeamNames(3, 0)).toThrow(/count/);
  });

  it('balances players so sizes differ by at most one', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    const teamOf = balanceTeams(ids, ['owls', 'foxes', 'comets'], 9);
    const sizes = ['owls', 'foxes', 'comets'].map(
      (t) => [...teamOf.values()].filter((v) => v === t).length,
    );
    expect(sizes.sort()).toEqual([2, 2, 3]);
    expect(() => balanceTeams(ids, ['owls'], 1)).toThrow(/2 teams/);
    expect(() => balanceTeams(['a', 'a'], ['owls', 'foxes'], 1)).toThrow(/Duplicate/);
  });

  it('sends a late joiner to the smallest team, the first among equals', () => {
    expect(
      teamForLateJoiner(
        new Map([
          ['owls', 3],
          ['foxes', 2],
          ['comets', 2],
        ]),
      ),
    ).toBe('foxes');
    expect(() => teamForLateJoiner(new Map())).toThrow(/No teams/);
    expect(
      emptyTeams(
        new Map([
          ['owls', 1],
          ['foxes', 0],
        ]),
      ),
    ).toEqual(['foxes']);
  });

  it('scores a team the average of its members in the round, so small teams can win', () => {
    const r = (playerId: string, points: number) => ({ playerId, points }) as PlayerRoundResult;
    const teams = scoreTeams({
      teams: [
        { teamId: 'owls', score: 0, rank: 1, prevRank: null },
        { teamId: 'foxes', score: 0, rank: 1, prevRank: null },
        { teamId: 'pines', score: 100, rank: 1, prevRank: null },
      ],
      teamOf: new Map([
        ['a', 'owls'],
        ['b', 'owls'],
        ['c', 'owls'],
        ['d', 'foxes'],
      ]),
      results: [r('a', 1_500), r('b', 0), r('c', 1_001), r('d', 1_200), r('x', 9_999)],
    });
    expect(teams).toEqual([
      { teamId: 'owls', score: 834, rank: 2, prevRank: 1 }, // 2,501 / 3, rounded
      { teamId: 'foxes', score: 1_200, rank: 1, prevRank: 1 },
      { teamId: 'pines', score: 100, rank: 3, prevRank: 1 }, // nobody in the round
    ]);
    expect(rankTeams(teams).map((t) => t.teamId)).toEqual(['foxes', 'owls', 'pines']);
    expect(
      rankTeams([
        { teamId: 'b', score: 1, rank: 1, prevRank: null },
        { teamId: 'a', score: 1, rank: 1, prevRank: null },
      ]).map((t) => t.teamId),
    ).toEqual(['a', 'b']);
  });

  it('refuses duplicate and unknown teams', () => {
    const t = { teamId: 'owls', score: 0, rank: 1, prevRank: null };
    expect(() => scoreTeams({ teams: [t, t], teamOf: new Map(), results: [] })).toThrow(
      /Duplicate/,
    );
    expect(() =>
      scoreTeams({
        teams: [t],
        teamOf: new Map([['a', 'foxes']]),
        results: [{ playerId: 'a', points: 1 } as PlayerRoundResult],
      }),
    ).toThrow(/Unknown team/);
  });
});

describe('planGame mixes round types (classic@v3)', () => {
  const q = (id: string, type?: CandidateQuestion['type']): CandidateQuestion => ({
    id,
    categoryId: 'general',
    difficulty: 'medium',
    ageRating: 'all',
    regions: ['global'],
    lastSeenAt: null,
    ...(type ? { type } : {}),
  });
  const bank = [
    ...Array.from({ length: 12 }, (_, i) => q(`c${String(i)}`)),
    ...Array.from({ length: 5 }, (_, i) => q(`t${String(i)}`, 'trueFalse')),
    ...Array.from({ length: 3 }, (_, i) => q(`n${String(i)}`, 'closest')),
    ...Array.from({ length: 3 }, (_, i) => q(`s${String(i)}`, 'sound')),
  ];

  it('mixes each type up to its share, and four answers fill the rest', () => {
    for (let seed = 0; seed < 30; seed++) {
      const plan = planGame({
        ruleset: classicV3,
        settings: settings({ roundTypes: ['choice', 'trueFalse', 'closest'] }),
        seed,
        candidates: bank,
        players: ['p1'],
      });
      const count = (t: string) => plan.rounds.filter((r) => r.type === t).length;
      expect(plan.rounds).toHaveLength(10);
      expect(count('trueFalse')).toBeLessThanOrEqual(2);
      expect(count('closest')).toBeLessThanOrEqual(1);
      expect(count('sound')).toBe(0); // not chosen by the host
      for (const r of plan.rounds.filter((x) => x.type !== 'choice')) {
        expect(r.optionOrder).toEqual([0, 1, 2, 3]);
      }
    }
  });

  it('fills each type share first while the bank has them, spread through the game', () => {
    const firsts = new Set<string>();
    for (let seed = 0; seed < 30; seed++) {
      const plan = planGame({
        ruleset: classicV3,
        settings: settings({ roundTypes: ['choice', 'trueFalse', 'closest'] }),
        seed,
        candidates: bank,
        players: ['p1'],
      });
      const count = (t: string) => plan.rounds.filter((r) => r.type === t).length;
      expect([count('trueFalse'), count('closest'), count('choice')]).toEqual([2, 1, 7]);
      firsts.add(plan.rounds[0]?.type ?? '');
      // The same seed plans the same game.
      expect(
        planGame({
          ruleset: classicV3,
          settings: settings({ roundTypes: ['choice', 'trueFalse', 'closest'] }),
          seed,
          candidates: bank,
          players: ['p1'],
        }),
      ).toEqual(plan);
    }
    // Shuffled: the first round isn't always one of the other types.
    expect(firsts.has('choice')).toBe(true);
    expect(firsts.size).toBeGreaterThan(1);
  });

  it('plays four answers in place of a type the bank has too few of', () => {
    const plan = planGame({
      ruleset: classicV3,
      settings: settings({ roundTypes: ['choice', 'picture'] }),
      seed: 3,
      candidates: bank,
      players: ['p1'],
    });
    expect(plan.rounds.every((r) => r.type === 'choice')).toBe(true);
  });

  it('draws four answers only without round types, and adds no type under classic@v2', () => {
    const v3 = planGame({
      ruleset: classicV3,
      settings: settings(),
      seed: 1,
      candidates: bank,
      players: ['p1'],
    });
    expect(v3.rounds.every((r) => r.type === 'choice')).toBe(true);
    const v2 = planGame({
      ruleset: classicV2,
      settings: settings(),
      seed: 1,
      candidates: bank,
      players: ['p1'],
    });
    expect(v2.rounds.every((r) => !('type' in r))).toBe(true);
  });
});

describe('settings and time limits (classic@v3)', () => {
  it('accepts the new settings only where the ruleset offers them', () => {
    const v3 = settings({
      roundTypes: ['choice', 'picture'],
      surprises: true,
      teams: { count: 4, mode: 'pick' },
    });
    expect(() => {
      assertSettings(classicV3, v3);
    }).not.toThrow();
    expect(() => {
      assertSettings(classicV2, settings({ roundTypes: ['choice', 'picture'] }));
    }).toThrow(/four answers only/);
    expect(() => {
      assertSettings(classicV2, settings({ roundTypes: ['choice'] }));
    }).not.toThrow();
    expect(() => {
      assertSettings(classicV2, settings({ surprises: true }));
    }).toThrow(/no surprises/);
    expect(() => {
      assertSettings(classicV2, settings({ teams: { count: 2, mode: 'pick' } }));
    }).toThrow(/no teams/);
    expect(() => {
      assertSettings(
        { ...classicV3, teams: { min: 2, max: 3 } },
        settings({ teams: { count: 4, mode: 'pick' } }),
      );
    }).toThrow(/4 teams/);
  });

  it('adds 5 s to a picture and the clip to a sound', () => {
    expect(timeLimitFor(classicV3, 20_000, {})).toBe(20_000);
    expect(timeLimitFor(classicV3, 20_000, { type: 'picture' })).toBe(25_000);
    expect(timeLimitFor(classicV2, 20_000, { type: 'picture' })).toBe(20_000);
    expect(timeLimitFor(classicV3, 20_000, { type: 'sound', clipMs: 8_000 })).toBe(28_000);
    expect(timeLimitFor(classicV3, 20_000, { type: 'sound' })).toBe(20_000);
    expect(() => timeLimitFor(classicV3, 0, {})).toThrow(/baseMs/);
    expect(() => timeLimitFor(classicV3, 1, { type: 'sound', clipMs: -1 })).toThrow(/clipMs/);
  });
});

describe('standings helpers (display)', () => {
  const rows = [
    { id: 'a', score: 5_000, rank: 1 },
    { id: 'b', score: 4_600, rank: 2 },
    { id: 'c', score: 4_600, rank: 2 },
    { id: 'd', score: 3_000, rank: 4 },
  ];

  it('crowns one leader only', () => {
    expect(leaderOf(rows)).toBe('a');
    expect(
      leaderOf([
        { id: 'a', score: 5, rank: 1 },
        { id: 'b', score: 5, rank: 1 },
      ]),
    ).toBeNull();
    expect(leaderOf([{ id: 'a', score: 0, rank: 1 }])).toBeNull();
    expect(leadChanged('a', 'b')).toBe(true);
    expect(leadChanged('a', 'a')).toBe(false);
    expect(leadChanged('a', null)).toBe(false);
  });

  it('finds a near miss within the gap, never for first place', () => {
    expect(nearMiss(rows, 'b', 500)).toEqual({ gap: 400, place: 1 });
    expect(nearMiss(rows, 'd', 500)).toBeNull(); // 1,600 behind
    expect(nearMiss(rows, 'd', 2_000)).toEqual({ gap: 1_600, place: 2 });
    expect(nearMiss(rows, 'a', 500)).toBeNull();
    expect(nearMiss(rows, 'x', 500)).toBeNull();
    expect(nearMiss([{ id: 'a', score: 1, rank: 2 }], 'a', 500)).toBeNull();
  });
});
