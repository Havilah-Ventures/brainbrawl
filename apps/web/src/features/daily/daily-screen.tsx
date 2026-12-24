'use client';

import type { CommandError, CommandResult } from '@quizcrown/contracts';
import { LoaderCircle, RefreshCw, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { t } from '@/copy';
import { td } from '@/copy/daily';
import { installSoundUnlock } from '@/lib/sound';
import { ServerClock } from '@/room/clock';
import type {
  DailyHomeView,
  DailyQuestionView,
  DailyResultView,
  DailyRevealView,
  DailySquares,
} from '@/server/commands/daily';
import { StateScreen } from '@/components/ui/state-screen';
import { Toaster, useToasts } from '@/components/ui/toaster';
import {
  answerDailyAction,
  closeDailyQuestionAction,
  finishDailyAction,
  loadDailyAction,
  noteDailyAction,
  openDailyQuestionAction,
  shareDailyAction,
  startDailyAction,
} from './actions';
import { rememberDoneToday } from './done-today';
import { DailyHome } from './home-card';
import { DailyQuestion } from './question';
import { DailyResult } from './result';
import { DailyReveal } from './reveal';
import styles from './daily.module.css';

/** Ask again for a run-out question this long after its end: the server's grace has passed. */
const CLOSE_AFTER_MS = 700;
/** And again after this, if the server's clock says it isn't over yet. */
const CLOSE_RETRY_MS = 1000;

interface Play {
  attemptId: string;
  theme: string;
  squares: DailySquares;
  points: number;
}

type Phase =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'home'; home: DailyHomeView; hour: number }
  | { kind: 'question'; play: Play; question: DailyQuestionView; locking: number | null }
  | { kind: 'reveal'; play: Play; question: DailyQuestionView; reveal: DailyRevealView }
  | { kind: 'result'; result: DailyResultView };

/** A phone that has played before has a session cookie, so it can skip loading the sign-in code. */
function hasSession(): boolean {
  return /(?:^|;\s*)sb-[^=]*-auth-token/.test(document.cookie);
}

/** Signs in anonymously (ADR-0006), loading the Supabase client only when it's needed. */
async function signIn(): Promise<void> {
  const { ensureSignedIn } = await import('@/lib/supabase-browser');
  await ensureSignedIn();
}

function timeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** The Daily, from Home to Result, on one route (design guide §16). */
/**
 * `challenge` is the token from a friend's link (`?c=`), passed through untouched: only the server
 * can read it.
 */
