import { z } from 'zod';

/**
 * Room codes: 6 characters from a 30-symbol alphabet with no look-alikes
 * (no 0/O/Q and no 1/I/L), so a code read aloud or off a screen can't be misread.
 * Design guide §14; database check constraint in docs/tech/04-data-model.md.
 */
export const ROOM_CODE_ALPHABET = '23456789ABCDEFGHJKMNPRSTUVWXYZ';
export const ROOM_CODE_LENGTH = 6;

export const RoomCode = z
  .string()
  .regex(/^[2-9A-HJKMNPR-Z]{6}$/, 'room code must be 6 characters without look-alikes')
  .brand<'RoomCode'>();
export type RoomCode = z.infer<typeof RoomCode>;

/**
 * Normalises what a person typed into the code field: upper case, no spaces or dashes.
 * Look-alike characters are dropped rather than guessed, so "K7OX4M" never silently becomes "K70X4M".
 */
export function normaliseRoomCodeInput(input: string): string {
  return input.toUpperCase().replace(/[^2-9A-HJKMNPR-Z]/g, '');
}

export const PlayerId = z.uuid().brand<'PlayerId'>();
export type PlayerId = z.infer<typeof PlayerId>;
