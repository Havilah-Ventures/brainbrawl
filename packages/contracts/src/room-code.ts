import type { RoomCode } from './ids.ts';

// The room-code rule without Zod, for screens that must stay small (the home page reads the last
// room from storage before any game code loads). `RoomCode` in ids.ts is built from the same rule.

/**
 * Room codes: 6 characters from a 30-symbol alphabet with no look-alikes
 * (no 0/O/Q and no 1/I/L), so a code read aloud or off a screen can't be misread.
 * Design guide §14; database check constraint in docs/tech/04-data-model.md.
 */
export const ROOM_CODE_ALPHABET = '23456789ABCDEFGHJKMNPRSTUVWXYZ';
export const ROOM_CODE_LENGTH = 6;
export const ROOM_CODE_PATTERN = /^[2-9A-HJKMNPR-Z]{6}$/;

/** Whether a value is a well-formed room code; the same test as the `RoomCode` schema. */
export function isRoomCode(value: unknown): value is RoomCode {
  return typeof value === 'string' && ROOM_CODE_PATTERN.test(value);
}

/**
 * Normalises what a person typed into the code field: upper case, no spaces or dashes.
 * Look-alike characters are dropped rather than guessed, so "K7OX4M" never silently becomes "K70X4M".
 */
export function normaliseRoomCodeInput(input: string): string {
  return input.toUpperCase().replace(/[^2-9A-HJKMNPR-Z]/g, '');
}
