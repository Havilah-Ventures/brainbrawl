import { normaliseRoomCodeInput } from './room-code.ts';

// The move-code rules without Zod, for the screens that show and take a code (design guide §19),
// which must stay small. `MoveCode` and `TakeBackSecret` in move.ts are built from the same rules.

export const MOVE_CODE_LENGTH = 10;
export const MOVE_CODE = /^[2-9A-HJKMNPR-Z]{10}$/;
export const TAKE_BACK = /^[A-Za-z0-9_-]{43}$/;

export const isMoveCode = (value: string) => MOVE_CODE.test(value);
export const isTakeBackSecret = (value: string) => TAKE_BACK.test(value);

/** What a person typed: upper case, no spaces, dashes or look-alikes, at most 10 characters. */
export function normaliseMoveCodeInput(input: string): string {
  return normaliseRoomCodeInput(input).slice(0, MOVE_CODE_LENGTH);
}

/** "K7RX4M2RPZ" → "K7RX4 M2RPZ", for reading off a screen. */
export function groupMoveCode(code: string): string {
  return code.length > 5 ? `${code.slice(0, 5)} ${code.slice(5)}` : code;
}
