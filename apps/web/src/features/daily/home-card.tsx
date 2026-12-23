import { ChevronDown, CircleHelp, Play } from 'lucide-react';
import Link from 'next/link';
import { useId, useState } from 'react';
import { Logo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { t } from '@/copy';
import { formatDuration, worldAnnouncement } from '@/daily/view';
import { SoloCard } from '@/features/solo/solo-card';
import { formatPoints } from '@/lib/format';
import type { DailyHomeView, DailyStumperView } from '@/server/commands/daily';
import styles from './daily.module.css';
import { Squares, StreakChip, WorldCard } from './parts';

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
  const playLabel = finished
    ? t('daily.home.seeResult')
    : started
      ? t('daily.home.carryOn')
      : t('daily.home.play');

  return (
    <div className={styles.screen}>
      <div className={styles.homeTop}>
        <Logo />
        {streak.current >= 1 ? <StreakChip n={streak.current} /> : null}
      </div>
      <h1 className={styles.h1}>{t('daily.home.title')}</h1>

      {home.challenge ? (
        <section className={`${styles.card} ${styles.challenge}`} aria-labelledby="challenge-title">
          <p className={styles.overline}>{t('daily.challenge.kicker')}</p>
          <h2 id="challenge-title" className={styles.challengeTitle}>
            {t('daily.challenge.title', { score: home.challenge.score })}
          </h2>
          <p className={styles.muted}>{home.theme ?? t('daily.home.mix')}</p>
          <Button size="lg" block disabled={busy} aria-busy={busy} onClick={onPlay}>
            {finished || started ? playLabel : t('daily.challenge.play')}
          </Button>
          <p className={styles.muted}>{t('daily.challenge.note')}</p>
        </section>
      ) : null}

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
        {/* From a challenge, the challenge card holds the one gold action. */}
        {home.challenge ? null : (
          <Button size="lg" block disabled={busy} aria-busy={busy} onClick={onPlay}>
            {playLabel}
            {finished ? null : <Play aria-hidden="true" />}
          </Button>
        )}
        {home.players === null ? null : (
          <p className={styles.count}>
            {t('daily.home.count', { count: formatPoints(home.players) })}
          </p>
        )}
      </section>

      {home.catchUp ? (
        <button type="button" className={styles.link} disabled={busy} onClick={onCatchUp}>
          {home.catchUp.number === null
            ? t('daily.home.catchUpNoNumber')
            : t('daily.home.catchUp', { n: home.catchUp.number })}
        </button>
      ) : null}

      <SoloCard />

      {home.stumper ? <Stumper stumper={home.stumper} /> : null}

      <section className={styles.card} aria-labelledby="daily-friends">
        <h2 id="daily-friends" className={styles.muted}>
          {t('daily.home.friends')}
        </h2>
        <div className={styles.pair}>
          <Button asChild variant="ghost">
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

/**
 * Yesterday's stumper (D1): the question most of the world missed, and why. The server sends it
 * only once its day has ended everywhere and it has 50 answers, so it spoils nobody's Daily.
 */
function Stumper({ stumper }: { stumper: DailyStumperView }) {
  const [open, setOpen] = useState(false);
  const whyId = useId();
  return (
    <section className={`${styles.card} ${styles.stumperCard}`} aria-labelledby="stumper-title">
      <CircleHelp aria-hidden="true" className={styles.stumperIcon} />
      <div className={styles.stumperBody}>
        <h2 id="stumper-title" className={styles.overline}>
          {stumper.yesterday ? t('daily.home.stumper') : t('daily.home.stumperEarlier')}
        </h2>
        <p className={styles.stumperText}>{stumper.text}</p>
        {/* Open, the world card below says it with the bars. */}
        <p className={styles.muted} hidden={open}>
          {worldAnnouncement(stumper.world)}
        </p>
        <button
          type="button"
          className={styles.deeperButton}
          aria-expanded={open}
          aria-controls={whyId}
          onClick={() => {
            setOpen(!open);
          }}
        >
          {t('daily.home.seeWhy')}
          <ChevronDown aria-hidden="true" />
        </button>
        <div id={whyId} className={styles.stumperWhy} hidden={!open}>
          <WorldCard
            world={stumper.world}
            options={stumper.options}
            correctChoice={stumper.correctChoice}
            choice={null}
            title={t('daily.world.titleDone')}
          />
          {stumper.explanation ? <p>{stumper.explanation}</p> : null}
          {stumper.deeper ? <p className={styles.deeperText}>{stumper.deeper}</p> : null}
        </div>
      </div>
    </section>
  );
}
