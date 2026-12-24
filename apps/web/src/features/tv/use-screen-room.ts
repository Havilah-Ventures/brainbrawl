'use client';

import { parseRoomEvent, type QuestionView, RoomSnapshot, roomTopic } from '@quizcrown/contracts';
import { REALTIME_SUBSCRIBE_STATES } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { browserClient } from '@/lib/supabase-browser';
import { ServerClock } from '@/room/clock';
import { applyRoundClosed, decide, isNewer } from '@/room/decide';
import { stageAt } from '@/room/game-view';
import type { AnsweredCount } from '@/room/use-room';

/** How often the screen re-reads the clock: smooth enough for a countdown in whole seconds. */
const TICK_MS = 200;
/** A screen that hears nothing for this long reads the room again, in case a hint was missed. */
const REFRESH_MS = 15_000;
/** The question is in the snapshot from the moment it appears: ask just after it, then retry. */
const QUESTION_AFTER_MS = 150;
const QUESTION_RETRY_MS = 500;

export type ScreenView =
  | { at: 'loading' }
  /** The room closed, or the host disconnected this screen: back to pairing. */
  | { at: 'ended' }
  /** `questions`: every question shown so far, by round, for the reveal after the round moves on. */
  | { at: 'room'; snapshot: RoomSnapshot; questions: Readonly<Record<string, QuestionView>> };

type Loaded =
  | { kind: 'ok'; snapshot: RoomSnapshot; sentAt: number; receivedAt: number }
  | { kind: 'gone' }
  | { kind: 'error' };

/** Reads the room as a screen. The database says "not a viewer" once the screen is let go. */
async function loadScreenSnapshot(code: string): Promise<Loaded> {
  const sentAt = Date.now();
  const { data, error } = await browserClient().rpc('get_screen_snapshot', { p_code: code });
  const receivedAt = Date.now();
  if (error) return error.code === '42501' ? { kind: 'gone' } : { kind: 'error' };
  const parsed = RoomSnapshot.safeParse(data);
  return parsed.success
    ? { kind: 'ok', snapshot: parsed.data, sentAt, receivedAt }
    : { kind: 'error' };
}

/**
 * A big screen's room (ADR-0035): the same snapshot as the phones', read with no seat
 * (`get_screen_snapshot`), the same channel's hints, and no Presence, so it never shows as a player.
 */
export function useScreenRoom(code: string) {
  const [view, setView] = useState<ScreenView>({ at: 'loading' });
  const [answered, setAnswered] = useState<AnsweredCount | null>(null);
  const [clock] = useState(() => new ServerClock());
  const [now, setNow] = useState(() => clock.now());
  const snapshotRef = useRef<RoomSnapshot | null>(null);

  const questionsRef = useRef<Record<string, QuestionView>>({});

  /** Shows a snapshot, keeping the question it carries for the reveal. */
  const show = useCallback((next: RoomSnapshot) => {
    snapshotRef.current = next;
    const round = next.game?.round;
    if (round?.question && !(round.id in questionsRef.current))
      questionsRef.current = { ...questionsRef.current, [round.id]: round.question };
    setView({ at: 'room', snapshot: next, questions: questionsRef.current });
  }, []);

  const apply = useCallback(
    (loaded: Loaded) => {
      if (loaded.kind === 'gone') {
        setView({ at: 'ended' });
        return;
      }
      if (loaded.kind === 'error') return;
      clock.record({
        sentAt: loaded.sentAt,
        receivedAt: loaded.receivedAt,
        serverNow: loaded.snapshot.serverNow,
      });
      // Same version is fine: the question appears on its own clock, with no new version.
      if (isNewer(snapshotRef.current, loaded.snapshot)) show(loaded.snapshot);
    },
    [clock, show],
  );

  const refresh = useCallback(
    () =>
      loadScreenSnapshot(code).then(apply, () => {
        apply({ kind: 'error' });
      }),
    [code, apply],
  );

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), REFRESH_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [refresh]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(clock.now());
    }, TICK_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [clock]);

  const snapshot = view.at === 'room' ? view.snapshot : null;
  const roomId = snapshot?.room.id ?? null;

  // The room's channel: hints only. A screen never sends Presence.
  useEffect(() => {
    if (!roomId) return;
    const supabase = browserClient();
    let disposed = false;
    const channel = supabase.channel(roomTopic(roomId), { config: { private: true } });
    channel.on('broadcast', { event: '*' }, (message) => {
      const event = parseRoomEvent(message.event, message.payload);
      if (!event) return;
      if (event.event === 'round.answered') setAnswered(event.payload);
      if (event.event === 'round.closed') {
        const closed = applyRoundClosed(snapshotRef.current, event.payload);
        if (closed) show(closed);
      }
      if (decide(event, snapshotRef.current?.stateVersion ?? 0, '') === 'refetch') void refresh();
    });
    void supabase.realtime.setAuth().then(() => {
      if (disposed) return;
      channel.subscribe((status) => {
        if (!disposed && status === REALTIME_SUBSCRIBE_STATES.SUBSCRIBED) void refresh();
      });
    });
    return () => {
      disposed = true;
      void supabase.removeChannel(channel);
    };
  }, [roomId, refresh, show]);

  // The question appears on its own clock, with no hint: read the room once it's due.
  const stage = snapshot ? stageAt(snapshot, now) : null;
  const round = stage?.kind === 'round' ? stage.round : null;
  const needQuestion =
    stage?.kind === 'round' &&
    stage.round.question === null &&
    stage.beat !== 'waiting' &&
    stage.beat !== 'intro';
  const revealedAt = round?.revealedAt ?? null;
  useEffect(() => {
    if (revealedAt === null) return;
    const wait = Math.max(0, revealedAt + QUESTION_AFTER_MS - clock.now());
    const timer = window.setTimeout(() => void refresh(), wait);
    return () => {
      window.clearTimeout(timer);
    };
  }, [revealedAt, clock, refresh]);
  useEffect(() => {
    if (!needQuestion) return;
    const timer = window.setInterval(() => void refresh(), QUESTION_RETRY_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [needQuestion, refresh]);

  /** "X of Y answered": the highest count heard, from the snapshot or the broadcasts. */
  let answeredCount = round ? { answered: round.answered, eligible: round.eligible } : null;
  if (
    answeredCount &&
    answered !== null &&
    answered.roundId === round?.id &&
    answered.answered >= answeredCount.answered
  )
    answeredCount = { answered: answered.answered, eligible: answered.eligible };

  return { view, stage, now, answeredCount, refresh };
}
