import 'server-only';
import { JoinNewsInput, NEWS_CONSENT_VERSION, type CommandResult } from '@quizcrown/contracts';
import { COUNTRY_REGION } from '@quizcrown/contracts/regions';
import { NEWS_ADDRESS_LIMIT, overKeyLimit, overLimit } from '../rate-limit';
import { badInput, dbFailure, fail, ok, type CommandContext } from './context';

/**
 * Join the mailing list (ADR-0019), apart from play: the caller's user id counts towards the rate
 * limit and is never stored with the address. The reply is the same whether the address is new,
 * already there, or came from a bot, so nobody can learn who signed up.
 */
export async function joinNews(ctx: CommandContext, raw: unknown): Promise<CommandResult<null>> {
  const input = JoinNewsInput.safeParse(raw);
  if (!input.success) return badInput('joinNews');
  const { email, country, source, website } = input.data;
  if (country !== null && !(country in COUNTRY_REGION)) return badInput('joinNews');
  if (await overLimit(ctx.db, 'news', ctx)) return fail('join.error.rateLimited');
  // Over the per-address limit, say nothing: an error would tell the caller the address is known.
  if (await overKeyLimit(ctx.db, `newsAddress:${ctx.hash(email)}`, NEWS_ADDRESS_LIMIT)) {
    return ok(null);
  }
  const { error } = await ctx.db.rpc('join_mailing_list', {
    p_email: email,
    p_country: country ?? '',
    p_consent_version: NEWS_CONSENT_VERSION,
    p_source: source,
    p_website: website,
  });
  return error ? dbFailure('join_mailing_list', error) : ok(null);
}
