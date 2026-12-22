'use client';

import { Check, ChevronDown, Flame, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { AnswerTile } from '@/components/brand/answer-tile';
import { Button } from '@/components/ui/button';
import { t } from '@/copy';
import { worldAnnouncement } from '@/daily/view';
import { SLOTS, answerLabel } from '@/features/game/parts';
import gameStyles from '@/features/game/game.module.css';
import { cn } from '@/lib/cn';
import { formatPoints } from '@/lib/format';
import { play } from '@/lib/sound';
import { ReportButton, ReportDialog, type ReportTarget } from '@/features/report/report-dialog';
import type { DailyQuestionView, DailyRevealView } from '@/server/commands/daily';
import styles from './daily.module.css';
import { WorldCard } from './parts';

interface RevealProps {
  attemptId: string;
  question: DailyQuestionView;
  reveal: DailyRevealView;
  busy: boolean;
  onNext: () => void;
  onDeeper: () => void;
}

/** D3: how you did and why, how the world did, Go deeper; the reveal waits for Next. */
export function DailyReveal({ attemptId, question, reveal, busy, onNext, onDeeper }: RevealProps) {
  const correct = reveal.outcome === 'correct';
  const missed = reveal.outcome === 'missed';
  const title = correct ? t('reveal.correct') : missed ? t('reveal.missed') : t('reveal.wrong');
  const base = reveal.points - reveal.speedPoints - reveal.streakPoints;
  const last = reveal.position === 7;
  const [deeper, setDeeper] = useState(false);
  const deeperId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [reporting, setReporting] = useState(false);
  const target: ReportTarget = { kind: 'daily', attemptId, position: reveal.position };

  // Focus moves to the result's title; a chime or a soft fall, once per reveal (the screen is
  // keyed by question, so Go deeper starts closed each time).
  useEffect(() => {
    titleRef.current?.focus();
    play(correct ? 'correct' : 'wrong');
  }, [reveal.position, correct]);

  // Enter or Space opens the next question.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (busy || reporting || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('button, a, input, textarea')) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onNext();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [busy, reporting, onNext]);

  return (
    <div className={styles.screen}>
      <section
        className={cn(
          gameStyles.result,
          !correct && (missed ? gameStyles.missed : gameStyles.wrong),
        )}
      >
        <div className={gameStyles.resultHead}>
          <h1 ref={titleRef} tabIndex={-1} className={gameStyles.resultTitle}>
            {correct ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}
            {title}
          </h1>
          <p className={cn(gameStyles.total, reveal.points === 0 && gameStyles.zero)}>
            {t('reveal.points', { points: formatPoints(reveal.points) })}
          </p>
        </div>
        {correct ? (
          <dl className={gameStyles.breakdown}>
            <div>
              <dt>{t('reveal.breakdown.base')}</dt>
              <dd>{formatPoints(base)}</dd>
            </div>
            <div>
              <dt>{t('reveal.breakdown.speed')}</dt>
              <dd>{formatPoints(reveal.speedPoints)}</dd>
            </div>
            <div className={gameStyles.heat}>
              <dt>{t('reveal.breakdown.streak', { n: reveal.streak })}</dt>
              <dd>{formatPoints(reveal.streakPoints)}</dd>
            </div>
          </dl>
        ) : null}
        {!correct && reveal.streakBefore >= 2 ? (
          <p className={gameStyles.streakLost}>
            <Flame aria-hidden="true" />
            {t('reveal.streakLost', { n: reveal.streakBefore })}
          </p>
        ) : null}
        {reveal.explanation ? <p className={gameStyles.explain}>{reveal.explanation}</p> : null}
        {reveal.tMs !== null && reveal.choice !== null ? (
          <p className={styles.muted}>
            {t('daily.reveal.answered', { s: (reveal.tMs / 1000).toFixed(1) })}
          </p>
        ) : null}
      </section>
      <p className="sr-only" aria-live="polite">
        {t('daily.reveal.announce', {
          title,
          points: formatPoints(reveal.points),
          world: worldAnnouncement(reveal.world),
        })}
      </p>

      <ul className={gameStyles.answers}>
        {question.options.map((text, slot) => {
          const isCorrect = slot === reveal.correctChoice;
          const isMine = slot === reveal.choice;
          return (
            <li key={SLOTS[slot]}>
              <AnswerTile
                slot={SLOTS[slot] ?? 'a'}
                text={text}
                state={isCorrect ? 'correct' : isMine ? 'wrong' : 'dimmed'}
                tag={
                  isCorrect ? (
                    <>
                      <Check aria-hidden="true" />
                      {isMine ? t('answer.yours') : t('answer.correct')}
                    </>
                  ) : isMine ? (
                    <>
                      <X aria-hidden="true" />
                      {t('answer.yours')}
                    </>
                  ) : undefined
                }
                label={answerLabel(
                  slot,
                  text,
                  [isCorrect && t('question.correctAnswer'), isMine && t('question.yourAnswer')]
                    .filter(Boolean)
                    .join(', ') || undefined,
                )}
                disabled
              />
            </li>
          );
        })}
      </ul>

      <WorldCard
        world={reveal.world}
        options={question.options}
        correctChoice={reveal.correctChoice}
        choice={reveal.choice}
      />

      {reveal.deeper ? (
        <section className={styles.card}>
          <button
            type="button"
            className={styles.deeperButton}
            aria-expanded={deeper}
            aria-controls={deeperId}
            onClick={() => {
              if (!deeper) onDeeper();
              setDeeper(!deeper);
            }}
          >
            {t('daily.deeper')}
            <ChevronDown aria-hidden="true" />
          </button>
          <p id={deeperId} className={styles.deeperText} hidden={!deeper}>
            {reveal.deeper}
          </p>
        </section>
      ) : null}

      <ReportDialog
        target={reporting ? target : null}
        onClose={() => {
          setReporting(false);
        }}
      />

      <div className={styles.pinned}>
        <Button size="lg" block disabled={busy} aria-busy={busy} onClick={onNext}>
          {last ? t('daily.seeResult') : t('daily.next')}
        </Button>
        <p className={cn(styles.muted, styles.hint)}>{t('daily.waits')}</p>
        <div className="flex justify-center">
          <ReportButton
            target={target}
            onOpen={() => {
              setReporting(true);
            }}
          />
        </div>
      </div>
    </div>
  );
}
