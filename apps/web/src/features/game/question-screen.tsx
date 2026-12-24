'use client';

import type { QuestionView } from '@quizcrown/contracts';
import { useCallback, useEffect } from 'react';
import { AnswerRow } from '@/components/room/answer-row';
import { JewelRow, type JewelState } from '@/components/room/jewel';
import { questionLength } from '@/components/room/play';
import { PlayBar } from '@/components/room/play-bar';
import play from '@/components/room/play.module.css';
import { TimerLine } from '@/components/room/timer-line';
import { SoundToggle } from '@/components/ui/sound-toggle';
import { t } from '@/copy';
import { tr } from '@/copy/room';
import { CATEGORIES } from '@/features/host/categories';
import { cn } from '@/lib/cn';
import { formatPoints } from '@/lib/format';
import { buzz, play as playSound } from '@/lib/sound';
import type { MyAnswer } from '@/room/use-game';
import { SLOTS, answerLabel } from './parts';

interface QuestionScreenProps {
  no: number;
  question: QuestionView | null;
  endsAt: number;
  timeLimitMs: number;
  now: number;
  timesUp: boolean;
  score: number;
  /** This phone's jewels, the question on screen as `current`. */
  jewels: readonly JewelState[];
  mine: MyAnswer | null;
  answered: { answered: number; eligible: number } | null;
  onAnswer: (choice: number) => void;
  /** Solo (design guide §17): Leave, which asks first. */
  solo?: { onLeave: () => void };
  /**
   * A big screen is paired (design guide §21, P1): with Buttons only, the question is on the
   * screen and the phone shows "Look at the screen" over four lettered rows.
   */
  screen?: { buttonsOnly: boolean };
}

const KEYS: Record<string, number> = { '1': 0, '2': 1, '3': 2, '4': 3, a: 0, b: 1, c: 2, d: 3 };
/** "Checking answers…" only if the close takes longer than this (design guide §10). */
const CHECKING_AFTER_MS = 600;

/**
 * A room's question in the crown room (ADR-0043), as the Daily's: the jewels, the timer line,
 * the question, and lettered rows near the thumb. A tap says "Locked" and dims the rest; nothing
 * turns colour until the server replies. Below, how many have answered.
 */
export function QuestionScreen(props: QuestionScreenProps) {
  const {
    no,
    question,
    endsAt,
    timeLimitMs,
    now,
    timesUp,
    score,
    jewels,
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
      playSound('lock');
      buzz();
      onAnswer(choice);
    },
    [onAnswer],
  );
  const category = question ? CATEGORIES.find((c) => c.id === question.categoryId) : undefined;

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
    if (!timesUp && whole >= 1 && whole <= 5) playSound(whole <= 3 ? 'tickUrgent' : 'tick');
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
  const missedIt = timesUp && mine?.state !== 'locked';

  return (
    <div className={cn(play.screen, play.ask)}>
      <PlayBar
        title={tr('play.question', { n: no })}
        points={formatPoints(score)}
        extra={<SoundToggle compact />}
        {...(solo ? { onLeave: solo.onLeave, leaveLabel: t('solo.leave') } : {})}
      />
      <JewelRow states={jewels} className={play.jewels} />
      <TimerLine secondsLeft={left} totalSeconds={timeLimitMs / 1000} split />
      <p className="sr-only" aria-live="polite">
        {[10, 5].includes(whole) ? tr('timer.urgent', { seconds: whole }) : ''}
      </p>

      <div className={play.prompt}>
        {lookUp ? (
          <>
            <h1 className={play.question}>{t('screen.look')}</h1>
            {/* The question is still read out to anyone who can't see the screen. */}
            {question ? <p className="sr-only">{question.text}</p> : null}
          </>
        ) : (
          <>
            <p className={play.kicker}>{category ? t(category.label) : t('common.loading')}</p>
            <h1
              className={play.question}
              data-length={question ? questionLength(question.text) : undefined}
            >
              {question?.text ?? ''}
            </h1>
          </>
        )}
      </div>

      {question ? (
        <ul className={play.answers}>
          {question.options.map((text, slot) => {
            const picked = mine?.choice === slot;
            const tag = picked
              ? mine.state === 'locking'
                ? t('question.locking')
                : mine.state === 'locked'
                  ? tr('row.locked')
                  : t('question.tooLate')
              : undefined;
            return (
              <li key={SLOTS[slot]}>
                <AnswerRow
                  letter={SLOTS[slot] ?? 'a'}
                  text={lookUp ? '' : text}
                  state={picked ? 'locked' : mine || timesUp ? 'dim' : 'idle'}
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
      ) : (
        <ul className={play.answers} />
      )}

      {missedIt ? (
        <p className={play.hint} role="status">
          {tr('reveal.timeUp')}
          {now - endsAt > CHECKING_AFTER_MS ? ` ${t('question.checking')}` : null}
        </p>
      ) : status ? (
        <p className={play.hint} role="status">
          {status}
        </p>
      ) : (
        <p className={play.hint}>
          {answered
            ? t('question.progress', { answered: answered.answered, total: answered.eligible })
            : tr('play.hint')}
        </p>
      )}
    </div>
  );
}
