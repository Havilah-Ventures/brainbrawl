import { tr } from '@/copy/room';
import { cn } from '@/lib/cn';
import styles from './timer-line.module.css';

/**
 * The crown room's countdown (ADR-0043): a thin line that empties, and the seconds in Bodoni.
 * Display only: the server's deadline decides (ADR-0004). Never shows more than the limit.
 */
export function TimerLine({
  secondsLeft,
  totalSeconds,
  urgentFrom = 5,
  split = false,
}: {
  secondsLeft: number;
  totalSeconds: number;
  urgentFrom?: number;
  /** From 1024 px the parent grid places the line (`line`) and the seconds (`count`) apart. */
  split?: boolean;
}) {
  const left = Math.min(Math.max(0, Math.ceil(secondsLeft)), Math.ceil(totalSeconds));
  const fraction = totalSeconds > 0 ? Math.min(1, Math.max(0, secondsLeft / totalSeconds)) : 0;
  return (
    <div
      className={cn(
        styles.timer,
        split && styles.split,
        left > 0 && left <= urgentFrom && styles.urgent,
      )}
    >
      {/* The role sits on the line, a real box at every size: the wrapper dissolves on a desk. */}
      <span
        className={styles.track}
        role="timer"
        aria-label={tr('timer.urgent', { seconds: left })}
      >
        <span className={styles.fill} style={{ transform: `scaleX(${String(fraction)})` }} />
      </span>
      <span className={styles.number} aria-hidden="true">
        {left}
      </span>
    </div>
  );
}
