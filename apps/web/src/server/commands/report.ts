import 'server-only';
import { ReportQuestionInput, type CommandResult } from '@quizcrown/contracts';
import { overLimit } from '../rate-limit';
import { badInput, dbFailure, fail, ok, type CommandContext } from './context';

/**
 * A question report, sent after the game (ADR-0025, ADR-0030). The database checks that the caller
 * was shown the question and that its answer is out, counts one report per player per question,
 * and flags or holds it.
 */
export async function reportQuestion(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<null>> {
  const input = ReportQuestionInput.safeParse(raw);
  if (!input.success) return badInput('reportQuestion');
  if (await overLimit(ctx.db, 'report', ctx)) return fail('join.error.rateLimited');
  const report = input.data;
  const { error } = await ctx.db.rpc(
    'report_question',
    report.kind === 'round'
      ? { p_user_id: ctx.userId, p_reason: report.reason, p_round_id: report.roundId }
      : {
          p_user_id: ctx.userId,
          p_reason: report.reason,
          p_attempt_id: report.attemptId,
          p_position: report.position,
        },
  );
  return error ? dbFailure('report_question', error) : ok(null);
}
