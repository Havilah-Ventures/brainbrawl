import type { CSSProperties } from 'react';
import { tr } from '@/copy/room';
import { cn } from '@/lib/cn';
import { jewelColumns, jewelRowLabel, type JewelState } from './jewel-label';
import styles from './jewel.module.css';

export type { JewelState };

/**
 * One answer's jewel (ADR-0043), drawn from the reference `Jewel.tsx` with the colours moved into
 * tokens. Decorative on its own: the row carries the one label a screen reader hears.
 */
export function Jewel({ state, className }: { state: JewelState; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 40 48"
      className={cn(styles.jewel, className)}
      data-state={state}
    >
      {state === 'empty' && (
        <ellipse className={styles.emptyRing} cx="20" cy="24" rx="16.5" ry="20.5" />
      )}
      {state === 'current' && (
        <ellipse className={styles.currentRing} cx="20" cy="24" rx="16.5" ry="20.5" />
      )}
      {state === 'wrong' && (
        <>
          <ellipse className={styles.missed} cx="20" cy="24" rx="16.5" ry="20.5" />
          <path className={styles.cross} d="M14.5 17.5l11 13M25.5 17.5l-11 13" />
        </>
      )}
      {(state === 'right' || state === 'fast') && (
        <g className={state === 'fast' ? styles.fast : styles.right}>
          <ellipse className={styles.setting} cx="20" cy="24" rx="17.5" ry="21.5" />
          <ellipse className={styles.mid} cx="20" cy="24" rx="14.5" ry="18.5" />
          <path className={styles.light} d="M20 5.5L31 11.5L27 16H13L9 11.5Z" />
          <path className={styles.light} fillOpacity=".55" d="M9 11.5L13 16L11 29L5.7 24Z" />
          <path className={styles.deep} fillOpacity=".6" d="M31 11.5L27 16L29 29L34.3 24Z" />
          <path className={styles.deep} d="M11 29L20 35L29 29L31 36.5L20 42.5L9 36.5Z" />
          <path className={styles.light} fillOpacity=".28" d="M13 16H27L29 29L20 35L11 29Z" />
        </g>
      )}
    </svg>
  );
}

/**
 * A game's jewels in order: one per question. Up to 10 on a row, more over two rows. The row is
 * one image to a screen reader, labelled with the score so far.
 */
export function JewelRow({
  states,
  className,
}: {
  states: readonly JewelState[];
  className?: string;
}) {
  // A jewel is its question; the state in the key replays the 300 ms setting when it changes.
  const jewels = states.map((state, i) => ({ id: `q${i + 1}-${state}`, state }));
  return (
    <div
      role="img"
      aria-label={jewelRowLabel(states)}
      className={cn(styles.row, className)}
      style={{ '--jewel-columns': jewelColumns(states.length) } as CSSProperties}
    >
      {jewels.map((jewel) => (
        <Jewel key={jewel.id} state={jewel.state} />
      ))}
    </div>
  );
}

/** The key under the jewels on a result (ADR-0043). */
export function JewelKey({ className }: { className?: string }) {
  const items: [JewelState, string][] = [
    ['right', tr('jewels.key.right')],
    ['fast', tr('jewels.key.fast')],
    ['wrong', tr('jewels.key.missed')],
  ];
  return (
    <ul className={cn(styles.key, className)}>
      {items.map(([state, label]) => (
        <li key={state}>
          <Jewel state={state} className={styles.keyJewel} />
          {label}
        </li>
      ))}
    </ul>
  );
}
