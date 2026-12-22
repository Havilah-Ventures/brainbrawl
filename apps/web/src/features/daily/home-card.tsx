import { Play } from 'lucide-react';
import Link from 'next/link';
import { Logo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { t } from '@/copy';
import { formatDuration } from '@/daily/view';
import { formatPoints } from '@/lib/format';
import type { DailyHomeView } from '@/server/commands/daily';
import styles from './daily.module.css';
import { Squares, StreakChip } from './parts';

/** After 18:00 local, a live streak not yet kept today is "at risk" (design guide §16). */
const AT_RISK_FROM_HOUR = 18;

interface HomeCardProps {
  home: DailyHomeView;
  /** Local hour now, for the at-risk line. */
  hour: number;
  busy: boolean;
  onPlay: () => void;
  onCatchUp: () => void;
}

/** D1: today's Daily, one tap in, and a reason to come back tomorrow. */
export function DailyHome({ home, hour, busy, onPlay, onCatchUp }: HomeCardProps) {
  const { attempt, streak } = home;
  const finished = attempt?.finished ?? false;
  const started = attempt !== null && !finished && attempt.squares.some((s) => s !== null);
  const squares = attempt?.squares ?? Array.from({ length: 7 }, () => null);
  const score = attempt?.squares.filter((s) => s === 'right' || s === 'fast').length ?? 0;
  const resets = formatDuration(home.resetsInMs);
  const atRisk = streak.atRisk && hour >= AT_RISK_FROM_HOUR;

  return (
    <div className={styles.screen}>
      <div className={styles.homeTop}>
        <Logo />
        {streak.current >= 1 ? <StreakChip n={streak.current} /> : null}
      </div>
      <h1 className={styles.h1}>{t('daily.home.title')}</h1>

      <section className={`${styles.card} ${styles.feature}`} aria-labelledby="daily-theme">
        <div className={styles.rowBetween}>
          <p className={styles.overline}>
            {home.number === null
              ? t('daily.home.themeNoNumber')
              : t('daily.home.theme', { n: home.number })}
          </p>
          <p className={styles.muted}>
            {finished
              ? t('daily.home.nextDaily', { time: resets })
              : t('daily.home.resets', { time: resets })}
          </p>
        </div>
        <h2 id="daily-theme" className={styles.theme}>
          {home.theme ?? t('daily.home.mix')}
        </h2>
        <p className={styles.muted}>{t('daily.home.blurb')}</p>
        <Squares
          squares={squares}
          label={
            finished
              ? t('daily.home.played', { score, points: formatPoints(attempt?.points ?? 0) })
              : started && attempt.next
                ? t('daily.home.next', { n: attempt.next })
                : t('daily.home.blurb')
          }
        />
        {finished ? (
          <p className={styles.muted}>
            {t('daily.home.played', { score, points: formatPoints(attempt?.points ?? 0) })}
          </p>
        ) : started && attempt.next ? (
          <p className={styles.muted}>{t('daily.home.next', { n: attempt.next })}</p>
        ) : null}
        {atRisk && !finished ? (
          <p className={styles.warn}>{t('daily.home.atRisk', { n: streak.current })}</p>
        ) : null}
        <Button size="lg" block disabled={busy} aria-busy={busy} onClick={onPlay}>
          {finished
            ? t('daily.home.seeResult')
            : started
              ? t('daily.home.carryOn')
              : t('daily.home.play')}
          {finished ? null : <Play aria-hidden="true" />}
        </Button>
      </section>

      {home.catchUp ? (
        <button type="button" className={styles.link} disabled={busy} onClick={onCatchUp}>
          {home.catchUp.number === null
            ? t('daily.home.catchUpNoNumber')
            : t('daily.home.catchUp', { n: home.catchUp.number })}
        </button>
      ) : null}

      <section className={styles.card} aria-labelledby="daily-friends">
        <h2 id="daily-friends" className={styles.muted}>
          {t('daily.home.friends')}
        </h2>
        <div className={styles.pair}>
          <Button asChild variant="secondary">
            <Link href="/host">{t('daily.home.create')}</Link>
          </Button>
          <Button asChild variant="ghost">
            <Link href="/join">{t('daily.home.join')}</Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
