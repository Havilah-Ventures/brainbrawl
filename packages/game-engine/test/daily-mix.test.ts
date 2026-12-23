import { CATEGORY_IDS, DailyRuleset, type Difficulty } from '@quizcrown/contracts';
import { describe, expect, it } from 'vitest';
import {
  calibratedDifficulty,
  dailyOptionOrders,
  dailyV1,
  dailyV2,
  dateSeed,
  getDailyRuleset,
  NotEnoughQuestionsError,
  planDailyMix,
  scheduleCover,
  type MixCandidate,
} from '../src';

let next = 0;
const candidate = (change: Partial<MixCandidate> = {}): MixCandidate => {
  next++;
  return {
    id: `q${String(next)}`,
    categoryId: CATEGORY_IDS[next % CATEGORY_IDS.length] ?? 'general',
    difficulty: 'medium',
    ageRating: 'all',
    regions: ['global'],
    answered: 0,
    correct: 0,
    ...change,
  };
};

/** A healthy pool: plenty at each level, across every category. */
const pool = (): MixCandidate[] =>
  (['easy', 'medium', 'hard'] as Difficulty[]).flatMap((difficulty) =>
    Array.from({ length: 22 }, () => candidate({ difficulty })),
  );

const levelOf = (candidates: readonly MixCandidate[], id: string) => {
  const c = candidates.find((x) => x.id === id);
  if (!c) throw new Error(`no ${id}`);
  return calibratedDifficulty({ authored: c.difficulty, answered: c.answered, correct: c.correct });
};

describe('daily@v1', () => {
  it('matches the contract and ADR-0024', () => {
    expect(DailyRuleset.safeParse(dailyV1).success).toBe(true);
    expect(dailyV1).toMatchObject({
      questionCount: 7,
      curve: { easy: 2, medium: 3, hard: 2 },
      timeLimitMs: 20_000,
      scoring: { id: 'classic', version: 1 },
    });
    const { easy, medium, hard } = dailyV1.curve;
    expect(easy + medium + hard).toBe(dailyV1.questionCount);
    expect(Object.isFrozen(dailyV1.curve)).toBe(true);
  });

  it('is looked up by version', () => {
    expect(getDailyRuleset(1)).toBe(dailyV1);
    expect(() => getDailyRuleset(99)).toThrow(RangeError);
  });
});

