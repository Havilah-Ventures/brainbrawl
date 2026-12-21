import { z } from 'zod';
import { ROOM_CODE_PATTERN } from './room-code.ts';

export {
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  ROOM_CODE_PATTERN,
  isRoomCode,
  normaliseRoomCodeInput,
} from './room-code.ts';

/** A room code (the rule and its reasons are in room-code.ts). */
export const RoomCode = z
  .string()
  .regex(ROOM_CODE_PATTERN, 'room code must be 6 characters without look-alikes')
  .brand<'RoomCode'>();
export type RoomCode = z.infer<typeof RoomCode>;

export const PlayerId = z.uuid().brand<'PlayerId'>();
export type PlayerId = z.infer<typeof PlayerId>;
