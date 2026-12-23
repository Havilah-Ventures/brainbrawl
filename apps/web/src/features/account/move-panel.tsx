'use client';

import { groupMoveCode } from '@quizcrown/contracts/move-code';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ScreenHeader } from '@/components/ui/screen-header';
import { ta } from '@/copy/account';
import { errorText } from '@/features/entry/error-text';
import { QrCode } from '@/features/lobby/qr-code';
import { moveStatusAction, startMoveAction, takeBackMoveAction } from './actions';
import styles from './account.module.css';
import { clearPendingMove, savePendingMove, type PendingMove } from './storage';

const POLL_MS = 4000;

function mmss(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60))}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * A3 · The move code (design guide §19): the code and its QR while the new phone uses it; taking
 * it back at any time; and the end, used or run out.
 */
export function MovePanel({ move }: { move: PendingMove }) {
  const [now, setNow] = useState(() => Date.now());
  const [status, setStatus] = useState<'waiting' | 'expired' | 'used' | 'gone'>('waiting');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const left = Date.parse(move.expiresAt) - now;
  // The status check in flight: a reload waits for it, so no request is cut off mid-way.
  const checkingRef = useRef<Promise<unknown> | null>(null);
  const leavingRef = useRef(false);

  useEffect(() => {
    const tick = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      window.clearInterval(tick);
    };
  }, []);

  useEffect(() => {
    if (status === 'used' || status === 'gone') return;
    let stop = false;
    // Read afresh after the await: a take-back may have started meanwhile.
    const halted = () => stop || leavingRef.current;
    const check = async () => {
      if (leavingRef.current || checkingRef.current) return;
      const pending = moveStatusAction({ takeBack: move.takeBack });
      checkingRef.current = pending;
      const result = await pending.finally(() => {
        checkingRef.current = null;
      });
      if (halted() || !result.ok) return;
      setStatus(result.value);
      if (result.value === 'used' || result.value === 'gone') clearPendingMove();
    };
    void check();
    const poll = window.setInterval(() => void check(), POLL_MS);
    return () => {
      stop = true;
      window.clearInterval(poll);
    };
  }, [move.takeBack, status]);

  async function takeBack(thenNewCode: boolean) {
    setBusy(true);
    setError(null);
    leavingRef.current = true;
    await checkingRef.current;
    const taken = await takeBackMoveAction({ takeBack: move.takeBack });
    if (!taken.ok) {
      leavingRef.current = false;
      setBusy(false);
      if (taken.error === 'move.code.gone') {
        clearPendingMove();
        setStatus('used');
      } else setError(errorText(taken.error));
      return;
    }
    clearPendingMove();
    if (thenNewCode) {
      const started = await startMoveAction();
      if (started.ok) savePendingMove(started.value);
    }
    window.location.replace('/account');
  }

  if (status === 'used' || status === 'gone') {
    return (
      <div className="flex flex-1 flex-col gap-4">
        <ScreenHeader title={ta('move.code.title')} back="/" />
        <p role="status" className="type-body">
          {ta('move.code.used')}
        </p>
        <Button asChild variant="primary" block>
          <Link href="/">{ta('move.code.fresh')}</Link>
        </Button>
      </div>
    );
  }

  const expired = status === 'expired' || left <= 0;
  const minutes = Math.ceil(left / 60_000);
  return (
    <div className="flex flex-1 flex-col gap-4">
      <ScreenHeader title={ta('move.code.title')} back="/" />
      {expired ? (
        <>
          <p role="status" className="type-body">
            {ta('move.code.expired')}
          </p>
          <Button
            type="button"
            variant="primary"
            block
            disabled={busy}
            onClick={() => void takeBack(false)}
          >
            {ta('move.code.takeBack')}
          </Button>
          <Button
            type="button"
            variant="ghost"
            block
            disabled={busy}
            onClick={() => void takeBack(true)}
          >
            {ta('move.code.new')}
          </Button>
        </>
      ) : (
        <>
          <section className={styles.card} aria-label={ta('move.code.title')}>
            <p
              className={styles.code}
              aria-label={ta('move.code.label', { code: move.code.split('').join(' ') })}
            >
              {groupMoveCode(move.code)}
            </p>
            <QrCode
              value={`${window.location.origin}/move#${move.code}`}
              label={ta('move.code.qr')}
              className={styles.qr}
            />
            <p className={styles.valid}>{ta('move.code.valid', { time: mmss(left) })}</p>
            <p className="sr-only" aria-live="polite">
              {minutes === 5 || minutes === 1 ? ta('move.code.announce', { minutes }) : ''}
            </p>
            <p className={styles.muted}>{ta('move.code.how')}</p>
          </section>
          <p className={styles.notice}>{ta('move.code.aside')}</p>
          <Button
            type="button"
            variant="ghost"
            block
            disabled={busy}
            onClick={() => void takeBack(false)}
          >
            {ta('move.code.keep')}
          </Button>
        </>
      )}
      {error ? (
        <p role="alert" className={styles.muted}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
