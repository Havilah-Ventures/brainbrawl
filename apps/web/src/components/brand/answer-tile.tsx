import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import styles from './answer-tile.module.css';

export type AnswerSlot = 'a' | 'b' | 'c' | 'd';
export type AnswerTileState = 'idle' | 'dimmed' | 'picked' | 'correct' | 'wrong';

interface AnswerTileProps {
  slot: AnswerSlot;
  text: string;
  state?: AnswerTileState;
  /** Status shown at the right, such as "Locked" or "Correct · You", with its icon. */
  tag?: ReactNode;
  /** Full accessible name, e.g. "Answer C: Pacific, your answer, locked in". */
  label: string;
  onSelect?: () => void;
  disabled?: boolean;
}

/** One answer option. Colour, letter and shape always appear together (design guide §7). */
export function AnswerTile({
  slot,
  text,
  state = 'idle',
  tag,
  label,
  onSelect,
  disabled = false,
}: AnswerTileProps) {
  return (
    <button
      type="button"
      className={cn(styles.tile, slot !== 'a' && styles[slot], state !== 'idle' && styles[state])}
      onClick={onSelect}
      disabled={disabled}
      aria-label={label}
    >
      <span className={styles.badge}>
        <svg aria-hidden="true">
          <use href={`/brand/answer-shapes.svg#bb-shape-${slot}`} />
        </svg>
        <b aria-hidden="true">{slot.toUpperCase()}</b>
      </span>
      <span className={styles.text}>{text}</span>
      {tag !== undefined && <span className={styles.tag}>{tag}</span>}
    </button>
  );
}
