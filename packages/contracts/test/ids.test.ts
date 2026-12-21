import { describe, expect, it } from 'vitest';
import { ROOM_CODE_ALPHABET, RoomCode, isRoomCode, normaliseRoomCodeInput } from '../src';

describe('room code alphabet', () => {
  it('has 30 symbols and no look-alikes', () => {
    expect(ROOM_CODE_ALPHABET).toHaveLength(30);
    for (const ch of '0OQ1IL') expect(ROOM_CODE_ALPHABET).not.toContain(ch);
    expect(new Set(ROOM_CODE_ALPHABET).size).toBe(30);
  });

  it('agrees with the schema for every symbol', () => {
    for (const ch of ROOM_CODE_ALPHABET)
      expect(RoomCode.safeParse(ch.repeat(6)).success).toBe(true);
  });
});

describe('RoomCode', () => {
  it.each(['K7RX4M', '234567', 'ZZZZZZ', 'ABCDEF'])('accepts %s', (code) => {
    expect(RoomCode.safeParse(code).success).toBe(true);
  });

  it.each([
    ['K7QX4M', 'Q looks like O'],
    ['K7OX4M', 'O looks like 0'],
    ['K70X4M', '0'],
    ['K71X4M', '1'],
    ['K7IX4M', 'I'],
    ['K7LX4M', 'L'],
    ['k7rx4m', 'lower case'],
    ['K7RX4', 'too short'],
    ['K7RX4MM', 'too long'],
    ['K7 X4M', 'space'],
    ['', 'empty'],
  ])('rejects %s (%s)', (code) => {
    expect(RoomCode.safeParse(code).success).toBe(false);
  });
});

describe('normaliseRoomCodeInput', () => {
  it.each([
    ['k7rx4m', 'K7RX4M'],
    [' K7R X4M ', 'K7RX4M'],
    ['k7r-x4m', 'K7RX4M'],
    ['K7OX4M', 'K7X4M'],
    ['', ''],
  ])('%j → %j', (input, expected) => {
    expect(normaliseRoomCodeInput(input)).toBe(expected);
  });
});

describe('isRoomCode', () => {
  it('agrees with the RoomCode schema, without Zod', () => {
    const samples: unknown[] = [
      'K7RX4M',
      'K0RX4M',
      'k7rx4m',
      'K7RX4',
      'K7RX4MM',
      'KIRX4M',
      '',
      42,
      null,
    ];
    for (const s of ['234567', 'ZZZZZZ', ...ROOM_CODE_ALPHABET.split('').map((c) => c.repeat(6))])
      samples.push(s);
    for (const sample of samples)
      expect(isRoomCode(sample)).toBe(RoomCode.safeParse(sample).success);
  });
});
