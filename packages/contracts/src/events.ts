import { z } from 'zod';
import { RoundResult, StandingEntry } from './snapshot.ts';

// Realtime broadcasts on the private channel room:{roomId} (docs/tech/05#broadcast-messages).
// Sent only by the database (realtime.send), and only hints (ADR-0004): a phone that misses one,
// or finds a gap in stateVersion, fetches a snapshot. Realtime adds its own `id` to every
// payload, so these schemas strip unknown keys rather than reject them.

const id = z.uuid();
const count = z.int().nonnegative();

export const ROOM_EVENTS = {
  'room.changed': z.object({ stateVersion: count }),
  'player.removed': z.object({ playerId: id, stateVersion: count }),
  'game.started': z.object({ stateVersion: count }),
  'round.answered': z.object({ roundId: id, answered: count, eligible: count }),
  'round.closed': z.object({
    stateVersion: count,
    closedAt: z.int().nonnegative(),
    result: RoundResult,
    standings: z.array(StandingEntry),
  }),
  'rematch.voted': z.object({ playerId: id, votes: count, stateVersion: count }),
  /** The host's Next moved the next round earlier (ADR-0034): fetch the new times. */
  'round.advanced': z.object({ stateVersion: count }),
} as const;

export type RoomEventName = keyof typeof ROOM_EVENTS;
export type RoomEvent = {
  [K in RoomEventName]: { event: K; payload: z.infer<(typeof ROOM_EVENTS)[K]> };
}[RoomEventName];

/** The channel a room's broadcasts and Presence go through. */
export function roomTopic(roomId: string): string {
  return `room:${roomId}`;
}

/** Checks a broadcast against its schema. Unknown events and bad payloads give null. */
export function parseRoomEvent(event: string, payload: unknown): RoomEvent | null {
  if (!Object.hasOwn(ROOM_EVENTS, event)) return null;
  const name = event as RoomEventName;
  const parsed = ROOM_EVENTS[name].safeParse(payload);
  return parsed.success ? ({ event: name, payload: parsed.data } as RoomEvent) : null;
}
