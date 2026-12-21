import { AVATAR_IDS, type AvatarId } from '@quizcrown/contracts';

/**
 * The avatar to pre-select (design guide §13.3): the one this device used last if it's free,
 * otherwise a random free one. `random` is passed in so tests can fix it.
 */
export function pickAvatar(
  taken: readonly AvatarId[],
  preferred: AvatarId | null,
  random: () => number = Math.random,
): AvatarId | null {
  if (preferred && !taken.includes(preferred)) return preferred;
  const free = AVATAR_IDS.filter((id) => !taken.includes(id));
  return free[Math.floor(random() * free.length)] ?? null;
}
