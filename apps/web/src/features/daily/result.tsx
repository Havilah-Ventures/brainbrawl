'use client';

import { ArrowLeft, Bookmark, Share2, Swords, Zap } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { t } from '@/copy';
import {
  challengeLink,
  challengeShareText,
  gridLabel,
  gridShareText,
  readFacts,
  standingText,
  toggleFact,
  versusLine,
} from '@/daily/view';
import { cn } from '@/lib/cn';
import { formatPoints } from '@/lib/format';
import type { DailyLearned, DailyResultView } from '@/server/commands/daily';
import { ReportQuestions } from '@/features/report/report-dialog';
import styles from './daily.module.css';
import { Squares, StreakChip } from './parts';

interface ResultProps {
  result: DailyResultView;
  onHome: () => void;
  onSaved: (learned: DailyLearned) => void;
  /** Share this text (the share sheet, or the clipboard); fires `daily_shared` once sent. */
  onShare: (method: 'grid' | 'challenge', text: string) => void;
}

/** D4: the score, the grid, the streak, sharing, a friend's score and three facts. */
export function DailyResult({ result, onHome, onSaved, onShare }: ResultProps) {
  const theme = result.theme ?? t('daily.home.mix');
  const headingRef = useRef<HTMLHeadingElement>(null);
  // The result never renders on the server: the Daily screen starts by loading.
  const [saved, setSaved] = useState<ReadonlySet<string>>(
    () => new Set(readFacts(localStorage).map((f) => f.text)),
  );
  const standing = standingText(result.standing);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  let overline: string;
  if (result.kind === 'catchup') {
    overline =
      result.number === null
        ? t('daily.result.catchUpNoNumber')
        : t('daily.result.catchUp', { n: result.number });
  } else {
    overline =
      result.number === null
        ? t('daily.result.titleNoNumber', { theme })
        : t('daily.result.title', { n: result.number, theme });
  }

  return (
    <div className={styles.screen}>
      <div className={styles.homeTop}>
        <Button variant="ghost" size="icon" aria-label={t('daily.result.home')} onClick={onHome}>
          <ArrowLeft aria-hidden="true" />
        </Button>
        <p className={styles.overline}>{overline}</p>
        <span aria-hidden="true" />
      </div>

      <h1 ref={headingRef} tabIndex={-1} className={styles.scoreBig}>
        {t('daily.result.score', { score: result.correctCount })}
      </h1>
      <p className={styles.scoreSub}>
        {t('daily.result.points', { points: formatPoints(result.points) })}
        {standing ? (
          <>
            {' · '}
            <b>{standing}</b>
          </>
        ) : null}
      </p>
      <Squares squares={result.squares} label={gridLabel(result.squares)} center />
      {result.streak && result.streak.current >= 1 ? (
        <div className={styles.centerRow}>
          <StreakChip
            n={result.streak.current}
            best={result.streak.newBest && result.streak.current >= 2}
          />
        </div>
      ) : null}
      {result.streak && result.streak.current >= 3 ? (
        // Design guide §19, A1: a streak worth keeping can follow its player to a new phone.
        <Link className={styles.quietLink} href="/account">
          {t('daily.result.keepSafe')}
        </Link>
      ) : null}

      {result.versus ? (
        <section className={`${styles.card} ${styles.challenge}`} aria-labelledby="versus-line">
          <div className={styles.versus}>
            <div>
              <p className={styles.who}>{t('daily.challenge.you')}</p>
              <p
                className={cn(
                  styles.num,
                  result.versus.yours >= result.versus.theirs && styles.win,
                )}
              >
                {t('daily.result.score', { score: result.versus.yours })}
              </p>
            </div>
            <p className={styles.mid}>{t('daily.challenge.vs')}</p>
            <div>
              <p className={styles.who}>{t('daily.challenge.friend')}</p>
              <p
                className={cn(
                  styles.num,
                  result.versus.theirs >= result.versus.yours && styles.win,
                )}
              >
                {t('daily.result.score', { score: result.versus.theirs })}
              </p>
            </div>
          </div>
          <p id="versus-line" className={styles.worldHead}>
            {versusLine(result.versus)}
          </p>
        </section>
      ) : null}

      {result.challenge ? (
        <div className={styles.stack}>
          <Button
            size="lg"
            block
            onClick={() => {
              const link = challengeLink(window.location.origin, result.challenge ?? '');
              onShare(
                'grid',
                gridShareText({
                  number: result.number,
                  score: result.correctCount,
                  squares: result.squares,
                  streak: result.streak?.current ?? 0,
                  link,
                }),
              );
            }}
          >
            <Share2 aria-hidden="true" />
            {t('daily.result.share')}
          </Button>
          <Button
            variant="secondary"
            size="lg"
            block
            onClick={() => {
              const link = challengeLink(window.location.origin, result.challenge ?? '');
              onShare('challenge', challengeShareText(result.correctCount, link));
            }}
          >
            <Swords aria-hidden="true" />
            {t('daily.result.challenge')}
          </Button>
        </div>
      ) : null}

      {result.learned.length > 0 ? (
        <section className={styles.card} aria-labelledby="learned-title">
          <h2 id="learned-title" className={styles.overline}>
            {t('daily.result.learned')}
          </h2>
          <ul className={styles.learned}>
            {result.learned.map((item) => {
              const isSaved = saved.has(item.text);
              return (
                <li key={item.position}>
                  <span>
                    <strong>{item.answer}</strong>
                    {item.fact}
                  </span>
                  <button
                    type="button"
                    className={styles.save}
                    aria-pressed={isSaved}
                    aria-label={isSaved ? t('daily.result.saved') : t('daily.result.save')}
                    onClick={() => {
                      const now = toggleFact(localStorage, {
                        text: item.text,
                        answer: item.answer,
                        fact: item.fact,
                      });
                      setSaved((prev) => {
                        const next = new Set(prev);
                        if (now) next.add(item.text);
                        else next.delete(item.text);
                        return next;
                      });
                      if (now) onSaved(item);
                    }}
                  >
                    <Bookmark aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* Done for today, and more to play (design guide §17). */}
      <Button asChild variant="secondary" size="lg" block>
        <Link href="/solo" prefetch={false}>
          <Zap aria-hidden="true" />
          {t('solo.keepPlaying')}
        </Link>
      </Button>

      <ReportQuestions
        items={result.questions.map((q) => ({
          no: q.position,
          text: q.text,
          target: { kind: 'daily', attemptId: result.attemptId, position: q.position },
        }))}
      />

      <div className={styles.pair}>
        <Button asChild variant="ghost">
          <Link href="/host">{t('daily.home.create')}</Link>
        </Button>
        <Button asChild variant="ghost">
          <Link href="/join">{t('daily.home.join')}</Link>
        </Button>
      </div>
    </div>
  );
}
