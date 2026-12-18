import { BRAWLER_IDS, type BrawlerId } from '@brainbrawl/contracts';

/**
 * The Brawler to pre-select (design guide §13.3): the one this device used last if it's free,
 * otherwise a random free one. `random` is passed in so tests can fix it.
 */
export function pickBrawler(
  taken: readonly BrawlerId[],
  preferred: BrawlerId | null,
  random: () => number = Math.random,
): BrawlerId | null {
  if (preferred && !taken.includes(preferred)) return preferred;
  const free = BRAWLER_IDS.filter((id) => !taken.includes(id));
  return free[Math.floor(random() * free.length)] ?? null;
}
