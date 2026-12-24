'use client';

import type { DailySquare } from '@quizcrown/contracts';
import { useCallback, useEffect } from 'react';
import { AnswerRow } from '@/components/room/answer-row';
import { JewelRow } from '@/components/room/jewel';
import { questionLength } from '@/components/room/play';
import { PlayBar } from '@/components/room/play-bar';
import play from '@/components/room/play.module.css';
import { TimerLine } from '@/components/room/timer-line';
import { t } from '@/copy';
import { td } from '@/copy/daily';
import { tr } from '@/copy/room';
import { dailyJewels } from '@/daily/view';
import { SLOTS, answerLabel } from '@/features/game/parts';
import { cn } from '@/lib/cn';
import { formatPoints } from '@/lib/format';
import { buzz, play as playSound } from '@/lib/sound';
import type { DailyQuestionView } from '@/server/commands/daily';

const KEYS: Record<string, number> = { '1': 0, '2': 1, '3': 2, '4': 3, a: 0, b: 1, c: 2, d: 3 };

interface QuestionProps {
  question: DailyQuestionView;
  squares: readonly (DailySquare | null)[];
  points: number;
  /** Server time now, estimated (display only). */
  now: number;
  /** The slot tapped, while it locks. */
  locking: number | null;
  onAnswer: (choice: number) => void;
  onLeave: () => void;
}

/**
 * D2 in the crown room (ADR-0043): the jewels, the timer line, the question, and four lettered
 * rows near the thumb. A tap says "Locked" and dims the rest; nothing turns colour until the
 * server replies.
 */
export function DailyQuestion(props: QuestionProps) {
  const { question, squares, points, now, locking, onAnswer, onLeave } = props;
  const timesUp = now >= question.endsAt;
  const canAnswer = !timesUp && locking === null;
  const stumper = question.position === 7;

  const pick = useCallback(
    (choice: number) => {
      playSound('lock');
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
    if (!timesUp && whole >= 1 && whole <= 5) playSound(whole <= 3 ? 'tickUrgent' : 'tick');
  }, [whole, timesUp]);

  return (
    <div className={cn(play.screen, play.ask)}>
      <PlayBar
        title={tr('play.question', { n: question.position })}
        points={formatPoints(points)}
        leaveLabel={td('daily.q.leave')}
        onLeave={onLeave}
      />
      <JewelRow states={dailyJewels(squares, question.position)} className={play.jewels} />
      <TimerLine secondsLeft={left} totalSeconds={question.timeLimitMs / 1000} split />
      <p className="sr-only" aria-live="polite">
        {[10, 5].includes(whole) ? tr('timer.urgent', { seconds: whole }) : ''}
      </p>

      <div className={play.prompt}>
        {stumper ? <p className={play.kicker}>{td('play.stumper')}</p> : null}
        <h1 className={play.question} data-length={questionLength(question.text)}>
          {question.text}
        </h1>
      </div>

      <ul className={play.answers}>
        {question.options.map((text, slot) => {
          const picked = locking === slot;
          return (
            <li key={SLOTS[slot]}>
              <AnswerRow
                letter={SLOTS[slot] ?? 'a'}
                text={text}
                state={picked ? 'locked' : locking !== null || timesUp ? 'dim' : 'idle'}
                tag={picked ? tr('row.locked') : undefined}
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

      <p className={play.hint} role={timesUp && locking === null ? 'status' : undefined}>
        {timesUp && locking === null ? tr('reveal.timeUp') : tr('play.hint')}
      </p>
    </div>
  );
}
