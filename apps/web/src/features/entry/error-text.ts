import type { CommandError } from '@brainbrawl/contracts';
import { t } from '@/copy';
import { MAX_PLAYERS, MIN_PLAYERS } from './limits';

/** A failed command as the person sees it. `stale` can't happen on these screens: say so plainly. */
export function errorText(error: CommandError): string {
  switch (error) {
    case 'join.error.full':
      return t(error, { n: MAX_PLAYERS });
    case 'lobby.needPlayers':
      return t(error, { n: MIN_PLAYERS });
    case 'stale':
      return t('state.error.title');
    default:
      return t(error);
  }
}
