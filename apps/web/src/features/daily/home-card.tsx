import { ChevronDown } from 'lucide-react';
import { useId, useState } from 'react';
import { JewelRow } from '@/components/room/jewel';
import { LinkGrid } from '@/components/room/link-grid';
import { TopBar, TopBarLink } from '@/components/room/top-bar';
import { Button } from '@/components/ui/button';
import { t } from '@/copy';
import { tr } from '@/copy/room';
import { dailyJewels, formatDuration, worldAnnouncement } from '@/daily/view';
import { SoloCard } from '@/features/solo/solo-card';
import { formatPoints } from '@/lib/format';
import type { DailyHomeView, DailyStumperView } from '@/server/commands/daily';
import styles from './daily.module.css';
import { WorldCard } from './parts';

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

/**
 * D1 in the crown room (ADR-0043): today's theme, the seven jewels, one gold button, and a reason
 * to come back tomorrow. Sections are divided by space and hairlines, never boxed.
 */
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
  const status = finished
    ? t('daily.home.played', { score, points: formatPoints(attempt?.points ?? 0) })
    : started && attempt.next
      ? t('daily.home.next', { n: attempt.next })
      : null;

  return (
    <div className={styles.screen}>
      <TopBar
        end={
          <TopBarLink href="/account">
            {streak.current >= 1 ? tr('daily.streak', { n: streak.current }) : tr('result.home')}
          </TopBarLink>
        }
      />

      {home.challenge ? (
        <section className={styles.lead} aria-labelledby="challenge-title">
          <p className={styles.overline}>{t('daily.challenge.kicker')}</p>
          <h1 id="challenge-title" className={styles.h1}>
            {t('daily.challenge.title', { score: home.challenge.score })}
          </h1>
          <p className={styles.muted}>{t('daily.challenge.note')}</p>
        </section>
      ) : null}

      <section className={styles.lead} aria-labelledby="daily-theme">
        <p className={styles.overline}>
          {home.number === null
            ? t('daily.home.themeNoNumber')
            : t('daily.home.theme', { n: home.number })}
        </p>
        {home.challenge ? (
          <h2 id="daily-theme" className={styles.theme}>
            {home.theme ?? t('daily.home.mix')}
          </h2>
        ) : (
          <h1 id="daily-theme" className={styles.h1}>
            {home.theme ?? t('daily.home.mix')}
          </h1>
        )}
        <p className={styles.muted}>{t('daily.home.blurb')}</p>
      </section>

      <JewelRow states={dailyJewels(squares, started ? (attempt.next ?? undefined) : undefined)} />

      <div className={styles.play}>
        {status ? <p className={styles.status}>{status}</p> : null}
        {atRisk && !finished ? (
          <p className={styles.status}>{t('daily.home.atRisk', { n: streak.current })}</p>
        ) : null}
        <Button size="lg" block disabled={busy} aria-busy={busy} onClick={onPlay}>
          {home.challenge && !finished && !started ? t('daily.challenge.play') : playLabel}
        </Button>
        <p className={styles.muted}>
          {finished
            ? t('daily.home.nextDaily', { time: resets })
            : t('daily.home.resets', { time: resets })}
          {home.players === null
            ? null
            : ` · ${t('daily.home.count', { count: formatPoints(home.players) })}`}
        </p>
      </div>

      {home.catchUp ? (
        <button type="button" className={styles.link} disabled={busy} onClick={onCatchUp}>
          {home.catchUp.number === null
            ? t('daily.home.catchUpNoNumber')
            : t('daily.home.catchUp', { n: home.catchUp.number })}
        </button>
      ) : null}

      {home.stumper ? <Stumper stumper={home.stumper} /> : null}

      <SoloCard />

      <LinkGrid
        items={[
          { href: '/host', label: tr('links.host') },
          { href: '/join', label: tr('links.join') },
        ]}
      />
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
    <section className={styles.section} aria-labelledby="stumper-title">
      <h2 id="stumper-title" className={styles.overline}>
        {stumper.yesterday ? t('daily.home.stumper') : t('daily.home.stumperEarlier')}
      </h2>
      <p className={styles.stumperText}>{stumper.text}</p>
      {/* Open, the world's answers below say it with the bars. */}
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
        {stumper.explanation ? <p className={styles.body}>{stumper.explanation}</p> : null}
        {stumper.deeper ? <p className={styles.body}>{stumper.deeper}</p> : null}
      </div>
    </section>
  );
}
