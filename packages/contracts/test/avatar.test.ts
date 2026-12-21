import { describe, expect, it } from 'vitest';
import { Avatar, AVATARS, AVATAR_IDS, AvatarId } from '../src';

describe('avatars', () => {
  it('has the 36 Phase 1 presets (ADR-0018) with unique ids and names', () => {
    expect(AVATAR_IDS).toHaveLength(36);
    expect(new Set(AVATAR_IDS).size).toBe(36);
    expect(new Set(AVATARS.map((b) => b.name)).size).toBe(36);
    expect(AVATARS.map((b) => b.id)).toEqual([...AVATAR_IDS]);
  });

  it('validates ids', () => {
    expect(AvatarId.safeParse('hoot').success).toBe(true);
    expect(AvatarId.safeParse('Hoot').success).toBe(false);
    expect(AvatarId.safeParse('pikachu').success).toBe(false);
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
