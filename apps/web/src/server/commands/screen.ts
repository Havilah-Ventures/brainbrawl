import 'server-only';
import { randomBytes } from 'node:crypto';
import {
  AvatarId,
  ButtonsOnlyInput,
  type CommandResult,
  CrownMomentInput,
  PairScreenInput,
  RedeemScreenLinkInput,
  ScreenCodeReply,
  ScreenLinkInput,
  UnpairScreenInput,
} from '@quizcrown/contracts';
import { z } from 'zod';
import { serverEnv } from '@/env';
import { log } from '../log';
import { hashForDb, moveKeys } from '../move-crypto';
import { badInput, badReply, dbFailure, fail, ok, type CommandContext } from './context';
import type { CrownMoment } from './crown';

// TV and big screen (ADR-0035, design guide §21). A screen is a viewer: an anonymous session the
// host's phone ties to one room. Pairing, unpairing and Buttons only are the host's; the screen
// only asks for its code, opens a link, and asks what it watches.

/** The database keeps only the HMAC of a pairing link's secret, as for steals and rejoin links. */
function linkHash(token: string): string | null {
  const key = serverEnv().MOVE_CODE_KEY;
  return key ? hashForDb(moveKeys(key), `screen-link|${token}`) : null;
}

/** The code this screen shows (T1): its own while fresh, else a new one. */
export async function screenCode(ctx: CommandContext): Promise<CommandResult<ScreenCodeReply>> {
  const { data, error } = await ctx.db.rpc('screen_code', { p_user_id: ctx.userId });
  if (error) return dbFailure('screen_code', error);
  const reply = ScreenCodeReply.safeParse(data);
  return reply.success ? ok(reply.data) : badReply('screen_code');
}

const Status = z.object({ code: z.string() }).nullable();

/** The room this screen watches now, by its code, or null: the pairing screen asks until it has one. */
export async function screenStatus(ctx: CommandContext): Promise<CommandResult<string | null>> {
  const { data, error } = await ctx.db.rpc('screen_status', { p_user_id: ctx.userId });
  if (error) return dbFailure('screen_status', error);
  const reply = Status.safeParse(data);
  return reply.success ? ok(reply.data?.code ?? null) : badReply('screen_status');
}

