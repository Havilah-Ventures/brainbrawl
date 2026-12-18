import type { RoomEvent, RoomSnapshot } from '@brainbrawl/contracts';
import type { CopyKey } from '@/copy';

// The room runtime's rules, kept pure so they can be tested without a network (docs/tech/05).

export const HEARTBEAT_MS = 15_000;
/** How long Presence must show the host gone before asking the server to check (docs/tech/05). */
export const HOST_AWAY_MS = 30_000;
/** How long "Reconnecting…" shows before offering Reload (design guide §13 states). */
export const RELOAD_AFTER_MS = 20_000;

export type EventAction = 'ignore' | 'refetch' | 'removed';

/**
 * What a broadcast means for this phone. Broadcasts are hints (ADR-0004): anything newer than
 * the snapshot fetches a fresh one, since lobby changes are rare and small.
 */
export function decide(event: RoomEvent, version: number, myPlayerId: string): EventAction {
  if (event.event === 'player.removed' && event.payload.playerId === myPlayerId) return 'removed';
  // Answer counts are drawn by the round screen; they never change the snapshot version.
  if (event.event === 'round.answered') return 'ignore';
  return event.payload.stateVersion > version ? 'refetch' : 'ignore';
}

type RoundClosed = Extract<RoomEvent, { event: 'round.closed' }>['payload'];

/**
 * The reveal straight from the broadcast, so every phone shows it at the same moment
 * (docs/tech/05#broadcast-messages). Only when the message is exactly the next state and closes
 * the round on screen; otherwise null, and the snapshot fetch catches up.
 */
export function applyRoundClosed(
  snapshot: RoomSnapshot | null,
  payload: RoundClosed,
): RoomSnapshot | null {
  const game = snapshot?.game;
  if (!snapshot || !game?.round) return null;
  if (payload.stateVersion !== snapshot.stateVersion + 1) return null;
  if (game.round.id !== payload.result.roundId) return null;
  return {
    ...snapshot,
    stateVersion: payload.stateVersion,
    game: {
      ...game,
      round: { ...game.round, closedAt: payload.closedAt },
      result: payload.result,
      standings: payload.standings,
    },
  };
}

/** Snapshot fetches can finish out of order: never go back to an older state. */
export function isNewer(current: RoomSnapshot | null, next: RoomSnapshot): boolean {
  return current === null || next.stateVersion >= current.stateVersion;
}

export interface Notice {
  key: CopyKey;
  params: Record<string, string>;
}

/** Toasts for who joined, left or took over as host between two snapshots. */
export function rosterChanges(prev: RoomSnapshot, next: RoomSnapshot): Notice[] {
  const me = next.me?.playerId;
  const before = new Map(prev.players.map((p) => [p.id, p]));
  const after = new Map(next.players.map((p) => [p.id, p]));
  const notices: Notice[] = [];

  const oldHost = prev.room.hostPlayerId;
  const newHost = next.room.hostPlayerId;
  const hostChanged = oldHost !== null && newHost !== null && oldHost !== newHost;

  for (const player of next.players) {
    const was = before.get(player.id);
    if (player.id !== me && player.status === 'active' && was?.status !== 'active') {
      notices.push({ key: 'toast.joined', params: { name: player.nickname } });
    }
    if (
      was?.status === 'active' &&
      player.status === 'left' &&
      !(hostChanged && player.id === oldHost)
    ) {
      notices.push({ key: 'toast.left', params: { name: player.nickname } });
    }
  }
  if (hostChanged) {
    const oldName = (after.get(oldHost) ?? before.get(oldHost))?.nickname;
    const newName = after.get(newHost)?.nickname;
    if (oldName && newName)
      notices.push({ key: 'toast.newHost', params: { old: oldName, new: newName } });
  }
  return notices;
}

/** Presence as this phone has seen it: who is here now, and who has ever shown up. */
export interface PresenceView {
  here: ReadonlySet<string>;
  seen: ReadonlySet<string>;
}

/**
 * Who shows as online. Presence is instant but self-reported, so it drives only the display
 * (docs/tech/05#presence-and-connection). A player not yet seen in Presence (just joined, or
 * before the first sync) goes by the server's heartbeat view instead.
 */
export function onlineIds(snapshot: RoomSnapshot, presence: PresenceView | null): Set<string> {
  const ids = new Set<string>();
  for (const player of snapshot.players) {
    if (player.status !== 'active') continue;
    const here = presence?.seen.has(player.id) ? presence.here.has(player.id) : player.connected;
    if (here || player.id === snapshot.me?.playerId) ids.add(player.id);
  }
  return ids;
}
