import { describe, expect, it } from 'vitest';
import { Avatar, BRAWLERS, BRAWLER_IDS, BrawlerId } from '../src';

describe('Brawlers', () => {
  it('has the 36 Phase 1 presets (ADR-0018) with unique ids and names', () => {
    expect(BRAWLER_IDS).toHaveLength(36);
    expect(new Set(BRAWLER_IDS).size).toBe(36);
    expect(new Set(BRAWLERS.map((b) => b.name)).size).toBe(36);
    expect(BRAWLERS.map((b) => b.id)).toEqual([...BRAWLER_IDS]);
  });

  it('validates ids', () => {
    expect(BrawlerId.safeParse('hoot').success).toBe(true);
    expect(BrawlerId.safeParse('Hoot').success).toBe(false);
    expect(BrawlerId.safeParse('pikachu').success).toBe(false);
  });
});

describe('Avatar (ADR-0008)', () => {
  it('accepts a preset', () => {
    expect(Avatar.safeParse({ kind: 'preset', presetId: 'bolt' }).success).toBe(true);
  });

  it.each<[unknown, string]>([
    [{ kind: 'preset', presetId: 'nobody' }, 'unknown preset'],
    [{ kind: 'preset', presetId: 'bolt', extra: 1 }, 'unknown field'],
    [{ kind: 'builder', config: {} }, 'builder is Phase 3'],
    [{ kind: 'upload', assetPath: 'x.webp', status: 'approved' }, 'uploads are Phase 3'],
    [{ presetId: 'bolt' }, 'missing kind'],
  ])('rejects %j (%s)', (value) => {
    expect(Avatar.safeParse(value).success).toBe(false);
  });
});
