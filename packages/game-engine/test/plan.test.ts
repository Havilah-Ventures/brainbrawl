import { describe, expect, it } from 'vitest';
import { classicV1, NotEnoughQuestionsError, planGame, type CandidateQuestion } from '../src';
import { settings } from './helpers';

let n = 0;
const q = (change: Partial<CandidateQuestion> = {}): CandidateQuestion => ({
  id: `q${String(++n)}`,
  categoryId: 'general',
  difficulty: 'medium',
  ageRating: 'all',
  regions: ['global'],
  lastSeenAt: null,
  ...change,
});
const many = (count: number, change: Partial<CandidateQuestion> = {}) =>
  Array.from({ length: count }, () => q(change));

const plan = (candidates: CandidateQuestion[], change = {}, seed = 42) =>
  planGame({
    ruleset: classicV1,
    settings: settings({ questionCount: 5, ...change }),
    seed,
    candidates,
    players: ['a', 'b'],
  });

describe('planGame', () => {
  it('plans one round per question, numbered from 1, with a permutation of the options', () => {
    const p = plan(many(8));
    expect(p.rounds.map((r) => r.roundNo)).toEqual([1, 2, 3, 4, 5]);
    for (const r of p.rounds) expect([...r.optionOrder].sort()).toEqual([0, 1, 2, 3]);
    expect(new Set(p.rounds.map((r) => r.questionId)).size).toBe(5);
  });

  it('sets up every player at round 1, tied first, in join order', () => {
    const p = plan(many(5));
    expect(p.players.map((s) => [s.playerId, s.firstRoundNo, s.score, s.rank])).toEqual([
      ['a', 1, 0, 1],
      ['b', 1, 0, 1],
    ]);
  });

  it('gives the same plan for the same seed, and a different one for another seed', () => {
    const pool = many(30);
    expect(plan(pool, {}, 7)).toEqual(plan(pool, {}, 7));
    expect(plan(pool, {}, 7).rounds).not.toEqual(plan(pool, {}, 8).rounds);
  });

  it('puts unseen questions before seen ones, and the least recently seen first', () => {
    const seen = [
      q({ id: 'old', lastSeenAt: 100 }),
      q({ id: 'older', lastSeenAt: 50 }),
      q({ id: 'recent', lastSeenAt: 900 }),
    ];
    const fresh = many(3);
    const ids = plan([...seen, ...fresh]).rounds.map((r) => r.questionId);
    expect(new Set(ids.slice(0, 3))).toEqual(new Set(fresh.map((f) => f.id)));
    expect(ids.slice(3)).toEqual(['older', 'old']);
  });

  it('draws only the chosen categories, spreading unseen questions across them', () => {
    const pool = [
      ...many(10, { categoryId: 'general' }),
      ...many(10, { categoryId: 'science' }),
      ...many(10, { categoryId: 'music' }),
    ];
    const p = plan(pool, { categories: ['general', 'science'], questionCount: 10 });
    const cats = p.rounds.map((r) => pool.find((c) => c.id === r.questionId)?.categoryId);
    expect(cats.filter((c) => c === 'general')).toHaveLength(5);
    expect(cats.filter((c) => c === 'science')).toHaveLength(5);
  });

  it('leaves adult questions out when family-friendly is on, and includes them when it is off', () => {
    const pool = [...many(5, { ageRating: 'adult' }), ...many(5)];
    const adultIds = new Set(pool.filter((c) => c.ageRating === 'adult').map((c) => c.id));
    const familyIds = plan(pool, { familyFriendly: true }).rounds.map((r) => r.questionId);
    expect(familyIds.some((id) => adultIds.has(id))).toBe(false);
    const allIds = plan(pool, { familyFriendly: false, questionCount: 10 }).rounds.map(
      (r) => r.questionId,
    );
    expect(allIds.filter((id) => adultIds.has(id))).toHaveLength(5);
  });

  it.each([
    ['easy', 'easy'],
    ['hard', 'hard'],
  ] as const)('%s draws %s questions while there are enough', (difficulty, level) => {
    const pool = [
      ...many(6, { difficulty: 'easy' }),
      ...many(6, { difficulty: 'medium' }),
      ...many(6, { difficulty: 'hard' }),
    ];
    const p = plan(pool, { difficulty });
    for (const r of p.rounds)
      expect(pool.find((c) => c.id === r.questionId)?.difficulty).toBe(level);
  });

  it('tops hard up with medium, then easy', () => {
    const pool = [
      ...many(2, { difficulty: 'hard' }),
      ...many(2, { difficulty: 'medium' }),
      ...many(5, { difficulty: 'easy' }),
    ];
    const levels = plan(pool, { difficulty: 'hard' }).rounds.map(
      (r) => pool.find((c) => c.id === r.questionId)?.difficulty,
    );
    expect(levels).toEqual(['hard', 'hard', 'medium', 'medium', 'easy']);
  });

  it('never repeats a question while any level still has an unseen one (a rematch)', () => {
    // Hard is used up by the last game; medium and easy are unseen. A repeat comes only after.
    const pool = [
      ...many(3, { difficulty: 'hard', lastSeenAt: 500 }),
      ...many(2, { difficulty: 'medium' }),
      ...many(2, { difficulty: 'easy' }),
    ];
    const picked = plan(pool, { difficulty: 'hard' }).rounds.flatMap((r) =>
      pool.filter((c) => c.id === r.questionId),
    );
    expect(picked.slice(0, 4).every((c) => c.lastSeenAt === null)).toBe(true);
    expect(picked.map((c) => c.difficulty)).toEqual(['medium', 'medium', 'easy', 'easy', 'hard']);
  });

  it("keeps the host's level first among unseen questions, and among repeats", () => {
    const pool = [
      ...many(2, { difficulty: 'hard' }),
      ...many(2, { difficulty: 'medium' }),
      q({ id: 'hard-seen', difficulty: 'hard', lastSeenAt: 900 }),
      q({ id: 'easy-seen', difficulty: 'easy', lastSeenAt: 100 }),
    ];
    const p = plan(pool, { difficulty: 'hard' });
    const picked = p.rounds.flatMap((r) => pool.filter((c) => c.id === r.questionId));
    expect(picked.map((c) => c.difficulty)).toEqual(['hard', 'hard', 'medium', 'medium', 'hard']);
    // Among repeats the host's level still comes first, even over an older easy one.
    expect(picked[4]?.id).toBe('hard-seen');
  });

  it('mixed draws from every level', () => {
    const pool = [...many(5, { difficulty: 'easy' }), ...many(5, { difficulty: 'hard' })];
    expect(plan(pool, { difficulty: 'mixed', questionCount: 10 }).rounds).toHaveLength(10);
  });

  it('refuses when the categories cannot fill the game, saying how many matched', () => {
    expect(() => plan(many(4))).toThrow(NotEnoughQuestionsError);
    try {
      plan(many(4));
    } catch (error) {
      expect(error).toMatchObject({ available: 4, needed: 5 });
    }
  });

  it('puts the right answer in each slot about equally often over many seeds', () => {
    const pool = many(5);
    const slots = [0, 0, 0, 0];
    for (let seed = 0; seed < 2000; seed++) {
      for (const r of plan(pool, {}, seed).rounds) {
        const slot = r.optionOrder.indexOf(0);
        slots[slot] = (slots[slot] ?? 0) + 1;
      }
    }
    // 10,000 shuffles: each slot expects 2,500; ±10% is far outside chance.
    for (const count of slots) expect(Math.abs(count - 2500)).toBeLessThan(250);
  });

  it.each<[string, Parameters<typeof planGame>[0]]>([
    [
      'a question count the ruleset does not offer',
      {
        ruleset: classicV1,
        settings: settings({ questionCount: 7 }),
        seed: 1,
        candidates: [],
        players: ['a'],
      },
    ],
    [
      'a time limit the ruleset does not offer',
      {
        ruleset: classicV1,
        settings: settings({ timeLimitMs: 25_000 }),
        seed: 1,
        candidates: [],
        players: ['a'],
      },
    ],
    [
      'no players',
      { ruleset: classicV1, settings: settings(), seed: 1, candidates: [], players: [] },
    ],
    [
      'a duplicate player',
      { ruleset: classicV1, settings: settings(), seed: 1, candidates: [], players: ['a', 'a'] },
    ],
    [
      'a duplicate question',
      {
        ruleset: classicV1,
        settings: settings(),
        seed: 1,
        candidates: [q({ id: 'x' }), q({ id: 'x' })],
        players: ['a'],
      },
    ],
    [
      'a fractional seed',
      { ruleset: classicV1, settings: settings(), seed: 1.5, candidates: [], players: ['a'] },
    ],
  ])('refuses %s', (_name, input) => {
    expect(() => planGame(input)).toThrow(RangeError);
  });

  describe('fair for the world (ADR-0026): at most 1 in 10 from one country or region', () => {
    const count = (ids: string[], pool: CandidateQuestion[], tag: string) =>
      ids.filter((id) => pool.find((c) => c.id === id)?.regions.includes(tag)).length;

    it('takes one question from a country in a game of 10, however many are unseen', () => {
      const pool = [...many(12, { regions: ['NG'] }), ...many(9)];
      const ids = plan(pool, { questionCount: 10 }).rounds.map((r) => r.questionId);
      expect(count(ids, pool, 'NG')).toBe(1);
    });

    it('counts every country of a region against the region', () => {
      const pool = [
        ...many(4, { regions: ['NG'] }),
        ...many(4, { regions: ['GH'] }),
        ...many(4, { regions: ['africa'] }),
        ...many(9),
      ];
      const ids = plan(pool, { questionCount: 10 }).rounds.map((r) => r.questionId);
      const african = ids.filter((id) =>
        pool.find((c) => c.id === id)?.regions.some((t) => ['NG', 'GH', 'africa'].includes(t)),
      );
      expect(african).toHaveLength(1);
    });

    it('allows two in a game of 20', () => {
      const pool = [...many(10, { regions: ['JP'] }), ...many(18)];
      const ids = plan(pool, { questionCount: 20 }).rounds.map((r) => r.questionId);
      expect(count(ids, pool, 'JP')).toBe(2);
    });

    it('lets different regions each have their share', () => {
      const pool = [
        ...many(3, { regions: ['BR'] }),
        ...many(3, { regions: ['JP'] }),
        ...many(3, { regions: ['FR'] }),
        ...many(3, { regions: ['IN'] }),
        ...many(3, { regions: ['NG'] }),
      ];
      const ids = plan(pool, { questionCount: 5 }).rounds.map((r) => r.questionId);
      for (const tag of ['BR', 'JP', 'FR', 'IN', 'NG']) expect(count(ids, pool, tag)).toBe(1);
    });

    it('never lets global questions run out the cap', () => {
      expect(plan(many(10), { questionCount: 10 }).rounds).toHaveLength(10);
    });

    it('holds across the difficulty top-up', () => {
      const pool = [
        ...many(3, { regions: ['MX'], difficulty: 'easy' }),
        ...many(3, { regions: ['MX'], difficulty: 'hard' }),
        ...many(4, { difficulty: 'easy' }),
      ];
      const ids = plan(pool, { questionCount: 5, difficulty: 'easy' }).rounds.map(
        (r) => r.questionId,
      );
      expect(count(ids, pool, 'MX')).toBe(1);
    });

    it('says how many fit when the cap leaves too few', () => {
      const pool = [...many(10, { regions: ['US'] }), ...many(3)];
      expect(() => plan(pool, { questionCount: 5 })).toThrow(NotEnoughQuestionsError);
      try {
        plan(pool, { questionCount: 5 });
      } catch (error) {
        expect(error).toMatchObject({ available: 4, needed: 5 });
      }
    });
  });
});
