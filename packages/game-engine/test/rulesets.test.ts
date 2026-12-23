import { Ruleset } from '@quizcrown/contracts';
import { describe, expect, it } from 'vitest';
import { assertSettings, classicV1, classicV2, getRuleset, pacingFor } from '../src';

describe('classic@v1', () => {
  it('matches the Ruleset contract', () => {
    expect(Ruleset.safeParse(classicV1).success).toBe(true);
  });

  it('carries the ADR-0005 scoring values', () => {
    expect(classicV1.scoring).toEqual({
      basePoints: 1000,
      speedBonusMax: 500,
      speedGraceMs: 250,
      acceptanceGraceMs: 500,
      streakStep: 100,
      streakCap: 500,
    });
  });

  it('offers the host presets, with defaults among them', () => {
    expect(classicV1.game.questionCounts).toContain(classicV1.game.defaultQuestionCount);
    expect(classicV1.game.timeLimitsMs).toContain(classicV1.game.defaultTimeLimitMs);
  });

  it('is frozen all the way down', () => {
    expect(Object.isFrozen(classicV1)).toBe(true);
    expect(Object.isFrozen(classicV1.scoring)).toBe(true);
    expect(Object.isFrozen(classicV1.game.timeLimitsMs)).toBe(true);
    expect(() => {
      (classicV1.scoring as { basePoints: number }).basePoints = 1;
    }).toThrow(TypeError);
  });
});

describe('getRuleset', () => {
  it('finds a published ruleset', () => {
    expect(getRuleset({ id: 'classic', version: 1 })).toBe(classicV1);
  });

  it('throws for an unknown one', () => {
    expect(() => getRuleset({ id: 'classic', version: 99 })).toThrow(RangeError);
    expect(() => getRuleset({ id: 'chaos', version: 1 })).toThrow(RangeError);
  });
});

describe('classic@v2 (ADR-0034)', () => {
  it('matches the Ruleset contract', () => {
    expect(Ruleset.safeParse(classicV2).success).toBe(true);
  });

  it('keeps every point, award and moment rule of classic@v1', () => {
    expect(classicV2.scoring).toEqual(classicV1.scoring);
    expect(classicV2.awards).toEqual(classicV1.awards);
    expect(classicV2.moments).toEqual(classicV1.moments);
    expect(classicV2.game).toEqual(classicV1.game);
  });

  it('defaults to the quick pace: 7 s of fixed screens a question', () => {
    const { introMs, revealMs, boardMs } = classicV2.pacing;
    expect(introMs + revealMs + boardMs).toBe(7_000);
    expect(classicV2.paces?.quick).toEqual(classicV2.pacing);
  });

  it("offers classic@v1's 13 s as the relaxed pace", () => {
    const relaxed = classicV2.paces?.relaxed;
    expect(relaxed?.introMs).toBe(classicV1.pacing.introMs);
    expect(relaxed?.revealMs).toBe(classicV1.pacing.revealMs);
    expect(relaxed?.boardMs).toBe(classicV1.pacing.boardMs);
  });

  it('lets the host move on after a screen has shown for 1 second', () => {
    expect(classicV2.paces?.quick.nextMinMs).toBe(1_000);
    expect(classicV2.paces?.relaxed.nextMinMs).toBe(1_000);
  });

  it('is published and frozen', () => {
    expect(getRuleset({ id: 'classic', version: 2 })).toBe(classicV2);
    expect(Object.isFrozen(classicV2.paces?.relaxed)).toBe(true);
  });
});

describe('pacingFor', () => {
  it("gives the host's pick, or the default", () => {
    expect(pacingFor(classicV2, 'relaxed')).toBe(classicV2.paces?.relaxed);
    expect(pacingFor(classicV2, 'quick')).toBe(classicV2.paces?.quick);
    expect(pacingFor(classicV2, undefined)).toBe(classicV2.pacing);
  });

  it('gives classic@v1 its only pace', () => {
    expect(pacingFor(classicV1, 'relaxed')).toBe(classicV1.pacing);
  });
});

describe('assertSettings: pace', () => {
  const settings = {
    categories: ['general' as const],
    difficulty: 'mixed' as const,
    questionCount: 10,
    timeLimitMs: 20_000,
    familyFriendly: true,
  };
  it('accepts a pace in classic@v2, and none', () => {
    expect(() => {
      assertSettings(classicV2, { ...settings, pace: 'relaxed' });
    }).not.toThrow();
    expect(() => {
      assertSettings(classicV2, settings);
    }).not.toThrow();
  });

  it('refuses a pace in classic@v1, which offers no choice', () => {
    expect(() => {
      assertSettings(classicV1, { ...settings, pace: 'quick' });
    }).toThrow(RangeError);
  });
});
