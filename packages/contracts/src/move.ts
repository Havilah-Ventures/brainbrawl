import { z } from 'zod';
import { MOVE_CODE, TAKE_BACK } from './move-code.ts';

// Moving to a new phone (ADR-0036, design guide §19): a 10-character code from the room-code
// alphabet, so it reads aloud without look-alikes, and a take-back secret the old phone keeps.

export {
  MOVE_CODE_LENGTH,
  groupMoveCode,
  isMoveCode,
  isTakeBackSecret,
  normaliseMoveCodeInput,
} from './move-code.ts';

export const MoveCode = z.string().regex(MOVE_CODE);
export type MoveCode = z.infer<typeof MoveCode>;

/** 32 random bytes, base64url: kept on the old phone, never shown. */
export const TakeBackSecret = z.string().regex(TAKE_BACK);

/** What the old phone sees while it waits. */
export const MoveStatus = z.enum(['waiting', 'expired', 'used', 'gone']);
export type MoveStatus = z.infer<typeof MoveStatus>;
