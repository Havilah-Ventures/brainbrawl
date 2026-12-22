import type { QuestionView, RoundResult } from '@quizcrown/contracts';
import { Check, Flame, X } from 'lucide-react';
import { useEffect } from 'react';
import { AnswerTile } from '@/components/brand/answer-tile';
import { t } from '@/copy';
import { formatPoints } from '@/lib/format';
import { cn } from '@/lib/cn';
import { play } from '@/lib/sound';
import { ReportButton } from '@/features/report/report-dialog';
import styles from './game.module.css';
import { SLOTS, answerLabel, secondsUntil } from './parts';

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
  /** Opens "Report this question", which the game keeps open past the reveal. */
  onReport: () => void;
}

/** Screen 9: how you did, the right answer and why, and how the room did. */
export function RevealScreen(props: RevealScreenProps) {
  const { result, question, meId, myChoice, missed, streakBefore, endsAt, now, onReport } = props;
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
    <div className={styles.screen}>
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

      {question ? (
        <>
          <div className={`${styles.qcard} ${styles.compact}`}>
            <h2>{question.text}</h2>
          </div>
          <ul className={styles.answers}>
            {question.options.map((text, slot) => {
              const isCorrect = slot === result.correctChoice;
              const isMine = slot === myChoice;
              const count = String(result.counts[slot] ?? 0);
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
                          {`${t('reveal.breakdown.base')} · ${count}`}
                        </>
                      ) : isMine ? (
                        <>
                          <X aria-hidden="true" />
                          {`${t('answer.yours')} · ${count}`}
                        </>
                      ) : (
                        count
                      )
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
        </>
      ) : null}

      <div className="flex justify-center">
        <ReportButton target={{ kind: 'round', roundId: result.roundId }} onOpen={onReport} />
      </div>

      <div className={`${styles.footer} mt-auto`}>
        <span>{t('reveal.gotIt', { count: result.gotIt, total: answeredTotal })}</span>
        <span className={styles.footerEnd}>
          {t('reveal.next', { seconds: secondsUntil(endsAt, now) })}
        </span>
      </div>
    </div>
  );
}
