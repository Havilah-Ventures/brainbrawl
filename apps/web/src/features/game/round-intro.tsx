import { useEffect } from 'react';
import { t } from '@/copy';
import { cn } from '@/lib/cn';
import { play } from '@/lib/sound';
import styles from './game.module.css';
import { Pips, secondsUntil } from './parts';

interface RoundIntroProps {
  no: number;
  total: number;
  revealedAt: number;
  introMs: number;
  now: number;
}

/** Screen 6: a beat of anticipation; everyone's question opens at the same server time. */
export function RoundIntro({ no, total, revealedAt, introMs, now }: RoundIntroProps) {
  const final = no === total;
  useEffect(() => {
    play('intro');
  }, [no]);
  // Before the intro itself starts, hold the count at its first number.
  const count = Math.min(Math.ceil(introMs / 1000), Math.max(1, secondsUntil(revealedAt, now)));
  return (
    <div className={styles.screen}>
      <Pips total={total} done={no - 1} now={no} label={t('intro.progress', { n: no, total })} />
      <div className={styles.intro} role="status">
        <p className={styles.kicker}>{final ? t('intro.final') : t('intro.kicker')}</p>
        <p className={cn(styles.number, final && styles.final)}>{no}</p>
        <p className={styles.of}>{t('intro.of', { total })}</p>
        <p className={styles.go} aria-hidden="true">
          {t('intro.ready', { n: count })}
        </p>
      </div>
    </div>
  );
}
