import type { QuestionView, RoundResult } from '@quizcrown/contracts';
import type { WorldSplit } from '@quizcrown/game-engine/display';
import { useEffect, useRef, useState } from 'react';
import { AnswerRow } from '@/components/room/answer-row';
import { JewelRow, type JewelState } from '@/components/room/jewel';
import { PlayBar } from '@/components/room/play-bar';
import play from '@/components/room/play.module.css';
import { Button } from '@/components/ui/button';
import { SoundToggle } from '@/components/ui/sound-toggle';
import { t } from '@/copy';
import { tr } from '@/copy/room';
import { worldHeadline } from '@/room/world-words';
import { cn } from '@/lib/cn';
import { formatPoints } from '@/lib/format';
import { play as playSound } from '@/lib/sound';
import { SLOTS, answerLabel, secondsUntil, type NextControl } from './parts';

interface RevealScreenProps {
  result: RoundResult;
  question: QuestionView | null;
  meId: string;
  /** This phone's answer, if it knows it (it may have reloaded since). */
  myChoice: number | null;
  /** When this phone locked it, in seconds (display only), if it knows. */
  lockedAtS: number | null;
  /** True when this phone saw the question and didn't answer: "Time's up." */
  missed: boolean;
  /** Your streak before this round, for "Your streak of 5 right answers ended"; 0 if unknown. */
  streakBefore: number;
  /** This phone's jewels with this round's set, and the score with it counted. */
  jewels: readonly JewelState[];
  score: number;
  endsAt: number;
  now: number;
  solo?: SoloReveal;
  /** The last question: the podium follows, not the standings (ADR-0034). */
  last?: boolean;
  /** A crown match: after the last question the crown moment comes first (ADR-0043). */
  crown?: boolean;
  /** For the host only, when there is a next question. */
  next?: NextControl;
}

/**
 * Solo's reveal (design guide §17, S3): how the world answered in place of the room's counts,
 * and a countdown to the next question. It stays through the leaderboard's slot too.
 */
export interface SoloReveal {
  world: WorldSplit | null;
  nextNo: number | null;
  onLeave: () => void;
  next?: NextControl;
}

/**
 * A room's reveal in the crown room (ADR-0043), as the Daily's: "That's right." or "Not this
 * time.", the points and why, then the answers with the right one in purple and how many in the
 * room chose each (solo: how the world did). The room moves on by the clock, or the host's Next.
 */
