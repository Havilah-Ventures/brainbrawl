'use client';

import type { DailySquare } from '@quizcrown/contracts';
import { ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { AnswerRow } from '@/components/room/answer-row';
import { JewelRow } from '@/components/room/jewel';
import { PlayBar } from '@/components/room/play-bar';
import play from '@/components/room/play.module.css';
import { Button } from '@/components/ui/button';
import { t } from '@/copy';
import { td } from '@/copy/daily';
import { tr } from '@/copy/room';
import { dailyJewels } from '@/daily/view';
import { worldAnnouncement, worldHeadline } from '@/room/world-words';
import { SLOTS, answerLabel } from '@/features/game/parts';
import { cn } from '@/lib/cn';
import { formatPoints } from '@/lib/format';
import { play as playSound } from '@/lib/sound';
import type { DailyQuestionView, DailyRevealView } from '@/server/commands/daily';

interface RevealProps {
  question: DailyQuestionView;
  reveal: DailyRevealView;
  /** The jewels and the score with this answer counted. */
  squares: readonly (DailySquare | null)[];
  points: number;
  busy: boolean;
  onNext: () => void;
  onDeeper: () => void;
  onLeave: () => void;
}

/**
 * D3 in the crown room (ADR-0043): "That's right." or "Not this time.", the points and why, how
 * the world answered, Go deeper, and the answers with the right one in purple. It waits for Next.
 */
export function DailyReveal(props: RevealProps) {
  const { question, reveal, squares, points, busy, onNext, onDeeper, onLeave } = props;
  const correct = reveal.outcome === 'correct';
  const missed = reveal.outcome === 'missed';
  const title = correct
    ? tr('reveal.right')
    : missed
      ? tr('reveal.timeUp')
      : tr('reveal.notThisTime');
  const answer = question.options[reveal.correctChoice] ?? '';
  const sub =
    correct && reveal.tMs !== null
      ? tr('reveal.pointsIn', {
          points: formatPoints(reveal.points),
          seconds: (reveal.tMs / 1000).toFixed(1),
        })
      : tr('reveal.itWas', { answer });
  const base = reveal.points - reveal.speedPoints - reveal.streakPoints;
  const split = [
    tr('reveal.split.answer', { points: formatPoints(base) }),
    tr('reveal.split.speed', { points: formatPoints(reveal.speedPoints) }),
    ...(reveal.streakPoints > 0
      ? [tr('reveal.split.streak', { points: formatPoints(reveal.streakPoints), n: reveal.streak })]
      : []),
  ].join(' · ');
  const nextLabel =
    reveal.position === 7
      ? td('reveal.result')
      : reveal.position === 6
        ? td('reveal.last')
        : tr('reveal.nextQuestion');
  const [deeper, setDeeper] = useState(false);
  const deeperId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const world = reveal.world;

  // Focus moves to the title; a chime or a soft fall, once per reveal (the screen is keyed by
  // question, so Go deeper starts closed each time).
  useEffect(() => {
    titleRef.current?.focus();
    playSound(correct ? 'correct' : 'wrong');
  }, [reveal.position, correct]);

  // Enter or Space opens the next question.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (busy || event.metaKey || event.ctrlKey || event.altKey) return;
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
  }, [busy, onNext]);

  return (
    <div className={cn(play.screen, play.told)}>
      <PlayBar
        title={tr('play.question', { n: reveal.position })}
        points={formatPoints(points)}
        leaveLabel={td('daily.q.leave')}
        onLeave={onLeave}
      />
      <JewelRow states={dailyJewels(squares)} className={play.jewels} />

      <section className={play.head}>
        <h1 ref={titleRef} tabIndex={-1} className={play.title}>
          {title}
        </h1>
        <p className={play.sub}>{sub}</p>
        {correct ? <p className={play.small}>{split}</p> : null}
        {!correct && reveal.streakBefore >= 2 ? (
          <p className={play.small}>{tr('reveal.streakEnded', { n: reveal.streakBefore })}</p>
        ) : null}
        {reveal.explanation ? <p className={play.body}>{reveal.explanation}</p> : null}
        <p className={play.body}>{worldHeadline(world, question.options)}</p>
        {reveal.deeper ? (
          <>
            <button
              type="button"
              className={play.more}
              aria-expanded={deeper}
              aria-controls={deeperId}
              onClick={() => {
                if (!deeper) onDeeper();
                setDeeper(!deeper);
              }}
            >
              {td('reveal.deeper')}
              <ChevronDown aria-hidden="true" />
            </button>
            <p id={deeperId} className={play.body} hidden={!deeper}>
              {reveal.deeper}
            </p>
          </>
        ) : null}
      </section>
      <p className="sr-only" aria-live="polite">
        {td('daily.reveal.announce', {
          title,
          points: formatPoints(reveal.points),
          world: worldAnnouncement(world),
        })}
      </p>

      <ul className={play.answers}>
        {question.options.map((text, slot) => {
          const isCorrect = slot === reveal.correctChoice;
          const isMine = slot === reveal.choice;
          const pct = world.kind === 'split' ? (world.options[slot] ?? 0) : null;
          const share = pct === null ? undefined : tr('reveal.share', { pct });
          const extra = [
            isCorrect && t('question.correctAnswer'),
            isMine && t('question.yourAnswer'),
            share,
          ]
            .filter(Boolean)
            .join(', ');
          return (
            <li key={SLOTS[slot]}>
              <AnswerRow
                letter={SLOTS[slot] ?? 'a'}
                text={text}
                state={isCorrect ? 'correct' : isMine ? 'mine' : 'dim'}
                tag={isMine ? tr('row.yours') : isCorrect ? tr('row.correct') : undefined}
                note={share}
                label={answerLabel(slot, text, extra || undefined)}
                disabled
              />
            </li>
          );
        })}
      </ul>

      <div className={play.foot}>
        <Button size="lg" block disabled={busy} aria-busy={busy} onClick={onNext}>
          {nextLabel}
        </Button>
        <p className={play.hint}>{td('reveal.waits')}</p>
      </div>
    </div>
  );
}
