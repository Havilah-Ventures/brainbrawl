import { tr } from '@/copy/room';
import styles from './play.module.css';

/** The line above a question (ADR-0043): Leave, "Question 6", and the score. */
export function PlayBar({
  title,
  points,
  onLeave,
  leaveLabel,
}: {
  title: string;
  /** The score as shown, already formatted. */
  points: string;
  onLeave: () => void;
  /** What a screen reader hears for Leave, e.g. "Leave the Daily". */
  leaveLabel: string;
}) {
  return (
    <div className={styles.bar}>
      <button type="button" className={styles.leave} aria-label={leaveLabel} onClick={onLeave}>
        {tr('play.leave')}
      </button>
      <p className={styles.barTitle}>{title}</p>
      <p className={styles.barPoints} aria-label={tr('play.points', { points })}>
        {points}
      </p>
    </div>
  );
}
