'use client';

import { QuestionView, type RoomSnapshot } from '@brainbrawl/contracts';
import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import { closeRoundAction, submitAnswerAction } from '@/features/lobby/actions';
import { browserClient } from '@/lib/supabase-browser';
import type { ServerClock } from './clock';
import { stageAt, type Stage } from './game-view';
import type { AnsweredCount } from './use-room';

/** How often the screen re-reads the clock: smooth enough for a countdown in whole seconds. */
const TICK_MS = 200;
/**
 * The host asks for the close a little after the deadline (the server's 500 ms grace, ADR-0005).
 * Asking early is harmless: the server says `too_early` and the phone asks again.
 */
const CLOSE_AFTER_MS = 600;
const CLOSE_RETRY_MS = 1000;
/** Others spread their fallback over half a second so twelve phones don't arrive together. */
const FALLBACK_SPREAD_MS = 500;

export interface MyAnswer {
  choice: number;
  state: 'locking' | 'locked' | 'tooLate';
  /** When it was tapped, in seconds after the question appeared (display only). */
  lockedAtS: number;
}

const QuestionReply = z.union([
  z.object({ serverNow: z.number(), question: QuestionView }),
  z.object({ serverNow: z.number(), retryAfterMs: z.number() }),
]);

/**
 * The game loop on a phone (docs/tech/05): which beat to show, the question when it's due,
 * answering, and asking for the close at the deadline. The server decides everything; this only
 * asks at the right moments.
 */
export function useGame(
  snapshot: RoomSnapshot | null,
  clock: ServerClock,
  refresh: () => Promise<void>,
  broadcastCount: AnsweredCount | null,
  /** The answer never reached the server (network down): the phone says so, and it can be tapped again. */
  onSendFailed: () => void,
) {
  const playing = snapshot?.game != null && snapshot.room.status !== 'lobby';
  const [now, setNow] = useState(() => clock.now());
  const [questions, setQuestions] = useState<Record<string, QuestionView>>({});
  const [answers, setAnswers] = useState<Record<string, MyAnswer>>({});
  const [receipt, setReceipt] = useState<AnsweredCount | null>(null);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setNow(clock.now());
    }, TICK_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [playing, clock]);

  const stage: Stage | null = snapshot ? stageAt(snapshot, now) : null;
  const round = stage?.kind === 'round' ? stage.round : null;
  const roundId = round?.id ?? null;
  const beat = stage?.kind === 'round' ? stage.beat : null;
  const isHost = snapshot?.me?.isHost ?? false;

  // The question, fetched once it may be shown (never before: docs/tech/05#question-delivery).
  // Kept by round, because the reveal shows it again after the round has closed.
  const needQuestion =
    roundId !== null && (beat === 'question' || beat === 'timesUp') && !questions[roundId];
  useEffect(() => {
    if (!needQuestion || !roundId) return;
    let timer = 0;
    let disposed = false;
    const fetchQuestion = () => {
      const sentAt = Date.now();
      void browserClient()
        .rpc('get_round_question', { p_round_id: roundId })
        .then(({ data, error }) => {
          if (disposed) return;
          if (error) {
            void refresh();
            return;
          }
          const reply = QuestionReply.safeParse(data);
          if (!reply.success) return;
          clock.record({ sentAt, receivedAt: Date.now(), serverNow: reply.data.serverNow });
          if ('question' in reply.data) {
            const question = reply.data.question;
            setQuestions((known) => ({ ...known, [roundId]: question }));
          } else {
            timer = window.setTimeout(fetchQuestion, Math.max(100, reply.data.retryAfterMs));
          }
        });
    };
    fetchQuestion();
    return () => {
      disposed = true;
      window.clearTimeout(timer);
    };
  }, [needQuestion, roundId, clock, refresh]);

  // Ask for the close at the deadline: the host first, everyone else as a fallback (docs/tech/05).
  const endsAt = round?.endsAt ?? 0;
  const fallbackMs = snapshot?.game?.pacing.closeFallbackMs ?? 1500;
  useEffect(() => {
    if (beat !== 'timesUp' || !roundId) return;
    let timer = 0;
    let disposed = false;
    const ask = () => {
      void closeRoundAction({ roundId }).then((result) => {
        if (disposed) return;
        if (result.ok && result.value.status === 'too_early') {
          timer = window.setTimeout(ask, CLOSE_RETRY_MS);
        } else {
          void refresh();
        }
      });
    };
    const wait = isHost ? 0 : fallbackMs + Math.random() * FALLBACK_SPREAD_MS;
    timer = window.setTimeout(ask, Math.max(0, endsAt + CLOSE_AFTER_MS + wait - clock.now()));
    return () => {
      disposed = true;
      window.clearTimeout(timer);
    };
  }, [beat, roundId, endsAt, isHost, fallbackMs, clock, refresh]);

  const submit = useCallback(
    (choice: number) => {
      if (!round || beat !== 'question' || answers[round.id] || round.myChoice !== null) return;
      const id = round.id;
      const lockedAtS = Math.max(0, (clock.now() - round.revealedAt) / 1000);
      setAnswers((all) => ({ ...all, [id]: { choice, state: 'locking', lockedAtS } }));
      if ('vibrate' in navigator) navigator.vibrate(30);
      void submitAnswerAction({ roundId: id, choice }).then(
        (result) => {
          if (result.ok) {
            setAnswers((all) => ({ ...all, [id]: { choice, state: 'locked', lockedAtS } }));
            setReceipt({
              roundId: id,
              answered: result.value.answered,
              eligible: result.value.eligible,
            });
            if (result.value.closed) void refresh();
          } else if (result.error === 'question.tooLate') {
            setAnswers((all) => ({ ...all, [id]: { choice, state: 'tooLate', lockedAtS } }));
          } else {
            // Already answered on another tab, or the round moved on: the snapshot knows.
            setAnswers((all) => without(all, id));
            void refresh();
          }
        },
        () => {
          setAnswers((all) => without(all, id));
          onSendFailed();
        },
      );
    },
    [round, beat, answers, clock, refresh, onSendFailed],
  );

  /** "X of Y answered": the highest count heard, from the snapshot, broadcasts or our receipt. */
  let answeredCount = round ? { answered: round.answered, eligible: round.eligible } : null;
  for (const heard of [broadcastCount, receipt]) {
    if (answeredCount && heard?.roundId === roundId && heard.answered >= answeredCount.answered) {
      answeredCount = { answered: heard.answered, eligible: heard.eligible };
    }
  }

  // A phone that loaded mid-question has it in the snapshot before its own fetch returns.
  const snapshotRound = snapshot?.game?.round;
  const known =
    snapshotRound?.question && !questions[snapshotRound.id]
      ? { ...questions, [snapshotRound.id]: snapshotRound.question }
      : questions;

  return { now, stage, questions: known, answers, submit, answeredCount };
}

function without<T>(all: Record<string, T>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(all).filter(([k]) => k !== key));
}