export function DailyScreen({ challenge }: { challenge?: string }) {
  const { toasts, show, dismiss } = useToasts();
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const clockRef = useRef(new ServerClock());
  // When this player's day ends, from the last home load: Home keeps today's result until then.
  const dayEndsRef = useRef<number | null>(null);
  const phaseRef = useRef(phase);
  const closeRef = useRef<((play: Play, question: DailyQuestionView) => Promise<void>) | null>(
    null,
  );
  const [now, setNow] = useState(() => Date.now());

  /** Runs a server action, keeping the phone's estimate of the server clock fresh. */
  const call = useCallback(
    async <T,>(action: () => Promise<CommandResult<T>>): Promise<CommandResult<T>> => {
      const sentAt = Date.now();
      try {
        const result = await action();
        const value = result.ok ? (result.value as { serverNow?: unknown }) : null;
        if (value && typeof value === 'object' && typeof value.serverNow === 'number') {
          clockRef.current.record({ sentAt, receivedAt: Date.now(), serverNow: value.serverNow });
        }
        return result;
      } catch {
        return { ok: false, error: 'state.error.title' as CommandError };
      }
    },
    [],
  );

  const loadHome = useCallback(async () => {
    setBusy(true);
    let loaded = await call(() => loadDailyAction({ timeZone: timeZone(), challenge }));
    if (!loaded.ok) {
      // The session may have expired: sign in again, then try once more.
      try {
        await signIn();
        loaded = await call(() => loadDailyAction({ timeZone: timeZone(), challenge }));
      } catch {
        // Shown below.
      }
    }
    setBusy(false);
    if (!loaded.ok) {
      setPhase({ kind: 'error' });
      return;
    }
    const home = loaded.value;
    dayEndsRef.current = Date.now() + home.resetsInMs;
    if (home.attempt?.finished && home.attempt.kind === 'today') {
      rememberDoneToday({
        until: dayEndsRef.current,
        correct: home.attempt.squares.filter((s) => s === 'right' || s === 'fast').length,
        points: home.attempt.points,
        streak: home.streak.current,
      });
    }
    setPhase({ kind: 'home', home, hour: new Date().getHours() });
  }, [call, challenge]);

  const finish = useCallback(
    async (attemptId: string) => {
      setBusy(true);
      const finished = await call(() => finishDailyAction({ attemptId, challenge }));
      setBusy(false);
      if (!finished.ok) {
        await loadHome();
        return;
      }
      const result = finished.value;
      if (result.kind === 'today' && dayEndsRef.current !== null) {
        rememberDoneToday({
          until: dayEndsRef.current,
          correct: result.correctCount,
          points: result.points,
          streak: result.streak?.current ?? null,
        });
      }
      setPhase({ kind: 'result', result });
    },
    [call, challenge, loadHome],
  );

  const showReveal = useCallback(
    (play: Play, question: DailyQuestionView, reveal: DailyRevealView) => {
      const squares = [...play.squares];
      squares[reveal.position - 1] = reveal.square;
      setPhase({
        kind: 'reveal',
        play: { ...play, squares, points: play.points + reveal.points },
        question,
        reveal,
      });
    },
    [],
  );

  /** The reveal of a question that ran out, or was answered before a reload. */
  const close = useCallback(
    async (play: Play, question: DailyQuestionView) => {
      const closed = await call(() =>
        closeDailyQuestionAction({ attemptId: play.attemptId, position: question.position }),
      );
      if (!closed.ok) {
        await loadHome();
        return;
      }
      if (closed.value.done) {
        showReveal(play, question, closed.value.reveal);
        return;
      }
      // Not over on the server's clock yet: keep the question up and ask again shortly.
      const { endsAt } = closed.value;
      setPhase({ kind: 'question', play, question: { ...question, endsAt }, locking: null });
      window.setTimeout(() => {
        void closeRef.current?.(play, { ...question, endsAt });
      }, CLOSE_RETRY_MS);
    },
    [call, loadHome, showReveal],
  );

  const open = useCallback(
    async (play: Play, position: number) => {
      setBusy(true);
      const opened = await call(() =>
        openDailyQuestionAction({ attemptId: play.attemptId, position }),
      );
      setBusy(false);
      if (!opened.ok) {
        await loadHome();
        return;
      }
      if (opened.value.answered) {
        await close(play, opened.value);
        return;
      }
      setPhase({ kind: 'question', play, question: opened.value, locking: null });
    },
    [call, close, loadHome],
  );

  const start = useCallback(
    async (kind: 'today' | 'catchup') => {
      setBusy(true);
      const started = await call(() => startDailyAction({ timeZone: timeZone(), kind, challenge }));
      setBusy(false);
      if (!started.ok) {
        await loadHome();
        return;
      }
      const attempt = started.value;
      if (attempt.finished || attempt.next === null) {
        await finish(attempt.attemptId);
        return;
      }
      await open(
        {
          attemptId: attempt.attemptId,
          theme: attempt.theme ?? td('daily.home.mix'),
          squares: attempt.squares,
          points: attempt.points,
        },
        attempt.next,
      );
    },
    [call, challenge, finish, loadHome, open],
  );

  useEffect(() => {
    const uninstall = installSoundUnlock();
    void (async () => {
      try {
        if (!hasSession()) await signIn();
      } catch {
        setPhase({ kind: 'error' });
        return;
      }
      await loadHome();
    })();
    return uninstall;
  }, [loadHome]);

  // The countdown, from the server's clock.
  const ticking = phase.kind === 'question';
  useEffect(() => {
    if (!ticking) return;
    const id = window.setInterval(() => {
      setNow(clockRef.current.now());
    }, 200);
    return () => {
      window.clearInterval(id);
    };
  }, [ticking]);

  // A question left to run out is scored as missed, once the server's grace has passed.
  const runOut =
    phase.kind === 'question' &&
    phase.locking === null &&
    now >= phase.question.endsAt + CLOSE_AFTER_MS;
  useEffect(() => {
    phaseRef.current = phase;
    closeRef.current = close;
  });
  useEffect(() => {
    if (!runOut) return;
    const current = phaseRef.current;
    if (current.kind === 'question') void closeRef.current?.(current.play, current.question);
  }, [runOut]);

  const answer = useCallback(
    async (choice: number) => {
      if (phase.kind !== 'question' || phase.locking !== null) return;
      const { play, question } = phase;
      setPhase({ ...phase, locking: choice });
      const answered = await call(() =>
        answerDailyAction({ attemptId: play.attemptId, position: question.position, choice }),
      );
      if (answered.ok) {
        showReveal(play, question, answered.value);
        return;
      }
      // Too late, or already answered from another tab: the server's reveal stands.
      await close(play, question);
    },
    [call, close, phase, showReveal],
  );

  const next = useCallback(async () => {
    if (phase.kind !== 'reveal') return;
    if (phase.reveal.position >= 7) await finish(phase.play.attemptId);
    else await open(phase.play, phase.reveal.position + 1);
  }, [finish, open, phase]);

  /** The share sheet where there is one, else the clipboard; `daily_shared` once it's sent. */
  const share = useCallback(
    async (attemptId: string, method: 'grid' | 'challenge', text: string) => {
      try {
        // Not every browser has a share sheet (most desktops don't).
        const nav: Partial<Navigator> = navigator;
        if (nav.share) {
          await navigator.share({ text });
        } else {
          await navigator.clipboard.writeText(text);
          show(td('daily.share.copied'));
        }
      } catch (error) {
        // Closing the share sheet isn't an error.
        if (error instanceof DOMException && error.name === 'AbortError') return;
        show(td('daily.share.failed'), 'error');
        return;
      }
      void shareDailyAction({ attemptId, method });
    },
    [show],
  );

  switch (phase.kind) {
    case 'loading':
      return (
        <div className={styles.screen} role="status" aria-label={t('common.loading')}>
          <LoaderCircle
            aria-hidden="true"
            className="m-auto size-8 animate-spin motion-reduce:animate-none"
          />
        </div>
      );
    case 'error':
      return (
        <StateScreen
          icon={TriangleAlert}
          tone="bad"
          title={t('state.error.title')}
          body={t('state.error.body')}
        >
          <Button
            block
            onClick={() => {
              setPhase({ kind: 'loading' });
              void loadHome();
            }}
          >
            <RefreshCw aria-hidden="true" />
            {t('common.tryAgain')}
          </Button>
        </StateScreen>
      );
    case 'home':
      return (
        <DailyHome
          home={phase.home}
          hour={phase.hour}
          busy={busy}
          onPlay={() => {
            if (phase.home.attempt?.finished) void finish(phase.home.attempt.attemptId);
            else void start('today');
          }}
          onCatchUp={() => {
            void start('catchup');
          }}
        />
      );
    case 'question':
      return (
        <>
          <DailyQuestion
            question={phase.question}
            squares={phase.play.squares}
            points={phase.play.points}
            now={now}
            locking={phase.locking}
            onAnswer={(choice) => {
              void answer(choice);
            }}
            onLeave={() => {
              setLeaving(true);
            }}
          />
          <ConfirmDialog
            open={leaving}
            title={td('daily.leave.title')}
            body={td('daily.leave.body')}
            cancelLabel={td('daily.leave.stay')}
            confirmLabel={td('daily.leave.go')}
            onCancel={() => {
              setLeaving(false);
            }}
            onConfirm={() => {
              setLeaving(false);
              void loadHome();
            }}
          />
        </>
      );
    case 'reveal':
      return (
        <DailyReveal
          key={phase.reveal.position}
          question={phase.question}
          reveal={phase.reveal}
          squares={phase.play.squares}
          points={phase.play.points}
          busy={busy}
          onLeave={() => {
            // Between questions nothing is lost: the next one isn't open yet.
            void loadHome();
          }}
          onNext={() => {
            void next();
          }}
          onDeeper={() => {
            void noteDailyAction({
              attemptId: phase.play.attemptId,
              position: phase.reveal.position,
              type: 'go_deeper_opened',
            });
          }}
        />
      );
    case 'result':
      return (
        <>
          <Toaster toasts={toasts} onDismiss={dismiss} />
          <DailyResult
            result={phase.result}
            onSaved={(item) => {
              void noteDailyAction({
                attemptId: phase.result.attemptId,
                position: item.position,
                type: 'fact_saved',
              });
            }}
            onShare={(method, text) => {
              void share(phase.result.attemptId, method, text);
            }}
          />
        </>
      );
  }
}
