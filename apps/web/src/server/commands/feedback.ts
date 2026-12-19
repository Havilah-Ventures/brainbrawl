import 'server-only';
import { SubmitFeedbackInput, type CommandResult } from '@brainbrawl/contracts';
import { overLimit } from '../rate-limit';
import { badInput, dbFailure, fail, ok, type CommandContext } from './context';

/**
 * The rating after a game (Playtest 1). The database checks that the caller played the game and
 * that it has finished; sending again replaces the rating.
 */
export async function submitFeedback(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<null>> {
  const input = SubmitFeedbackInput.safeParse(raw);
  if (!input.success) return badInput('submitFeedback');
  if (await overLimit(ctx.db, 'command', ctx)) return fail('join.error.rateLimited');
  const { error } = await ctx.db.rpc('submit_feedback', {
    p_user_id: ctx.userId,
    p_game_id: input.data.gameId,
    p_fun: input.data.fun,
    p_play_again: input.data.playAgain,
    p_moment: input.data.moment ?? '', // the database stores an empty moment as null
  });
  return error ? dbFailure('submit_feedback', error) : ok(null);
}
