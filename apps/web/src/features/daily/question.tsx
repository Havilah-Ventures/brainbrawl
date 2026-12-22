'use client';

import type { DailySquare } from '@quizcrown/contracts';
import { Check, Hourglass, LoaderCircle, LogOut } from 'lucide-react';
import { useCallback, useEffect } from 'react';
import { AnswerTile } from '@/components/brand/answer-tile';
import { TimerRing } from '@/components/brand/timer-ring';
import { Button } from '@/components/ui/button';
import { t } from '@/copy';
import { progressLabel } from '@/daily/view';
import { SLOTS, answerLabel } from '@/features/game/parts';
import gameStyles from '@/features/game/game.module.css';
import { cn } from '@/lib/cn';
import { formatPoints } from '@/lib/format';
import { buzz, play } from '@/lib/sound';
import type { DailyQuestionView } from '@/server/commands/daily';
import styles from './daily.module.css';
import { Squares } from './parts';

const KEYS: Record<string, number> = { '1': 0, '2': 1, '3': 2, '4': 3, a: 0, b: 1, c: 2, d: 3 };

interface QuestionProps {
  question: DailyQuestionView;
  theme: string;
  squares: readonly (DailySquare | null)[];
  points: number;
  /** Server time now, estimated (display only). */
  now: number;
  /** The slot tapped, while it locks. */
  locking: number | null;
  onAnswer: (choice: number) => void;
  onLeave: () => void;
}

/** D2: the same tiles, shapes, keys and timer as rooms; the Daily's own top bar and progress. */
export function DailyQuestion(props: QuestionProps) {
  const { question, theme, squares, points, now, locking, onAnswer, onLeave } = props;
  const timesUp = now >= question.endsAt;
  const canAnswer = !timesUp && locking === null;
  const stumper = question.position === 7;

  const pick = useCallback(
    (choice: number) => {
      play('lock');
      buzz();
      onAnswer(choice);
    },
    [onAnswer],
  );

  // Keys 1–4 and A–D answer (design guide §10).
  useEffect(() => {
    if (!canAnswer) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const choice = KEYS[event.key.toLowerCase()];
      if (choice !== undefined) pick(choice);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [canAnswer, pick]);

  const left = Math.max(0, (question.endsAt - now) / 1000);
  const whole = Math.ceil(left);
  useEffect(() => {
    if (!timesUp && whole >= 1 && whole <= 5) play(whole <= 3 ? 'tickUrgent' : 'tick');
  }, [whole, timesUp]);

  return (
    <div className={styles.screen}>
      <div className={styles.top}>
        <Button variant="ghost" size="icon" aria-label={t('daily.q.leave')} onClick={onLeave}>
          <LogOut aria-hidden="true" />
        </Button>
        <span className={styles.topLabel}>{t('daily.q.top', { theme })}</span>
        <span
          className={styles.points}
          aria-label={t('question.score', { score: formatPoints(points) })}
        >
          {formatPoints(points)}
        </span>
      </div>

      <Squares
        squares={squares}
        now={question.position}
        label={progressLabel(squares, question.position)}
      />

      <div className={gameStyles.timer}>
        <TimerRing secondsLeft={left} totalSeconds={question.timeLimitMs / 1000} />
      </div>
      <p className="sr-only" aria-live="polite">
        {[10, 5].includes(whole) ? t('timer.label', { seconds: whole }) : ''}
      </p>

      <div className={gameStyles.qcard}>
        <p className={cn(styles.overline, stumper && styles.stumper)}>
          {t('daily.q.meta', {
            n: question.position,
            difficulty: stumper ? t('daily.q.stumper') : t(`difficulty.${question.difficulty}`),
          })}
        </p>
        <h1>{question.text}</h1>
      </div>

      <ul className={cn(gameStyles.answers, gameStyles.answersBottom)}>
        {question.options.map((text, slot) => {
          const picked = locking === slot;
          return (
            <li key={SLOTS[slot]}>
              <AnswerTile
                slot={SLOTS[slot] ?? 'a'}
                text={text}
                state={picked ? 'picked' : locking !== null || timesUp ? 'dimmed' : 'idle'}
                tag={
                  picked ? (
                    <>
                      <LoaderCircle aria-hidden="true" />
                      {t('question.locking')}
                    </>
                  ) : undefined
                }
                label={answerLabel(slot, text, picked ? t('question.yourAnswer') : undefined)}
                disabled={!canAnswer}
                onSelect={() => {
                  pick(slot);
                }}
              />
            </li>
          );
        })}
      </ul>

      {timesUp && locking === null ? (
        <div className={gameStyles.banner} role="status">
          <Hourglass aria-hidden="true" />
          <span>{t('question.timeUp')}</span>
        </div>
      ) : (
        <p className={cn(styles.muted, styles.hint)}>
          {locking !== null ? (
            <>
              <Check aria-hidden="true" className="inline size-4" /> {t('question.locked')}
            </>
          ) : (
            t('daily.q.hint')
          )}
        </p>
      )}
    </div>
  );
}
