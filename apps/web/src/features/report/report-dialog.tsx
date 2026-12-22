'use client';

import type { ReportQuestionInput, ReportReason } from '@quizcrown/contracts';
import { Check } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import overlay from '@/components/ui/overlay.module.css';
import { t } from '@/copy';
import { reportQuestionAction } from './actions';
import styles from './report.module.css';

/** What is being reported: a round of a room's game, or one question of your own Daily. */
export type ReportTarget =
  { kind: 'round'; roundId: string } | { kind: 'daily'; attemptId: string; position: number };

/** One question the player was shown, in the order they saw it. */
export interface ReportItem {
  no: number;
  text: string;
  target: ReportTarget;
}

// The reasons, in the order shown. Types only from contracts: a value import would bring Zod into
// the page.
const REASONS = [
  'wrong',
  'unclear',
  'outdated',
  'offensive',
] as const satisfies readonly ReportReason[];

// Questions this phone has reported since it loaded: they read "Sent" in the list.
const reported = new Set<string>();
const keyOf = (target: ReportTarget) =>
  target.kind === 'round' ? `r:${target.roundId}` : `d:${target.attemptId}:${target.position}`;

type Step = { at: 'pick' } | { at: 'reason'; item: ReportItem; failed: boolean } | { at: 'sent' };

/**
 * "Was any question wrong or unclear?" after the game (ADR-0030): a quiet line under the rating
 * card or the Daily result. It opens the game's questions, then the reasons; one tap sends the
 * report, and the thanks show in the same dialog. Anonymous: nothing but the reason leaves the
 * phone. The native modal dialog traps focus, closes on Escape and returns focus to the line.
 */
export function ReportQuestions({ items }: { items: readonly ReportItem[] }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>({ at: 'pick' });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  if (items.length === 0) return null;

  function send(item: ReportItem, reason: ReportReason) {
    if (busy) return;
    setBusy(true);
    const input: ReportQuestionInput = { ...item.target, reason };
    reportQuestionAction(input)
      .then((result) => {
        if (result.ok) {
          reported.add(keyOf(item.target));
          setStep({ at: 'sent' });
        } else setStep({ at: 'reason', item, failed: true });
      })
      .catch(() => {
        setStep({ at: 'reason', item, failed: true });
      })
      .finally(() => {
        setBusy(false);
      });
  }

  const close = () => {
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        className={styles.link}
        onClick={() => {
          setStep({ at: 'pick' });
          setOpen(true);
        }}
      >
        {t('report.ask')}
      </button>
      <dialog
        ref={dialogRef}
        className={`${overlay.dialog} ${styles.dialog}`}
        aria-labelledby={titleId}
        onClose={close}
      >
        <h2 id={titleId}>{t('report.title')}</h2>
        {step.at === 'sent' ? (
          <>
            <p role="status">{t('report.thanks')}</p>
            <div className={styles.stack}>
              {/* eslint-disable-next-line jsx-a11y/no-autofocus -- the main action left */}
              <Button type="button" block autoFocus onClick={close}>
                {t('report.done')}
              </Button>
              <button
                type="button"
                className={styles.link}
                onClick={() => {
                  setStep({ at: 'pick' });
                }}
              >
                {t('report.another')}
              </button>
            </div>
          </>
        ) : step.at === 'reason' ? (
          <>
            <p className={styles.chosen}>
              <span>{t('report.question', { n: step.item.no })}</span>
              {step.item.text}
            </p>
            <p>{step.failed ? t('report.failed') : t('report.body')}</p>
            <div className={styles.stack}>
              {REASONS.map((reason) => (
                <Button
                  key={reason}
                  type="button"
                  variant="ghost"
                  block
                  disabled={busy}
                  aria-busy={busy}
                  onClick={() => {
                    send(step.item, reason);
                  }}
                >
                  {t(`report.reason.${reason}`)}
                </Button>
              ))}
              <button
                type="button"
                className={styles.link}
                onClick={() => {
                  setStep({ at: 'pick' });
                }}
              >
                {t('report.back')}
              </button>
            </div>
          </>
        ) : (
          <>
            <p>{t('report.pick')}</p>
            <ul className={styles.list}>
              {items.map((item) => {
                const done = reported.has(keyOf(item.target));
                return (
                  <li key={keyOf(item.target)}>
                    <button
                      type="button"
                      className={styles.item}
                      disabled={done}
                      onClick={() => {
                        setStep({ at: 'reason', item, failed: false });
                      }}
                    >
                      <span className={styles.no}>{t('report.question', { n: item.no })}</span>
                      <span className={styles.text}>{item.text}</span>
                      {done ? (
                        <span className={styles.sent}>
                          <Check aria-hidden="true" />
                          {t('report.sent')}
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className={styles.stack}>
              <button type="button" className={styles.link} onClick={close}>
                {t('report.cancel')}
              </button>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
