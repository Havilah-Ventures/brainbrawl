import { useEffect } from 'react';
import { JewelRow, type JewelState } from '@/components/room/jewel';
import play from '@/components/room/play.module.css';
import { t } from '@/copy';
import { cn } from '@/lib/cn';
import { play as playSound } from '@/lib/sound';
import styles from './intro.module.css';
import { secondsUntil } from './parts';

interface RoundIntroProps {
  no: number;
  total: number;
  revealedAt: number;
  introMs: number;
  now: number;
  /** This phone's jewels, the coming question as `current`. */
  jewels: readonly JewelState[];
}

/** A beat of anticipation; everyone's question opens at the same server time. */
export function RoundIntro({ no, total, revealedAt, introMs, now, jewels }: RoundIntroProps) {
  const final = no === total;
  useEffect(() => {
    playSound('intro');
  }, [no]);
  // Before the intro itself starts, hold the count at its first number.
  const count = Math.min(Math.ceil(introMs / 1000), Math.max(1, secondsUntil(revealedAt, now)));
  return (
    <div className={play.screen}>
      <JewelRow states={jewels} className={play.jewels} />
      <div className={styles.intro} role="status">
        <p className={play.kicker}>{final ? t('intro.final') : t('intro.kicker')}</p>
        <p className={cn(styles.number, final && styles.final)}>{no}</p>
        <p className={styles.of}>{t('intro.of', { total })}</p>
        <p className={styles.go} aria-hidden="true">
          {t('intro.ready', { n: count })}
        </p>
      </div>
    </div>
  );
}
