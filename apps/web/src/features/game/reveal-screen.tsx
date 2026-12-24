import type { QuestionView, RoundResult } from '@quizcrown/contracts';
import type { WorldSplit } from '@quizcrown/game-engine/display';
import { Check, Flame, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AnswerTile } from '@/components/brand/answer-tile';
import { t } from '@/copy';
import { WorldCard } from '@/features/daily/parts';
import soloStyles from '@/features/solo/solo.module.css';
import { formatPoints } from '@/lib/format';
import { cn } from '@/lib/cn';
import { play } from '@/lib/sound';
import wide from '@/room/wide.module.css';
import styles from './game.module.css';
import { NextButton, SLOTS, answerLabel, secondsUntil, type NextControl } from './parts';
import { LeaveButton } from './question-screen';

interface RevealScreenProps {
  result: RoundResult;
  question: QuestionView | null;
  meId: string;
  /** This phone's answer, if it knows it (it may have reloaded since). */
  myChoice: number | null;
  /** True when this phone saw the question and didn't answer: "Missed it" rather than "Not this time". */
  missed: boolean;
  /** Your streak before this round, for "Your 5-answer streak ended"; 0 if unknown. */
  streakBefore: number;
  endsAt: number;
  now: number;
  solo?: SoloReveal;
  /** The last question: the podium follows, not the standings (ADR-0034). */
  last?: boolean;
  /** For the host only, when there is a next question. */
  next?: NextControl;
}

/**
 * Solo's reveal (design guide §17, S3): how the world answered in place of the room's counts,
 * and a countdown to the next question. It stays through the leaderboard's slot too.
 */
export interface SoloReveal {
  world: WorldSplit | null;
  total: number;
  score: number;
  nextNo: number | null;
  /** The whole reveal, in ms, for the countdown bar. */
  spanMs: number;
  onLeave: () => void;
  next?: NextControl;
}

