import { z } from 'zod';

/**
 * What a failed command tells the phone (docs/tech/05#commands). Every code but `stale` is a copy
 * key the phone shows as it is. `stale` means the request didn't fit the room's current state,
 * which a phone with a fresh snapshot never sends: the phone fetches a snapshot and carries on.
 */
export const COMMAND_ERRORS = [
  'join.error.notFound',
  'join.error.full',
  'join.error.ended',
  'join.error.rateLimited',
  'join.nickname.rejected',
  'setup.player.nameTaken',
  'setup.player.taken',
  'state.removed.title',
  'lobby.needPlayers',
  // Teams (ADR-0037): Start needs a player on every team.
  'lobby.teamNeedsPlayer',
  'setup.host.notEnough',
  'question.tooLate',
  'state.error.title',
  // Moving to a new phone (ADR-0036).
  'move.here.wrong',
  'move.here.tooMany',
  'move.code.tooMany',
  'move.code.gone',
  // Signing in (ADR-0036).
  'name.rejected',
  'signin.again',
  'signin.failed',
  // Crews (ADR-0033).
  'crew.join.wrong',
  'crew.join.nameTaken',
  'crew.join.full',
  'crew.error.tooMany',
  'crew.error.account',
  'crew.error.young',
  'crew.rejoin.gone',
  'crew.rejoin.seated',
  'setup.crown.open',
  'setup.crown.daily',
  'crew.error.crownsOff',
  'crown.error.noShare',
  // TV and big screen (ADR-0035).
  'screen.error.wrong',
  'screen.error.full',
  'screen.error.tooMany',
  'screen.error.gone',
  'screen.error.busy',
  'stale',
] as const;

export const CommandError = z.enum(COMMAND_ERRORS);
export type CommandError = z.infer<typeof CommandError>;

/** Every command returns this rather than throwing, so errors cross the server boundary intact. */
export type CommandResult<T> = { ok: true; value: T } | { ok: false; error: CommandError };
