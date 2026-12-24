import type { ReactNode } from 'react';
import { tr } from '@/copy/room';
import styles from './play.module.css';

/**
 * The line above a question (ADR-0043): Leave, "Question 6", and the score. A live room has no
 * Leave here (the lobby's menu has it); `extra`, such as the sound switch, sits by the score.
 */
export function PlayBar({
  title,
  points,
  onLeave,
  leaveLabel,
  extra,
}: {
  title: string;
  /** The score as shown, already formatted. */
  points: string;
  onLeave?: () => void;
  /** What a screen reader hears for Leave, e.g. "Leave the Daily". */
  leaveLabel?: string;
  extra?: ReactNode;
}) {
  return (
    <div className={styles.bar}>
      {onLeave ? (
        <button type="button" className={styles.leave} aria-label={leaveLabel} onClick={onLeave}>
          {tr('play.leave')}
        </button>
      ) : (
        <span />
      )}
      <p className={styles.barTitle}>{title}</p>
      <div className={styles.barEnd}>
        <p className={styles.barPoints} aria-label={tr('play.points', { points })}>
          {points}
        </p>
        {extra}
      </div>
    </div>
  );
}
