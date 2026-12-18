import { t } from '@/copy';
import { cn } from '@/lib/cn';
import styles from './timer-ring.module.css';

interface TimerRingProps {
  /** Seconds left, as displayed (the server's deadline is what counts, ADR-0004). */
  secondsLeft: number;
  totalSeconds: number;
  /** The last few seconds turn red and pulse. */
  urgentFrom?: number;
}

const RADIUS = 46;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** Countdown ring. Display only: it never decides when time is up. */
export function TimerRing({ secondsLeft, totalSeconds, urgentFrom = 5 }: TimerRingProps) {
  const left = Math.max(0, Math.ceil(secondsLeft));
  const fraction = totalSeconds > 0 ? Math.min(1, Math.max(0, secondsLeft / totalSeconds)) : 0;
  return (
    <div
      className={cn(styles.timer, left === 0 ? styles.done : left <= urgentFrom && styles.urgent)}
      role="timer"
      aria-label={t('timer.label', { seconds: left })}
    >
      <svg viewBox="0 0 104 104" aria-hidden="true">
        <circle className={styles.track} cx="52" cy="52" r={RADIUS} fill="none" strokeWidth="8" />
        <circle
          className={styles.fill}
          cx="52"
          cy="52"
          r={RADIUS}
          fill="none"
          strokeWidth="8"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - fraction)}
        />
      </svg>
      <span className={styles.number} aria-hidden="true">
        {left}
        <small>{t('timer.seconds')}</small>
      </span>
    </div>
  );
}