/** Screen 9: how you did, the right answer and why, and how the room did. */
export function RevealScreen(props: RevealScreenProps) {
  const { result, question, meId, myChoice, missed, streakBefore, endsAt, now, solo, last, next } =
    props;
  const mine = result.players.find((p) => p.playerId === meId);
  const correct = mine?.correct ?? false;
  const title = correct ? t('reveal.correct') : missed ? t('reveal.missed') : t('reveal.wrong');
  const points = mine?.points ?? 0;
  const base = points - (mine?.speedPoints ?? 0) - (mine?.streakPoints ?? 0);
  const answeredTotal = result.players.length;

  // Your own result, once per round: a chime, or a soft fall for wrong and missed.
  useEffect(() => {
    play(correct ? 'correct' : 'wrong');
  }, [result.roundId, correct]);

  return (
    <div className={cn(styles.screen, wide.wide)}>
      {solo ? (
        <div className={cn(styles.topbar, wide.full)}>
          <LeaveButton onLeave={solo.onLeave} />
          <span className={`${styles.pill} ${styles.count}`}>
            {t('solo.top', { n: result.no, total: solo.total })}
          </span>
          <span
            className={styles.pill}
            aria-label={t('question.score', { score: formatPoints(solo.score) })}
          >
            <span className={styles.score}>{formatPoints(solo.score)}</span>
          </span>
        </div>
      ) : null}
      <div className={wide.side}>
        <section
          className={cn(styles.result, !correct && (missed ? styles.missed : styles.wrong))}
          role="status"
          aria-label={t('reveal.summary', { title, points: formatPoints(points) })}
        >
          <div className={styles.resultHead}>
            <p className={styles.resultTitle}>
              {correct ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}
              {title}
            </p>
            <p className={cn(styles.total, points === 0 && styles.zero)}>
              {t('reveal.points', { points: formatPoints(points) })}
            </p>
          </div>
          {correct && mine ? (
            <dl className={styles.breakdown}>
              <div>
                <dt>{t('reveal.breakdown.base')}</dt>
                <dd>{formatPoints(base)}</dd>
              </div>
              <div>
                <dt>{t('reveal.breakdown.speed')}</dt>
                <dd>{formatPoints(mine.speedPoints)}</dd>
              </div>
              <div className={styles.heat}>
                <dt>{t('reveal.breakdown.streak', { n: mine.streak })}</dt>
                <dd>{formatPoints(mine.streakPoints)}</dd>
              </div>
            </dl>
          ) : null}
          {!correct && streakBefore >= 2 ? (
            <p className={styles.streakLost}>
              <Flame aria-hidden="true" />
              {t('reveal.streakLost', { n: streakBefore })}
            </p>
          ) : null}
          {result.explanation ? <p className={styles.explain}>{result.explanation}</p> : null}
        </section>
      </div>

      <div className={wide.main}>
        {question ? (
          <>
            <div className={`${styles.qcard} ${styles.compact}`}>
              <h2>{question.text}</h2>
            </div>
            <ul className={styles.answers}>
              {question.options.map((text, slot) => {
                const isCorrect = slot === result.correctChoice;
                const isMine = slot === myChoice;
                // Solo shows the world below, not a room of one's counts.
                const count = solo ? null : String(result.counts[slot] ?? 0);
                const withCount = (label: string) =>
                  count === null ? label : `${label} · ${count}`;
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
                            {withCount(t('reveal.breakdown.base'))}
                          </>
                        ) : isMine ? (
                          <>
                            <X aria-hidden="true" />
                            {withCount(t('answer.yours'))}
                          </>
                        ) : (
                          (count ?? undefined)
                        )
                      }
                      label={answerLabel(
                        slot,
                        text,
                        [
                          isCorrect && t('question.correctAnswer'),
                          isMine && t('question.yourAnswer'),
                        ]
                          .filter(Boolean)
                          .join(', ') || undefined,
                      )}
                      disabled
                    />
                  </li>
                );
              })}
            </ul>
          </>
        ) : null}
      </div>

      <div className={wide.side}>
        {solo ? (
          <SoloFooter
            solo={solo}
            result={result}
            question={question}
            myChoice={myChoice}
            endsAt={endsAt}
            now={now}
          />
        ) : (
          <div className={`${styles.footer} mt-auto`}>
            <span>{t('reveal.gotIt', { count: result.gotIt, total: answeredTotal })}</span>
            <span className={styles.footerEnd}>
              {t(last ? 'reveal.finale' : 'reveal.next', { seconds: secondsUntil(endsAt, now) })}
            </span>
            {next ? <NextButton next={next} /> : null}
          </div>
        )}
      </div>
    </div>
  );
}

function SoloFooter({
  solo,
  result,
  question,
  myChoice,
  endsAt,
  now,
}: {
  solo: SoloReveal;
  result: RoundResult;
  question: QuestionView | null;
  myChoice: number | null;
  endsAt: number;
  now: number;
}) {
  const seconds = secondsUntil(endsAt, now);
  const text = (s: number) =>
    solo.nextNo === null ? t('solo.last', { s }) : t('solo.next', { n: solo.nextNo, s });
  // Read once, politely, when the reveal opens; never every second (design guide §17).
  const [announcement] = useState(() =>
    solo.nextNo === null ? text(seconds) : t('solo.nextAnnounce', { s: seconds }),
  );
  const left = Math.min(1, Math.max(0, (endsAt - now) / solo.spanMs));
  return (
    <>
      {solo.world && question && result.correctChoice !== null ? (
        <WorldCard
          world={solo.world}
          options={question.options}
          correctChoice={result.correctChoice}
          choice={myChoice}
          title={t('solo.world.title')}
          firstText={t('solo.world.first')}
        />
      ) : null}
      <div className={`${soloStyles.next} mt-auto`}>
        <div className={soloStyles.bar} aria-hidden="true">
          <span style={{ width: `${String(Math.round(left * 1000) / 10)}%` }} />
        </div>
        <p aria-hidden="true">{text(seconds)}</p>
        <p className="sr-only" role="status">
          {announcement}
        </p>
        {solo.next ? <NextButton next={solo.next} solo /> : null}
      </div>
    </>
  );
}
