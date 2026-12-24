'use client';

import type { QuestionView } from '@quizcrown/contracts';
import { Check, CircleAlert, Hourglass, LoaderCircle, LogOut } from 'lucide-react';
import { useCallback, useEffect } from 'react';
import { AnswerTile } from '@/components/brand/answer-tile';
import { TimerRing } from '@/components/brand/timer-ring';
import { Button } from '@/components/ui/button';
import { SoundToggle } from '@/components/ui/sound-toggle';
import { t } from '@/copy';
import { CATEGORIES } from '@/features/host/categories';
import { formatPoints } from '@/lib/format';
import { buzz, play } from '@/lib/sound';
import type { MyAnswer } from '@/room/use-game';
import wide from '@/room/wide.module.css';
import styles from './game.module.css';
import { SLOTS, answerLabel } from './parts';

interface QuestionScreenProps {
  no: number;
  total: number;
  question: QuestionView | null;
  endsAt: number;
  timeLimitMs: number;
  now: number;
  timesUp: boolean;
  score: number;
  mine: MyAnswer | null;
  answered: { answered: number; eligible: number } | null;
  onAnswer: (choice: number) => void;
  /** Solo (design guide §17, S3): a Leave button and "Solo · Q 3/10" in the top bar. */
  solo?: { onLeave: () => void };
  /**
   * A big screen is paired (design guide §21, P1): big answer buttons; with Buttons only, the
   * question is on the screen and the phone shows "Look at the screen".
   */
  screen?: { buttonsOnly: boolean };
}

const KEYS: Record<string, number> = { '1': 0, '2': 1, '3': 2, '4': 3, a: 0, b: 1, c: 2, d: 3 };
/** "Checking answers…" only if the close takes longer than this (design guide §10). */
const CHECKING_AFTER_MS = 600;

/** Screens 7–8: answer fast, see that it's locked, or that time ran out. */
export function QuestionScreen(props: QuestionScreenProps) {
  const {
    no,
    total,
    question,
    endsAt,
    timeLimitMs,
    now,
    timesUp,
    score,
    mine,
    answered,
    onAnswer,
    solo,
    screen,
  } = props;
  const lookUp = screen?.buttonsOnly === true;
  const canAnswer = !timesUp && mine === null && question !== null;
  // Tapping is the lock: the sound and buzz answer the tap at once (design guide §10).
  const pick = useCallback(
    (choice: number) => {
      play('lock');
      buzz();
      onAnswer(choice);
    },
    [onAnswer],
  );
  const category = question ? CATEGORIES.find((c) => c.id === question.categoryId) : undefined;
  const CategoryIcon = category?.icon;

  // Keys 1–4 and A–D answer on laptops (design guide §10).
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

  const left = Math.max(0, (endsAt - now) / 1000);
  const whole = Math.ceil(left);

  // A tick each second of the last five, sharper in the last three.
  useEffect(() => {
    if (!timesUp && whole >= 1 && whole <= 5) play(whole <= 3 ? 'tickUrgent' : 'tick');
  }, [whole, timesUp]);
  const waitingFor = answered ? Math.max(0, answered.eligible - answered.answered) : 0;
  let status: string | null = null;
  if (mine?.state === 'locked') {
    status = `${t('question.lockedAt', { seconds: mine.lockedAtS.toFixed(1) })}${
      waitingFor > 0
        ? ` · ${t(waitingFor === 1 ? 'question.waitingForOne' : 'question.waitingForMany', { count: waitingFor })}`
        : ''
    }`;
  }

  return (
    <div className={`${styles.screen} ${wide.wide}`}>
      <div className={`${styles.topbar} ${wide.full}`}>
        {solo ? <LeaveButton onLeave={solo.onLeave} /> : null}
        <span className={`${styles.pill} ${styles.count}`}>
          {t(solo ? 'solo.top' : 'question.counter', { n: no, total })}
        </span>
        {category && CategoryIcon ? (
          <span className={styles.pill}>
            <CategoryIcon aria-hidden="true" />
            {t(category.label)}
          </span>
        ) : null}
        <span
          className={styles.pill}
          aria-label={t('question.score', { score: formatPoints(score) })}
        >
          <span className={styles.score}>{formatPoints(score)}</span>
        </span>
        <SoundToggle compact />
      </div>

      <div className={wide.side}>
        <div className={styles.timer}>
          <TimerRing secondsLeft={left} totalSeconds={timeLimitMs / 1000} />
        </div>
        <p className="sr-only" aria-live="polite">
          {[10, 5].includes(Math.ceil(left)) ? t('timer.label', { seconds: Math.ceil(left) }) : ''}
        </p>
      </div>

      <div className={wide.main}>
        {lookUp ? (
          <div className={`${styles.qcard} ${styles.lookUp}`}>
            <h2>{t('screen.look')}</h2>
            {/* The question is still read out to anyone who can't see the screen. */}
            {question ? <p className="sr-only">{question.text}</p> : null}
          </div>
        ) : (
          <div className={`${styles.qcard} ${screen ? styles.qcardSmall : ''}`}>
            <p className={styles.meta}>
              {question
                ? t('question.meta', { n: no, difficulty: t(`difficulty.${question.difficulty}`) })
                : t('common.loading')}
            </p>
            <h2>{question?.text ?? ''}</h2>
          </div>
        )}

        {question ? (
          <ul
            className={`${styles.answers} ${styles.answersBottom} ${screen ? styles.answersBig : ''} ${lookUp ? styles.answersBare : ''}`}
          >
            {question.options.map((text, slot) => {
              const picked = mine?.choice === slot;
              const tag = picked ? (
                mine.state === 'locking' ? (
                  <>
                    <LoaderCircle aria-hidden="true" />
                    {t('question.locking')}
                  </>
                ) : mine.state === 'locked' ? (
                  <>
                    <Check aria-hidden="true" />
                    {t('question.locked')}
                  </>
                ) : (
                  <>
                    <CircleAlert aria-hidden="true" />
                    {t('question.tooLate')}
                  </>
                )
              ) : undefined;
              return (
                <li key={SLOTS[slot]}>
                  <AnswerTile
                    slot={SLOTS[slot] ?? 'a'}
                    text={lookUp ? '' : text}
                    state={picked ? 'picked' : mine || timesUp ? 'dimmed' : 'idle'}
                    tag={tag}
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
        ) : null}

        {timesUp && mine?.state !== 'locked' ? (
          <div className={styles.banner} role="status">
            <Hourglass aria-hidden="true" />
            <span>
              {t('question.timeUp')}
              {now - endsAt > CHECKING_AFTER_MS ? <small>{t('question.checking')}</small> : null}
            </span>
          </div>
        ) : null}
      </div>

      <div className={wide.side}>
        {status ? (
          <p className={styles.status} role="status">
            {status}
          </p>
        ) : answered ? (
          <p className={styles.footer}>
            <span className={styles.footerEnd}>
              <strong>
                {t('question.progress', { answered: answered.answered, total: answered.eligible })}
              </strong>
            </span>
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** Solo's way out, at the start of the top bar; it asks first (design guide §17). */
export function LeaveButton({ onLeave }: { onLeave: () => void }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={t('solo.leave')}
      onClick={onLeave}
    >
      <LogOut aria-hidden="true" />
    </Button>
  );
}
