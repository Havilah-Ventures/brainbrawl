'use client';

import { ArrowLeft, Bookmark } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { t } from '@/copy';
import { gridLabel, readFacts, standingText, toggleFact } from '@/daily/view';
import { formatPoints } from '@/lib/format';
import type { DailyLearned, DailyResultView } from '@/server/commands/daily';
import styles from './daily.module.css';
import { Squares, StreakChip } from './parts';

interface ResultProps {
  result: DailyResultView;
  onHome: () => void;
  onSaved: (learned: DailyLearned) => void;
}

/** D4: the score, the grid, the streak and three facts. Sharing arrives with the next PR. */
export function DailyResult({ result, onHome, onSaved }: ResultProps) {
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
