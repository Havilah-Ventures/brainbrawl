import 'server-only';
import { CommandError } from '@quizcrown/contracts';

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
  // The Daily: a phone a step behind its attempt reloads it.
  'not_your_attempt',
  'too_early',
  'daily.notToday',
  'daily.notCatchUp',
  'daily.notScheduled',
  'daily.finished',
  'daily.notFinished',
  'daily.outOfOrder',
  'daily.notOpen',
  // A report from a phone that hasn't seen the reveal yet.
  'report.notRevealed',
  // Crews: a screen a step behind (a removed member, a reset code) reloads.
  'not_owner',
  'crew.error.noMember',
  'crew.error.ownerLeaves',
  'crew.error.invalid',
  // TV: a screen whose room ended, or that the host disconnected.
  'not_a_viewer',
]);

/** Maps a raised message to what the phone receives; null for anything unexpected. */
export function commandErrorFrom(message: string): CommandError | null {
  const known = CommandError.safeParse(message);
  if (known.success) return known.data;
  if (STATE_MISMATCH.has(message)) return 'stale';
  return null;
}
