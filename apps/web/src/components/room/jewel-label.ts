import { tr } from '@/copy/room';

/** One answer's jewel (ADR-0043). `fast` is right and fast, by the game's own fast rule. */
export type JewelState = 'right' | 'fast' | 'wrong' | 'current' | 'empty';

/**
 * The one label a screen reader hears for a row of jewels, e.g. "Question 6 of 7. 4 right,
 * 1 missed so far." With no current question (a result), "6 of 7 right."
 */
export function jewelRowLabel(states: readonly JewelState[]): string {
  const right = states.filter((s) => s === 'right' || s === 'fast').length;
  const missed = states.filter((s) => s === 'wrong').length;
  const current = states.indexOf('current');
  const total = states.length;
  return current === -1
    ? tr('jewels.done', { right, total })
    : tr('jewels.progress', { n: current + 1, total, right, missed });
}

/** Up to 10 jewels sit on one row; more split evenly over two (ADR-0043). */
export function jewelColumns(count: number): number {
  return count <= 10 ? Math.max(count, 1) : Math.ceil(count / 2);
}
