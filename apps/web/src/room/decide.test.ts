import { RoomSnapshot, parseRoomEvent, type RoomEvent } from '@brainbrawl/contracts';
import { describe, expect, it } from 'vitest';
import { decide, isNewer, onlineIds, rosterChanges } from './decide';

const ROOM = '0b5b8d8e-8b1e-4c5e-9a43-3f1b8d4c2a10';
const ADA = '11111111-1111-4111-8111-111111111111';
const SAM = '22222222-2222-4222-8222-222222222222';
const KIM = '33333333-3333-4333-8333-333333333333';

type Status = 'active' | 'left' | 'removed';

function snapshot(
  version: number,
  host: string,
  players: [string, string, Status, boolean][],
  me = ADA,
) {
  return RoomSnapshot.parse({
    v: 1,
    stateVersion: version,
    serverNow: 1000,
    room: {
      id: ROOM,
      code: 'K7RX4M',
      status: 'lobby',
      hostPlayerId: host,
      settings: {
        categories: ['general'],
        difficulty: 'mixed',
        questionCount: 10,
        timeLimitMs: 20_000,
        familyFriendly: true,
      },
    },
    me: { playerId: me, isHost: me === host, inGame: false, firstRoundNo: null },
    players: players.map(([id, nickname, status, connected]) => ({
      id,
      nickname,
      avatar: { kind: 'preset', presetId: 'bolt' },
      status,
      connected,
    })),
    game: null,
  });
}

function event(name: string, payload: unknown): RoomEvent {
  const parsed = parseRoomEvent(name, payload);
  if (!parsed) throw new Error(`bad event ${name}`);
  return parsed;
}

describe('decide', () => {
  it('fetches a snapshot only for something newer', () => {
    expect(decide(event('room.changed', { stateVersion: 6 }), 5, ADA)).toBe('refetch');
    expect(decide(event('room.changed', { stateVersion: 5 }), 5, ADA)).toBe('ignore');
    expect(decide(event('game.started', { stateVersion: 9 }), 5, ADA)).toBe('refetch');
  });

  it('shows the removed screen only to the player removed', () => {
    expect(decide(event('player.removed', { playerId: ADA, stateVersion: 6 }), 5, ADA)).toBe(
      'removed',
    );
    expect(decide(event('player.removed', { playerId: SAM, stateVersion: 6 }), 5, ADA)).toBe(
      'refetch',
    );
  });

  it('leaves answer counts to the round screen', () => {
    expect(
      decide(event('round.answered', { roundId: ROOM, answered: 1, eligible: 3 }), 5, ADA),
    ).toBe('ignore');
  });
});

describe('isNewer', () => {
  it('never goes back to an older snapshot', () => {
    const v5 = snapshot(5, ADA, [[ADA, 'Ada', 'active', true]]);
    const v4 = snapshot(4, ADA, [[ADA, 'Ada', 'active', true]]);
    expect(isNewer(null, v4)).toBe(true);
    expect(isNewer(v5, v4)).toBe(false);
    expect(isNewer(v5, v5)).toBe(true);
  });
});

describe('rosterChanges', () => {
  it('announces joins and leaves, but not yourself', () => {
    const before = snapshot(1, ADA, [
      [ADA, 'Ada', 'active', true],
      [SAM, 'Sam', 'active', true],
    ]);
    const after = snapshot(3, ADA, [
      [ADA, 'Ada', 'active', true],
      [SAM, 'Sam', 'left', false],
      [KIM, 'Kim', 'active', true],
    ]);
    expect(rosterChanges(before, after)).toEqual([
      { key: 'toast.left', params: { name: 'Sam' } },
      { key: 'toast.joined', params: { name: 'Kim' } },
    ]);
  });

  it('says once that the host left and who took over', () => {
    const before = snapshot(1, SAM, [
      [ADA, 'Ada', 'active', true],
      [SAM, 'Sam', 'active', true],
    ]);
    const after = snapshot(2, ADA, [
      [ADA, 'Ada', 'active', true],
      [SAM, 'Sam', 'left', false],
    ]);
    expect(rosterChanges(before, after)).toEqual([
      { key: 'toast.newHost', params: { old: 'Sam', new: 'Ada' } },
    ]);
  });

  it('stays quiet about a removal', () => {
    const before = snapshot(1, ADA, [
      [ADA, 'Ada', 'active', true],
      [SAM, 'Sam', 'active', true],
    ]);
    const after = snapshot(2, ADA, [
      [ADA, 'Ada', 'active', true],
      [SAM, 'Sam', 'removed', false],
    ]);
    expect(rosterChanges(before, after)).toEqual([]);
  });
});

describe('onlineIds', () => {
  const room = snapshot(1, ADA, [
    [ADA, 'Ada', 'active', false],
    [SAM, 'Sam', 'active', true],
    [KIM, 'Kim', 'left', true],
  ]);

  const ids = (...list: string[]) => new Set(list);

  it("uses the server's view until Presence syncs, and always counts yourself", () => {
    expect([...onlineIds(room, null)].sort()).toEqual([ADA, SAM].sort());
  });

  it('then follows Presence, for active players only', () => {
    expect([...onlineIds(room, { here: ids(KIM), seen: ids(SAM, KIM) })]).toEqual([ADA]);
    expect([...onlineIds(room, { here: ids(SAM, KIM), seen: ids(SAM, KIM) })].sort()).toEqual(
      [ADA, SAM].sort(),
    );
  });

  it('keeps a player who just joined online until their Presence arrives', () => {
    expect([...onlineIds(room, { here: ids(ADA), seen: ids(ADA) })].sort()).toEqual(
      [ADA, SAM].sort(),
    );
  });
});
