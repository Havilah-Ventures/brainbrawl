import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import styles from './answer-row.module.css';

export type AnswerLetter = 'a' | 'b' | 'c' | 'd';

/**
 * - `idle`: can be tapped.
 * - `locked`: tapped, waiting for the server; no colour until it replies.
 * - `dim`: out of play.
 * - `correct`: the purple fill, the only one on the screen.
 * - `mine`: a wrong pick, which stays bright and says so in words.
 */
export type AnswerRowState = 'idle' | 'locked' | 'dim' | 'correct' | 'mine';

/**
 * One answer in the crown room (ADR-0043): a hairline row with an italic letter, never a colour
 * alone. A real button, 64 px tall at least, near the thumb.
 */
export function AnswerRow({
  letter,
  text,
  state = 'idle',
  tag,
  note,
  label,
  onSelect,
  disabled = false,
}: {
  letter: AnswerLetter;
  text: string;
  state?: AnswerRowState;
  /** Words at the right: "Locked", "Your answer", "Correct". */
  tag?: ReactNode;
  /** A quiet figure under the tag, such as how many chose this answer. */
  note?: string;
  /** The full name a screen reader hears, e.g. "Answer D: Wings, your answer, correct". */
  label: string;
  onSelect?: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={cn(styles.row, state !== 'idle' && styles[state])}
      onClick={onSelect}
      disabled={disabled}
      aria-label={label}
    >
      <span className={styles.letter} aria-hidden="true">
        {letter.toUpperCase()}
      </span>
      <span className={styles.text}>{text}</span>
      {tag !== undefined || note !== undefined ? (
        <span className={styles.side} aria-hidden="true">
          {tag !== undefined && <span className={styles.tag}>{tag}</span>}
          {note !== undefined && <span className={styles.note}>{note}</span>}
        </span>
      ) : null}
    </button>
  );
}
