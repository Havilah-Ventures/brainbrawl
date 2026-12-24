import type { WorldSplit } from '@quizcrown/game-engine/display';
import { tr } from '@/copy/room';

// How the world answered, in words: the Daily's reveal and solo's (design guide §16, §17).

/** The headline: first to answer, "Only 18% got this. Most guessed Venus.", or "62% got this." */
export function worldHeadline(world: WorldSplit, options: readonly string[]): string {
  if (world.kind === 'first') return tr('world.first');
  const head = tr(world.only ? 'world.only' : 'world.pct', { pct: world.percent });
  const most = world.mostGuessed === null ? undefined : options[world.mostGuessed];
  return world.only && most !== undefined ? `${head} ${tr('world.most', { option: most })}` : head;
}

/** The polite announcement after a reveal. */
export function worldAnnouncement(world: WorldSplit): string {
  if (world.kind === 'first') return tr('world.firstAnnounce');
  return tr(world.only ? 'world.only' : 'world.pct', { pct: world.percent });
}
