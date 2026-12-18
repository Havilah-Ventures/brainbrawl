import { Ruleset } from '@brainbrawl/contracts';
import { describe, expect, it } from 'vitest';
import { classicV1, getRuleset } from '../src';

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