export function RevealScreen(props: RevealScreenProps) {
  const {
    result,
    question,
    meId,
    myChoice,
    lockedAtS,
    missed,
    streakBefore,
    jewels,
    score,
    endsAt,
    now,
    solo,
    last,
    crown,
    next,
  } = props;
  const mine = result.players.find((p) => p.playerId === meId);
  const correct = mine?.correct ?? false;
  const title = correct
    ? tr('reveal.right')
    : missed
      ? tr('reveal.timeUp')
      : tr('reveal.notThisTime');
  const points = mine?.points ?? 0;
  const answer =
    question && result.correctChoice !== null ? (question.options[result.correctChoice] ?? '') : '';
  const sub = correct
    ? lockedAtS === null
      ? tr('reveal.pointsWon', { points: formatPoints(points) })
      : tr('reveal.pointsIn', { points: formatPoints(points), seconds: lockedAtS.toFixed(1) })
    : answer
      ? tr('reveal.itWas', { answer })
      : null;
  const split =
    correct && mine
      ? [
          tr('reveal.split.answer', {
            points: formatPoints(points - mine.speedPoints - mine.streakPoints),
          }),
          tr('reveal.split.speed', { points: formatPoints(mine.speedPoints) }),
          ...(mine.streakPoints > 0
            ? [
                tr('reveal.split.streak', {
                  points: formatPoints(mine.streakPoints),
                  n: mine.streak,
                }),
              ]
            : []),
        ].join(' · ')
      : null;
  const titleRef = useRef<HTMLHeadingElement>(null);

  // Your own result, once per round: a chime, or a soft fall for wrong and missed. Focus moves to
  // the title so a screen reader starts there.
  useEffect(() => {
    titleRef.current?.focus();
    playSound(correct ? 'correct' : 'wrong');
  }, [result.roundId, correct]);

  const seconds = secondsUntil(endsAt, now);
  const world = solo?.world ?? null;

  return (
    <div className={cn(play.screen, play.told)}>
      <PlayBar
        title={tr('play.question', { n: result.no })}
        points={formatPoints(score)}
        extra={<SoundToggle compact />}
        {...(solo ? { onLeave: solo.onLeave, leaveLabel: t('solo.leave') } : {})}
      />
      <JewelRow states={jewels} className={play.jewels} />

      <section className={play.head}>
        <h1 ref={titleRef} tabIndex={-1} className={play.title}>
          {title}
        </h1>
        {sub ? <p className={play.sub}>{sub}</p> : null}
        {split ? <p className={play.small}>{split}</p> : null}
        {!correct && streakBefore >= 2 ? (
          <p className={play.small}>{tr('reveal.streakEnded', { n: streakBefore })}</p>
        ) : null}
        {result.explanation ? <p className={play.body}>{result.explanation}</p> : null}
        {solo ? (
          world && question ? (
            <p className={play.body}>{worldHeadline(world, question.options)}</p>
          ) : null
        ) : (
          <p className={play.body}>
            {tr('reveal.roomGot', { count: result.gotIt, total: result.players.length })}
          </p>
        )}
      </section>
      <p className="sr-only" aria-live="polite">
        {sub ? `${title} ${sub}` : title}
      </p>

      {question ? (
        <ul className={play.answers}>
          {question.options.map((text, slot) => {
            const isCorrect = slot === result.correctChoice;
            const isMine = slot === myChoice;
            // A room counts its players' picks; solo shows the world's share instead.
            const note = solo
              ? world?.kind === 'split'
                ? tr('reveal.share', { pct: world.options[slot] ?? 0 })
                : undefined
              : tr('reveal.chose', { n: result.counts[slot] ?? 0 });
            const extra = [
              isCorrect && t('question.correctAnswer'),
              isMine && t('question.yourAnswer'),
              note,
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
                  note={note}
                  label={answerLabel(slot, text, extra || undefined)}
                  disabled
                />
              </li>
            );
          })}
        </ul>
      ) : (
        <ul className={play.answers} />
      )}

      <RevealFoot
        text={
          solo
            ? solo.nextNo === null
              ? tr('count.result', { s: seconds })
              : tr('count.question', { n: solo.nextNo, s: seconds })
            : last
              ? tr(crown ? 'count.crown' : 'count.podium', { s: seconds })
              : tr('count.standings', { s: seconds })
        }
        announce={solo && solo.nextNo !== null ? t('solo.nextAnnounce', { s: seconds }) : undefined}
        next={solo ? solo.next : next}
        nextLabel={solo ? tr('reveal.nextQuestion') : tr('play.next')}
        nextAria={solo ? t('game.next.solo') : t('game.next.label')}
      />
    </div>
  );
}

/**
 * The foot: the one gold button when this phone may move on (the host, or a solo player), and
 * the countdown everyone else waits on. The countdown is read once, never every second.
 */
function RevealFoot({
  text,
  announce,
  next,
  nextLabel,
  nextAria,
}: {
  text: string;
  announce?: string | undefined;
  next?: NextControl | undefined;
  nextLabel: string;
  nextAria: string;
}) {
  // Read once when the reveal opens (solo), never every second; a room's line is read as it is.
  const [announcement] = useState(() => announce);
  return (
    <div className={play.foot}>
      {next ? (
        <Button
          size="lg"
          block
          disabled={next.busy}
          aria-busy={next.busy}
          aria-label={nextAria}
          onClick={next.onNext}
        >
          {nextLabel}
        </Button>
      ) : null}
      <p className={play.hint} aria-hidden={announcement ? true : undefined}>
        {text}
      </p>
      {announcement ? (
        <p className="sr-only" role="status">
          {announcement}
        </p>
      ) : null}
    </div>
  );
}
