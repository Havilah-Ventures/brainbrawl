import 'server-only';
import { CommandError } from '@brainbrawl/contracts';

// Database functions raise their error as the message (docs/tech/05#commands): a copy key the
// phone shows, or a snake_case code for a request that doesn't fit the room's state.

const STATE_MISMATCH = new Set([
  'not_a_member',
  'not_host',
  'already_running',
  'already_answered',
  'not_in_results',
  'cannot_remove_self',
  'not_found',
  'settings_locked',
  'invalid_choice',
  'plan_mismatch',
]);

/** Maps a raised message to what the phone receives; null for anything unexpected. */
export function commandErrorFrom(message: string): CommandError | null {
  const known = CommandError.safeParse(message);
  if (known.success) return known.data;
  if (STATE_MISMATCH.has(message)) return 'stale';
  return null;
}
