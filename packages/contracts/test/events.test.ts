import { describe, expect, it } from 'vitest';
import { parseRoomEvent, roomTopic } from '../src/events.ts';

const ROOM = '0b5b8d8e-8b1e-4c5e-9a43-3f1b8d4c2a10';

describe('parseRoomEvent', () => {
  it('accepts a payload as the database sends it, dropping the id Realtime adds', () => {
    expect(parseRoomEvent('room.changed', { stateVersion: 7, id: 'abc' })).toEqual({
      event: 'room.changed',
      payload: { stateVersion: 7 },
    });
    expect(parseRoomEvent('player.removed', { playerId: ROOM, stateVersion: 8 })?.event).toBe(
      'player.removed',
    );
  });

  it('ignores unknown events and bad payloads', () => {
    expect(parseRoomEvent('room.exploded', { stateVersion: 1 })).toBeNull();
    expect(parseRoomEvent('toString', {})).toBeNull();
    expect(parseRoomEvent('room.changed', { stateVersion: -1 })).toBeNull();
    expect(parseRoomEvent('player.removed', { stateVersion: 1 })).toBeNull();
  });

  it('names the room channel', () => {
    expect(roomTopic(ROOM)).toBe(`room:${ROOM}`);
  });
});
