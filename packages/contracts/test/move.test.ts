import { describe, expect, it } from 'vitest';
import {
  groupMoveCode,
  isMoveCode,
  isTakeBackSecret,
  MoveCode,
  normaliseMoveCodeInput,
  TakeBackSecret,
} from '../src/index.ts';

describe('move codes (ADR-0036)', () => {
  it('are 10 characters with no look-alikes', () => {
    expect(MoveCode.safeParse('K7RX4M2RPZ').success).toBe(true);
    expect(MoveCode.safeParse('K7RX4M2QP').success).toBe(false);
    expect(MoveCode.safeParse('K7RX4M2QP0').success).toBe(false);
    expect(MoveCode.safeParse('k7rx4m2qpz').success).toBe(false);
    expect(isMoveCode('K7RX4M2RPZ')).toBe(true);
    expect(isMoveCode('K7RX4M2QP0')).toBe(false);
    expect(isTakeBackSecret('a'.repeat(43))).toBe(true);
    expect(isTakeBackSecret('a'.repeat(42))).toBe(false);
  });

  it('accept what a person types, and drop look-alikes rather than guess', () => {
    expect(normaliseMoveCodeInput(' k7rx4-m2rpz ')).toBe('K7RX4M2RPZ');
    expect(normaliseMoveCodeInput('K7RX4M2RPZEXTRA')).toBe('K7RX4M2RPZ');
    expect(normaliseMoveCodeInput('O1IL')).toBe('');
  });

  it('read in two groups of five', () => {
    expect(groupMoveCode('K7RX4M2RPZ')).toBe('K7RX4 M2RPZ');
    expect(groupMoveCode('K7R')).toBe('K7R');
  });

  it('come with a take-back secret of 32 random bytes', () => {
    expect(TakeBackSecret.safeParse('a'.repeat(43)).success).toBe(true);
    expect(TakeBackSecret.safeParse('a'.repeat(42)).success).toBe(false);
    expect(TakeBackSecret.safeParse(`${'a'.repeat(42)}=`).success).toBe(false);
  });
});
