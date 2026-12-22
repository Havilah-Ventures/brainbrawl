'use client';

import type { ReportQuestionInput, ReportReason } from '@quizcrown/contracts';
import { Flag } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import overlay from '@/components/ui/overlay.module.css';
import { t } from '@/copy';
import { reportQuestionAction } from './actions';
import styles from './report.module.css';

/** What is being reported: a round of a room's game, or one question of your own Daily. */
export type ReportTarget =
  { kind: 'round'; roundId: string } | { kind: 'daily'; attemptId: string; position: number };

// The reasons, in the order shown. Types only from contracts: a value import would bring Zod into
// the page.
const REASONS = [
  'wrong',
  'unclear',
  'outdated',
  'offensive',
] as const satisfies readonly ReportReason[];

// Questions this phone has reported since it loaded: the button reads "Reported" after.
const reported = new Set<string>();
const keyOf = (target: ReportTarget) =>
  target.kind === 'round' ? `r:${target.roundId}` : `d:${target.attemptId}:${target.position}`;

/** The small "Report this question" link on a reveal (ADR-0025). */
export function ReportButton({ target, onOpen }: { target: ReportTarget; onOpen: () => void }) {
  const done = reported.has(keyOf(target));
  return (
    <button type="button" className={styles.link} disabled={done} onClick={onOpen}>
      <Flag aria-hidden="true" />
      {done ? t('report.sent') : t('report.open')}
    </button>
  );
}

interface ReportDialogProps {
  /** The question to report; null keeps the dialog closed. */
  target: ReportTarget | null;
  onClose: () => void;
}

/**
 * Why the question is wrong, in one tap: the reason sends the report, and the thanks shows in
 * the same dialog. Anonymous; nothing but the reason leaves the phone. The native modal dialog
 * traps focus, closes on Escape and returns focus to the link.
 */
export function ReportDialog({ target, onClose }: ReportDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<'choose' | 'sent' | 'failed'>('choose');
  const open = target !== null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setState('choose');
      dialog.showModal();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  function send(reason: ReportReason) {
    if (!target || busy) return;
    setBusy(true);
    const input: ReportQuestionInput = { ...target, reason };
    reportQuestionAction(input)
      .then((result) => {
        if (result.ok) {
          reported.add(keyOf(target));
          setState('sent');
        } else setState('failed');
      })
      .catch(() => {
        setState('failed');
      })
      .finally(() => {
        setBusy(false);
      });
  }

  return (
    <dialog ref={dialogRef} className={overlay.dialog} aria-labelledby={titleId} onClose={onClose}>
      <h2 id={titleId}>{t('report.title')}</h2>
      {state === 'sent' ? (
        <>
          <p role="status">{t('report.thanks')}</p>
          {/* eslint-disable-next-line jsx-a11y/no-autofocus -- the only action left */}
          <Button type="button" block autoFocus onClick={onClose}>
            {t('report.done')}
          </Button>
        </>
      ) : (
        <>
          <p>{state === 'failed' ? t('report.failed') : t('report.body')}</p>
          <div className={styles.reasons}>
            {REASONS.map((reason) => (
              <Button
                key={reason}
                type="button"
                variant="ghost"
                block
                disabled={busy}
                aria-busy={busy}
                onClick={() => {
                  send(reason);
                }}
              >
                {t(`report.reason.${reason}`)}
              </Button>
            ))}
            <button
              type="button"
              className={`${styles.link} ${styles.cancel}`}
              // eslint-disable-next-line jsx-a11y/no-autofocus -- the safe choice gets focus
              autoFocus
              onClick={onClose}
            >
              {t('report.cancel')}
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}
