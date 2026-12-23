import 'server-only';
import type { CommandResult } from '@quizcrown/contracts';
import { headers } from 'next/headers';
import { serverEnv } from '@/env';
import { analyticsContextFrom, withAnalytics } from './analytics';
import type { CommandContext } from './commands/context';
import { log } from './log';
import { hashIp } from './rate-limit';
import { adminClient, sessionClient } from './supabase';

/**
 * Runs a command for the caller of a server action. The user id comes only from the verified
 * session token (getClaims checks its signature); the browser never supplies it (docs/tech/06).
 */
export async function runCommand<T>(
  command: (ctx: CommandContext, input: unknown) => Promise<CommandResult<T>>,
  input: unknown,
): Promise<CommandResult<T>> {
  try {
    const session = await sessionClient();
    const { data } = await session.auth.getClaims();
    const userId = data?.claims.sub;
    if (!userId) {
      // Phones sign in anonymously before their first command; without a session, start again.
      log.warn('command.noSession', { command: command.name });
      return { ok: false, error: 'state.error.title' };
    }
    const request = await headers();
    const ip = request.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
    const secret = serverEnv().RATE_LIMIT_SECRET;
    const hash = (value: string) => hashIp(value, secret);
    return await withAnalytics(analyticsContextFrom(request), () =>
      command({ db: adminClient(), userId, ipHash: hash(ip), hash }, input),
    );
  } catch (error) {
    log.error('command.failed', {
      command: command.name,
      message: error instanceof Error ? error.message : 'unknown',
    });
    return { ok: false, error: 'state.error.title' };
  }
}

/**
 * Runs a command that needs no session: a phone that stepped aside for a move has none, and proves
 * itself with the take-back secret it kept instead (ADR-0036).
 */
export async function runWithoutSession<T>(
  command: (db: ReturnType<typeof adminClient>, input: unknown) => Promise<CommandResult<T>>,
  input: unknown,
): Promise<CommandResult<T>> {
  try {
    const request = await headers();
    return await withAnalytics(analyticsContextFrom(request), () => command(adminClient(), input));
  } catch (error) {
    log.error('command.failed', {
      command: command.name,
      message: error instanceof Error ? error.message : 'unknown',
    });
    return { ok: false, error: 'state.error.title' };
  }
}
