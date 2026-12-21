import { isRoomCode } from '@quizcrown/contracts/room-code';
import type { RoomCode } from '@quizcrown/contracts';

// The room this device was last in (design guide §13.1), for "Back to your game". Kept apart from
// the profile and free of Zod, because the home page reads it before any game code loads.

const ROOM_KEY = 'qc.lastRoom';

/** The remembered room, if storage holds a well-formed code; storage can hold anything. */
export function loadLastRoom(): RoomCode | null {
  try {
    const raw = window.localStorage.getItem(ROOM_KEY);
    const parsed: unknown = raw === null ? null : JSON.parse(raw);
    return isRoomCode(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveLastRoom(code: RoomCode) {
  try {
    window.localStorage.setItem(ROOM_KEY, JSON.stringify(code));
  } catch {
    // Private browsing or a full disk: remembering is a convenience, never a requirement.
  }
}

export function forgetLastRoom() {
  try {
    window.localStorage.removeItem(ROOM_KEY);
  } catch {
    // Nothing to forget.
  }
}
