import { describe, expect, it } from 'vitest';
import { Award, GameSettings, Moment } from '../src';

const settings = {
  categories: ['general', 'science'],
  difficulty: 'mixed',
  questionCount: 10,
  timeLimitMs: 20_000,
  familyFriendly: true,
};

describe('GameSettings', () => {
  it('accepts valid settings', () => {
    expect(GameSettings.safeParse(settings).success).toBe(true);
  });

  it('accepts each scene, and no scene at all (ADR-0044)', () => {
    for (const scene of ['crownRoom', 'library', 'observatory', 'nightGarden']) {
      expect(GameSettings.safeParse({ ...settings, scene }).success).toBe(true);
    }
  });

  it.each<[string, Record<string, unknown>]>([
    ['no categories', { categories: [] }],
    ['a repeated category', { categories: ['general', 'general'] }],
    ['an unknown category', { categories: ['cooking'] }],
    ['an unknown difficulty', { difficulty: 'medium' }],
    ['a zero question count', { questionCount: 0 }],
    ['a fractional time limit', { timeLimitMs: 1.5 }],
    ['a missing family-friendly flag', { familyFriendly: undefined }],
    ['an unknown field', { theme: 'dark' }],
    ['an unknown scene', { scene: 'beach' }],
  ])('rejects %s', (_name, change) => {
    expect(GameSettings.safeParse({ ...settings, ...change }).success).toBe(false);
  });
});

describe('Moment', () => {
  it.each([
    { kind: 'allCorrect' },
    { kind: 'climb', playerId: 'p1', places: 2 },
    { kind: 'streak', playerId: 'p1', streak: 3 },
  ])('accepts %j', (moment) => {
    expect(Moment.safeParse(moment).success).toBe(true);
  });

  it.each([
    { kind: 'climb', playerId: 'p1', places: 0 },
    { kind: 'allCorrect', playerId: 'p1' },
    { kind: 'cheer' },
  ])('rejects %j', (moment) => {
    expect(Moment.safeParse(moment).success).toBe(false);
  });
});

describe('Award', () => {
  it.each([
    { kind: 'brainiac', playerId: 'p1', score: 9000 },
    { kind: 'speed', playerId: 'p1', avgTMs: 3200 },
    { kind: 'comeback', playerId: 'p1', from: 5, to: 2 },
    { kind: 'unlucky', playerId: 'p1', correct: 7, place: 4 },
  ])('accepts %j', (award) => {
    expect(Award.safeParse(award).success).toBe(true);
  });

  it.each([
    { kind: 'unlucky', playerId: 'p1', correct: 7, place: 3 },
    { kind: 'unlucky', playerId: 'p1', correct: 0, place: 5 },
    { kind: 'speed', playerId: 'p1', avgTMs: -1 },
    { kind: 'mvp', playerId: 'p1' },
  ])('rejects %j', (award) => {
    expect(Award.safeParse(award).success).toBe(false);
  });
});
