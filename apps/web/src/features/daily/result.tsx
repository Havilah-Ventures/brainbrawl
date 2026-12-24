'use client';

import { Bookmark } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { HairlineList, StatRow } from '@/components/room/hairline-list';
import { JewelKey, JewelRow } from '@/components/room/jewel';
import { LinkGrid } from '@/components/room/link-grid';
import { Plaque } from '@/components/room/plaque-image';
import { TopBar, TopBarLink } from '@/components/room/top-bar';
import { Button } from '@/components/ui/button';
import { t } from '@/copy';
import { td, type DailyKey } from '@/copy/daily';
import {
  challengeLink,
  challengeShareText,
  dailyJewels,
  gridShareText,
  readFacts,
  standingText,
  toggleFact,
  versusLine,
} from '@/daily/view';
import { ReportQuestions } from '@/features/report/report-dialog';
import { formatPoints } from '@/lib/format';
import type { DailyLearned, DailyResultView } from '@/server/commands/daily';
import styles from './result.module.css';

const SCORE: readonly DailyKey[] = [
  'score.zero',
  'score.one',
  'score.two',
  'score.three',
  'score.four',
  'score.five',
  'score.six',
  'score.seven',
];

interface ResultProps {
  result: DailyResultView;
  onSaved: (learned: DailyLearned) => void;
  /** Share this text (the share sheet, or the clipboard); fires `daily_shared` once sent. */
  onShare: (method: 'grid' | 'challenge', text: string) => void;
}

/**
 * D4 in the crown room (ADR-0043): "Six of seven" on the brass, the jewels and their key, points
 * and streak, what was missed in full sentences, then Challenge a friend and Share my jewels.
 */
export function DailyResult({ result, onSaved, onShare }: ResultProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  // The result never renders on the server: the Daily screen starts by loading.
  const [saved, setSaved] = useState<ReadonlySet<string>>(
    () => new Set(readFacts(localStorage).map((f) => f.text)),
  );
  const standing = standingText(result.standing);
  const streak = result.streak?.current ?? 0;
  // One missed question above the buttons, so Challenge a friend stays near the first screen;
  // the rest of the day's facts follow them.
  const missedCount = result.squares.filter((s) => s === 'wrong' || s === 'missed').length;
  const first = result.learned.find((l) => {
    const square = result.squares[l.position - 1];
    return square === 'wrong' || square === 'missed';
  });
  const more = result.learned.filter((l) => l !== first);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const share = (method: 'grid' | 'challenge') => {
    const link = challengeLink(window.location.origin, result.challenge ?? '');
    onShare(
      method,
      method === 'challenge'
        ? challengeShareText(result.correctCount, link)
        : gridShareText({
            number: result.number,
            score: result.correctCount,
            squares: result.squares,
            streak,
            link,
          }),
    );
  };

  const facts = (items: readonly DailyLearned[]) => (
    <HairlineList className={styles.facts}>
      {items.map((item) => {
        const isSaved = saved.has(item.text);
        return (
          <li key={item.position} className={styles.fact}>
            <div>
              <p className={styles.factQuestion}>{item.text}</p>
              <p className={styles.factText}>
                {td('result.answer', { answer: item.answer })} {item.fact}
              </p>
            </div>
            <button
              type="button"
              className={styles.save}
              aria-pressed={isSaved}
              aria-label={isSaved ? td('daily.result.saved') : td('daily.result.save')}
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
    </HairlineList>
  );

  return (
    <div className={styles.screen}>
      <TopBar end={<TopBarLink href="/">{td('result.home')}</TopBarLink>} />

      {result.kind === 'catchup' ? (
        <p className={styles.caption}>
          {result.number === null
            ? td('daily.result.catchUpNoNumber')
            : td('daily.result.catchUp', { n: result.number })}
        </p>
      ) : null}

      <Plaque preload>
        <span ref={headingRef} tabIndex={-1} role="heading" aria-level={1}>
          {td(SCORE[result.correctCount] ?? 'score.zero')}
        </span>
      </Plaque>

      <div className={styles.jewels}>
        <JewelRow states={dailyJewels(result.squares)} />
        <JewelKey />
      </div>

      <div>
        <StatRow
          stats={[
            { value: formatPoints(result.points), label: td('result.points') },
            ...(streak >= 1
              ? [
                  {
                    value: streak === 1 ? td('result.day') : td('result.days', { n: streak }),
                    label: td('result.streak'),
                  },
                ]
              : []),
          ]}
        />
        {standing ? <p className={styles.caption}>{standing}</p> : null}
        {streak >= 3 ? (
          // Design guide §19, A1: a streak worth keeping can follow its player to a new phone.
          <Link className={styles.quiet} href="/account">
            {td('daily.result.keepSafe')}
          </Link>
        ) : null}
      </div>

      {result.versus ? (
        <section aria-labelledby="versus-line">
          <StatRow
            stats={[
              {
                value: td('daily.result.score', { score: result.versus.yours }),
                label: td('daily.challenge.you'),
              },
              {
                value: td('daily.result.score', { score: result.versus.theirs }),
                label: td('daily.challenge.friend'),
              },
            ]}
          />
          <p id="versus-line" className={styles.caption}>
            {versusLine(result.versus)}
          </p>
        </section>
      ) : null}

      {first ? (
        <section className={styles.section} aria-labelledby="missed-title">
          <h2 id="missed-title" className={styles.h2}>
            {missedCount === 1 ? td('result.missedOne') : td('result.missedMany')}
          </h2>
          {facts([first])}
        </section>
      ) : null}

      <div className={styles.foot}>
        {result.challenge ? (
          <>
            <Button
              size="lg"
              block
              onClick={() => {
                share('challenge');
              }}
            >
              {td('daily.result.challenge')}
            </Button>
            <button
              type="button"
              className={styles.textButton}
              onClick={() => {
                share('grid');
              }}
            >
              {td('result.shareJewels')}
            </button>
            <p className={styles.caption}>{td('result.midnight')}</p>
          </>
        ) : (
          <Button asChild size="lg" block>
            <Link href="/solo" prefetch={false}>
              {t('solo.keepPlaying')}
            </Link>
          </Button>
        )}
      </div>

      {more.length > 0 ? (
        <section className={styles.section} aria-labelledby="more-title">
          <h2 id="more-title" className={styles.h2}>
            {first ? td('result.more') : td('result.fromToday')}
          </h2>
          {facts(more)}
        </section>
      ) : null}

      {/* Done for today, and more to play (design guide §17, ADR-0028). */}
      <LinkGrid
        items={[
          ...(result.challenge ? [{ href: '/solo', label: td('links.solo') }] : []),
          { href: '/host', label: td('links.host') },
          { href: '/join', label: td('links.join') },
        ]}
      />

      <ReportQuestions
        items={result.questions.map((q) => ({
          no: q.position,
          text: q.text,
          target: { kind: 'daily', attemptId: result.attemptId, position: q.position },
        }))}
      />
    </div>
  );
}