describe('planDailyMix', () => {
  it('follows the 2 / 3 / 2 curve, easiest first', () => {
    const candidates = pool();
    const mix = planDailyMix({ rules: dailyV1, candidates, seed: 20261222 });
    expect(mix.map((r) => r.position)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(mix.map((r) => levelOf(candidates, r.questionId))).toEqual([
      'easy',
      'easy',
      'medium',
      'medium',
      'medium',
      'hard',
      'hard',
    ]);
  });

  it('replays exactly from the same seed, and differs on another day', () => {
    const candidates = pool();
    const a = planDailyMix({ rules: dailyV1, candidates, seed: 20261222 });
    const b = planDailyMix({ rules: dailyV1, candidates, seed: 20261222 });
    const c = planDailyMix({ rules: dailyV1, candidates, seed: 20261223 });
    expect(a).toEqual(b);
    expect(c).not.toEqual(a);
  });

  it('is family-safe and takes at most 2 from one category', () => {
    const candidates = [
      ...Array.from({ length: 30 }, () => candidate({ ageRating: 'adult' })),
      ...pool(),
    ];
    const mix = planDailyMix({ rules: dailyV1, candidates, seed: 7 });
    const chosen = mix.map((r) => candidates.find((c) => c.id === r.questionId));
    expect(chosen.every((c) => c?.ageRating === 'all')).toBe(true);
    const perCategory = new Map<string, number>();
    for (const c of chosen) {
      if (c) perCategory.set(c.categoryId, (perCategory.get(c.categoryId) ?? 0) + 1);
    }
    expect(Math.max(...perCategory.values())).toBeLessThanOrEqual(2);
  });

  it('takes at most one question from each category in daily@v2 (ADR-0034, ADR-0041)', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const candidates = pool();
      const mix = planDailyMix({ rules: dailyV2, candidates, seed });
      expect(mix).toHaveLength(7);
      const categories = mix.map((r) => candidates.find((c) => c.id === r.questionId)?.categoryId);
      expect(new Set(categories).size).toBe(7);
    }
  });

  it('daily@v2 changes only the mix rule', () => {
    expect(DailyRuleset.safeParse(dailyV2).success).toBe(true);
    expect({ ...dailyV2, version: 1, mixCategoryMax: 2 }).toEqual(dailyV1);
    expect(getDailyRuleset(2)).toBe(dailyV2);
    expect(Object.isFrozen(dailyV2.curve)).toBe(true);
  });

  it('takes at most one question from a country or its region (ADR-0026)', () => {
    const nigeria = Array.from({ length: 10 }, () =>
      candidate({ difficulty: 'easy', regions: ['NG'] }),
    );
    const ghana = Array.from({ length: 10 }, () =>
      candidate({ difficulty: 'easy', regions: ['GH'] }),
    );
    const candidates = [...nigeria, ...ghana, ...pool()];
    for (const seed of [1, 2, 3, 4, 5]) {
      const ids = planDailyMix({ rules: dailyV1, candidates, seed }).map((r) => r.questionId);
      const african = ids.filter((id) => [...nigeria, ...ghana].some((c) => c.id === id));
      expect(african.length).toBeLessThanOrEqual(1);
    }
  });

  it('prefers calibrated questions, labelled by their measured rate', () => {
    // Authored easy, measured hard: it fills a hard slot.
    const measuredHard = candidate({
      difficulty: 'easy',
      categoryId: 'tech',
      answered: 400,
      correct: 40,
    });
    const candidates = [...pool().filter((c) => c.categoryId !== 'tech'), measuredHard];
    const mix = planDailyMix({ rules: dailyV1, candidates, seed: 99 });
    const hard = mix.slice(5).map((r) => r.questionId);
    expect(hard).toContain(measuredHard.id);
  });

  it('ends on the world stumper: the hard question the fewest get right', () => {
    const tough = candidate({
      difficulty: 'hard',
      categoryId: 'faith',
      answered: 500,
      correct: 50,
    });
    const toughest = candidate({
      difficulty: 'hard',
      categoryId: 'civics',
      answered: 500,
      correct: 20,
    });
    const others = pool().filter(
      (c) => c.difficulty !== 'hard' && c.categoryId !== 'faith' && c.categoryId !== 'civics',
    );
    const candidates = [...others, tough, toughest];
    const mix = planDailyMix({ rules: dailyV1, candidates, seed: 3 });
    expect(mix.at(-1)?.questionId).toBe(toughest.id);
    expect(mix.at(-2)?.questionId).toBe(tough.id);
  });

  it('borrows from the nearest level when one runs short', () => {
    const candidates = pool().filter((c) => c.difficulty !== 'hard');
    const mix = planDailyMix({ rules: dailyV1, candidates, seed: 5 });
    expect(mix).toHaveLength(7);
    expect(new Set(mix.map((r) => r.questionId)).size).toBe(7);
  });

  it('gives each question a fresh option order', () => {
    const mix = planDailyMix({ rules: dailyV1, candidates: pool(), seed: 11 });
    for (const round of mix) expect([...round.optionOrder].sort()).toEqual([0, 1, 2, 3]);
  });

  it('throws when the pool cannot fill a Daily', () => {
    const candidates = Array.from({ length: 6 }, () => candidate());
    expect(() => planDailyMix({ rules: dailyV1, candidates, seed: 1 })).toThrow(
      NotEnoughQuestionsError,
    );
  });

  it('rejects duplicate candidates', () => {
    const c = candidate();
    expect(() => planDailyMix({ rules: dailyV1, candidates: [c, c], seed: 1 })).toThrow(RangeError);
  });
});

describe('dailyOptionOrders', () => {
  it('is the same for everyone on a date', () => {
    const seed = dateSeed('2026-12-22');
    expect(seed).toBe(20261222);
    expect(dailyOptionOrders(seed, 7)).toEqual(dailyOptionOrders(seed, 7));
    expect(dailyOptionOrders(seed, 7)).toHaveLength(7);
    expect(() => dailyOptionOrders(seed, -1)).toThrow(RangeError);
  });
});

describe('scheduleCover', () => {
  const days = (from: number, count: number) =>
    Array.from({ length: count }, (_, i) => `2026-12-${String(from + i).padStart(2, '0')}`);

  it('is quiet with 14 days written ahead', () => {
    expect(scheduleCover(dailyV1, '2026-12-01', days(1, 14))).toEqual({
      daysAhead: 14,
      alert: false,
    });
  });

  it('alerts below 14, and stops counting at the first gap', () => {
    const scheduled = [...days(1, 5), ...days(7, 20)];
    expect(scheduleCover(dailyV1, '2026-12-01', scheduled)).toEqual({ daysAhead: 5, alert: true });
    expect(scheduleCover(dailyV1, '2026-12-01', [])).toEqual({ daysAhead: 0, alert: true });
  });
});
