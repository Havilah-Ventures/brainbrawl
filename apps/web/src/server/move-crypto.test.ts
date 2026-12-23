import { MoveCode, TakeBackSecret } from '@quizcrown/contracts';
import { describe, expect, it } from 'vitest';
import {
  hashForDb,
  moveKeys,
  newMoveCode,
  newTakeBackSecret,
  openToken,
  sealToken,
} from './move-crypto';

const keys = moveKeys('a-test-key-that-is-at-least-32-characters');

describe('move-code crypto (ADR-0036)', () => {
  it('makes well-formed, different codes and take-back secrets', () => {
    const codes = new Set(Array.from({ length: 200 }, newMoveCode));
    expect(codes.size).toBe(200);
    for (const code of codes) expect(MoveCode.safeParse(code).success).toBe(true);
    expect(TakeBackSecret.safeParse(newTakeBackSecret()).success).toBe(true);
  });

  it('stores a keyed hash the database reads as bytes, never the code', () => {
    const hash = hashForDb(keys, 'K7RX4M2RPZ');
    expect(hash).toMatch(/^\\x[0-9a-f]{64}$/);
    expect(hash).toBe(hashForDb(keys, 'K7RX4M2RPZ'));
    expect(hash).not.toBe(
      hashForDb(moveKeys('another-key-that-is-at-least-32-chars!'), 'K7RX4M2RPZ'),
    );
  });

  it('seals a session so only the server can open it, and notices tampering', () => {
    const sealed = sealToken(keys, 'refresh-token-123');
    expect(sealed).not.toContain('refresh');
    expect(openToken(keys, sealed)).toBe('refresh-token-123');
    expect(sealToken(keys, 'refresh-token-123')).not.toBe(sealed);
    const other = moveKeys('another-key-that-is-at-least-32-chars!');
    expect(openToken(other, sealed)).toBeNull();
    const flipped = `${sealed.slice(0, -2)}${sealed.endsWith('A') ? 'B' : 'A'}${sealed.slice(-1)}`;
    expect(openToken(keys, flipped)).toBeNull();
    expect(openToken(keys, 'short')).toBeNull();
  });
});
