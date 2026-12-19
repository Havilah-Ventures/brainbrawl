'use client';

import { parseRoomEvent, roomTopic, type RoomSnapshot } from '@brainbrawl/contracts';
import { REALTIME_SUBSCRIBE_STATES } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { peekRoomAction } from '@/features/entry/actions';
import { checkHostAction } from '@/features/lobby/actions';
import { loadSnapshot, type SnapshotResult } from '@/features/lobby/load-snapshot';
import { browserClient } from '@/lib/supabase-browser';
import { ServerClock } from './clock';
import {
  HEARTBEAT_MS,
  HOST_AWAY_MS,
  applyRoundClosed,
  decide,
  isNewer,
  rosterChanges,
  type Notice,
  type PresenceView,
} from './decide';

export type RoomView =
  | { at: 'loading' }
  | { at: 'error' }
  | { at: 'offline' }
  | { at: 'notMember' }
  | { at: 'removed' }
  | { at: 'closed' }
  | { at: 'room'; snapshot: RoomSnapshot };

export type Connection = 'connecting' | 'live' | 'reconnecting';

/** The latest "X of Y answered" for a round, from `round.answered` broadcasts. */
export interface AnsweredCount {
  roundId: string;
  answered: number;
  eligible: number;
}

/**
 * The client room runtime (docs/tech/01, 05): the snapshot is the truth; the private channel
 * room:{id} brings hints and Presence; a heartbeat every 15 s keeps `last_seen_at` fresh.
 */
export function useRoom(code: string, onNotice: (notice: Notice) => void) {
  const [view, setView] = useState<RoomView>({ at: 'loading' });
  const [presence, setPresence] = useState<PresenceView | null>(null);
  const [connection, setConnection] = useState<Connection>('connecting');
  const [answered, setAnswered] = useState<AnsweredCount | null>(null);
  const snapshotRef = useRef<RoomSnapshot | null>(null);
  const [clock] = useState(() => new ServerClock());
  const noticeRef = useRef(onNotice);

  useEffect(() => {
    noticeRef.current = onNotice;
  }, [onNotice]);

  const apply = useCallback(
    (result: SnapshotResult) => {
      if (result.kind === 'notMember') {
        // The database says the same for every "no", so codes can't be probed. The Join check
        // tells this player more: the room closed, or they were removed.
        void peekRoomAction({ code }).then(
          (peek) => {
            setView(
              peek.ok
                ? { at: 'notMember' }
                : peek.error === 'join.error.ended'
                  ? { at: 'closed' }
                  : peek.error === 'state.removed.title'
                    ? { at: 'removed' }
                    : { at: 'notMember' },
            );
          },
          () => {
            setView({ at: navigator.onLine ? 'notMember' : 'offline' });
          },
        );
        return;
      }
      if (result.kind === 'error') {
        // Keep showing what we have; the next hint or heartbeat tries again.
        if (!snapshotRef.current) setView({ at: navigator.onLine ? 'error' : 'offline' });
        return;
      }
      clock.record({
        sentAt: result.sentAt,
        receivedAt: result.receivedAt,
        serverNow: result.snapshot.serverNow,
      });
      const prev = snapshotRef.current;
      const next = result.snapshot;
      if (!isNewer(prev, next)) return;
      snapshotRef.current = next;
      if (prev) for (const notice of rosterChanges(prev, next)) noticeRef.current(notice);
      setView({ at: 'room', snapshot: next });
    },
    [clock, code],
  );

  const refresh = useCallback(
    () =>
      loadSnapshot(code).then(apply, () => {
        apply({ kind: 'error' });
      }),
    [code, apply],
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Back online: try again straight away (the offline screen also has a button for it).
  useEffect(() => {
    const online = () => {
      void refresh();
    };
    window.addEventListener('online', online);
    return () => {
      window.removeEventListener('online', online);
    };
  }, [refresh]);

  const snapshot = view.at === 'room' ? view.snapshot : null;
  const roomId = snapshot?.room.id ?? null;
  const playerId = snapshot?.me?.playerId ?? null;

  // The room channel: broadcasts from the database, and Presence from each phone.
  useEffect(() => {
    if (!roomId || !playerId) return;
    const supabase = browserClient();
    let disposed = false;
    const channel = supabase.channel(roomTopic(roomId), {
      config: { private: true, presence: { key: playerId } },
    });
    channel.on('broadcast', { event: '*' }, (message) => {
      const event = parseRoomEvent(message.event, message.payload);
      if (!event) return;
      if (event.event === 'round.answered') setAnswered(event.payload);
      const action = decide(event, snapshotRef.current?.stateVersion ?? 0, playerId);
      if (event.event === 'round.closed') {
        const closed = applyRoundClosed(snapshotRef.current, event.payload);
        if (closed) {
          snapshotRef.current = closed;
          setView({ at: 'room', snapshot: closed });
        }
      }
      if (action === 'removed') setView({ at: 'removed' });
      else if (action === 'refetch') void refresh();
    });
    channel.on('presence', { event: 'sync' }, () => {
      const here = new Set(Object.keys(channel.presenceState()));
      setPresence((prev) => ({ here, seen: new Set([...(prev?.seen ?? []), ...here]) }));
    });
    void supabase.realtime.setAuth().then(() => {
      if (disposed) return;
      channel.subscribe((status) => {
        if (disposed) return;
        if (status === REALTIME_SUBSCRIBE_STATES.SUBSCRIBED) {
          setConnection('live');
          void channel.track({ online: true });
          // Catch up on anything sent while we weren't listening.
          void refresh();
        } else {
          setConnection('reconnecting');
        }
      });
    });
    return () => {
      disposed = true;
      void supabase.removeChannel(channel);
    };
  }, [roomId, playerId, refresh]);

  // Heartbeat: the server's own view of who is connected (start, all answered, host transfer).
  useEffect(() => {
    if (!roomId) return;
    const beat = () => {
      if (document.visibilityState !== 'visible') return;
      const sentAt = Date.now();
      void browserClient()
        .rpc('heartbeat', { p_room_id: roomId })
        .then(({ data, error }) => {
          if (error) void refresh();
          else clock.record({ sentAt, receivedAt: Date.now(), serverNow: data });
        });
    };
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      beat();
      void refresh();
    };
    beat();
    const timer = window.setInterval(beat, HEARTBEAT_MS);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [roomId, refresh, clock]);

  // Host gone from Presence for 30 s: ask the server, which checks its own heartbeat first.
  const hostId = snapshot?.room.hostPlayerId ?? null;
  const hostAway =
    presence !== null &&
    hostId !== null &&
    hostId !== playerId &&
    presence.seen.has(hostId) &&
    !presence.here.has(hostId);
  useEffect(() => {
    if (!roomId || !hostAway) return;
    const timer = window.setTimeout(() => {
      void checkHostAction({ roomId }).then(() => refresh());
    }, HOST_AWAY_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [roomId, hostAway, refresh]);

  return { view, presence, connection, refresh, clock, answered };
}