/** The host types (or scans) the screen's code (P2). */
export async function pairScreen(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<{ screenId: string }>> {
  const input = PairScreenInput.safeParse(raw);
  if (!input.success) return badInput('pairScreen');
  const { data, error } = await ctx.db.rpc('screen_pair', {
    p_user_id: ctx.userId,
    p_room_id: input.data.roomId,
    p_code: input.data.code,
  });
  if (error) return dbFailure('screen_pair', error);
  const reply = z.object({ screenId: z.uuid() }).safeParse(data);
  return reply.success ? ok(reply.data) : badReply('screen_pair');
}

/** The host's phone makes a one-time link for a laptop (P2): its secret goes after the `#`. */
export async function createScreenLink(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<{ token: string }>> {
  const input = ScreenLinkInput.safeParse(raw);
  if (!input.success) return badInput('createScreenLink');
  const token = randomBytes(24).toString('base64url');
  const hash = linkHash(token);
  if (!hash) {
    log.error('screen.linkKeyMissing', {});
    return fail('state.error.title');
  }
  const { error } = await ctx.db.rpc('screen_link_create', {
    p_user_id: ctx.userId,
    p_room_id: input.data.roomId,
    p_token_hash: hash,
  });
  if (error) return dbFailure('screen_link_create', error);
  return ok({ token });
}

/** A screen opens the host's link: it watches that room, once. */
export async function redeemScreenLink(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<{ code: string }>> {
  const input = RedeemScreenLinkInput.safeParse(raw);
  if (!input.success) return badInput('redeemScreenLink');
  const hash = linkHash(input.data.token);
  if (!hash) {
    log.error('screen.linkKeyMissing', {});
    return fail('state.error.title');
  }
  const { data, error } = await ctx.db.rpc('screen_link_redeem', {
    p_user_id: ctx.userId,
    p_token_hash: hash,
  });
  if (error) return dbFailure('screen_link_redeem', error);
  const reply = z.object({ code: z.string() }).safeParse(data);
  return reply.success ? ok(reply.data) : badReply('screen_link_redeem');
}

/** The host disconnects a screen. */
export async function unpairScreen(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<null>> {
  const input = UnpairScreenInput.safeParse(raw);
  if (!input.success) return badInput('unpairScreen');
  const { error } = await ctx.db.rpc('screen_unpair', {
    p_user_id: ctx.userId,
    p_room_id: input.data.roomId,
    p_screen_id: input.data.screenId,
  });
  return error ? dbFailure('screen_unpair', error) : ok(null);
}

/** The screen leaves its room by itself. */
export async function leaveScreen(ctx: CommandContext): Promise<CommandResult<null>> {
  const { error } = await ctx.db.rpc('screen_leave', { p_user_id: ctx.userId });
  return error ? dbFailure('screen_leave', error) : ok(null);
}

/** Buttons only: the host shows the question only on the big screen. */
export async function setButtonsOnly(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<null>> {
  const input = ButtonsOnlyInput.safeParse(raw);
  if (!input.success) return badInput('setButtonsOnly');
  const { error } = await ctx.db.rpc('screen_buttons_only', {
    p_user_id: ctx.userId,
    p_room_id: input.data.roomId,
    p_on: input.data.on,
  });
  return error ? dbFailure('screen_buttons_only', error) : ok(null);
}

const MomentMember = z.object({
  nickname: z.string(),
  avatar: z.object({ kind: z.literal('preset'), presetId: AvatarId }),
});

/**
 * The crown moment on the big screen (T6): how the crown moved in a game of the room this screen
 * watches. Read on the server, as the screen has no seat to ask `crown_moment` with.
 */
export async function screenCrownMoment(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<CrownMoment | null>> {
  const input = CrownMomentInput.safeParse(raw);
  if (!input.success) return badInput('screenCrownMoment');
  const { data: game, error: gameError } = await ctx.db
    .from('games')
    .select('room_id')
    .eq('id', input.data.gameId)
    .maybeSingle();
  if (gameError) return dbFailure('games', gameError);
  if (!game) return fail('stale');
  const { data: screen, error: screenError } = await ctx.db
    .from('room_screens')
    .select('id')
    .eq('room_id', game.room_id)
    .eq('user_id', ctx.userId)
    .is('removed_at', null)
    .maybeSingle();
  if (screenError) return dbFailure('room_screens', screenError);
  if (!screen) return fail('stale');

  const { data: history, error } = await ctx.db
    .from('crown_history')
    .select(
      'kind, void_reason, up_for_grabs, margin, ended_reign_ms, defences, winner_id, previous_id',
    )
    .eq('game_id', input.data.gameId)
    .maybeSingle();
  if (error) return dbFailure('crown_history', error);
  if (!history) return ok(null);
  const ids = [history.winner_id, history.previous_id].filter((id): id is string => id !== null);
  const { data: members, error: membersError } = ids.length
    ? await ctx.db.from('crew_members').select('id, nickname, avatar').in('id', ids)
    : { data: [], error: null };
  if (membersError) return dbFailure('crew_members', membersError);
  const person = (id: string | null) => {
    const row = members.find((m) => m.id === id);
    const parsed = MomentMember.safeParse(row);
    return parsed.success
      ? { nickname: parsed.data.nickname, avatar: parsed.data.avatar.presetId }
      : null;
  };
  const kind = z.enum(['claimed', 'stolen', 'defended', 'absent', 'void']).safeParse(history.kind);
  if (!kind.success) return badReply('crown_history');
  return ok({
    kind: kind.data,
    voidReason: history.void_reason,
    upForGrabs: history.up_for_grabs,
    margin: history.margin,
    endedReignMs: history.ended_reign_ms,
    defences: history.defences,
    winner: person(history.winner_id),
    previous: person(history.previous_id),
    previousIsMe: false,
  });
}
