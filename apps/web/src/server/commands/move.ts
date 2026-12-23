import 'server-only';
import { type CommandResult, MoveCode, MoveStatus, TakeBackSecret } from '@quizcrown/contracts';
import { createClient, type Session } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { clientEnv, serverEnv } from '@/env';
import { log } from '../log';
import {
  hashForDb,
  moveKeys,
  newMoveCode,
  newTakeBackSecret,
  openToken,
  sealToken,
} from '../move-crypto';
import { type Db, sessionClient } from '../supabase';
import { badInput, badReply, type CommandContext, dbFailure, fail, ok } from './context';
import { streakOf } from './daily';

// Moving to a new phone (ADR-0036 and its note, design guide §19). The old phone hands its own
// session to the server, sealed, and steps aside; the new phone redeems the code once and gets a
// fresh session for the same user. Nothing in the database is re-keyed.

function keys() {
  const secret = serverEnv().MOVE_CODE_KEY;
  if (!secret) throw new Error('MOVE_CODE_KEY is not set');
  return moveKeys(secret);
}

/** Forgets this phone's session without signing out on the server, which would end the session. */
async function stepAside() {
  const store = await cookies();
  for (const { name } of store.getAll()) if (name.startsWith('sb-')) store.delete(name);
}

/** Turns a handed-over refresh token into a session on this phone (cookies set by the server). */
async function adopt(refreshToken: string): Promise<Session | null> {
  const env = clientEnv();
  const auth = createClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    },
  ).auth;
  const refreshed = await auth.refreshSession({ refresh_token: refreshToken });
  const session = refreshed.data.session;
  if (refreshed.error || !session) {
    log.error('move.refreshFailed', { message: refreshed.error?.message ?? 'no session' });
    return null;
  }
  const phone = await sessionClient();
  const set = await phone.auth.setSession({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
  });
  if (set.error) {
    log.error('move.setSessionFailed', { message: set.error.message });
    return null;
  }
  return session;
}

/** The name to welcome a player back with: their account's, or the last one they played as. */
async function nameOf(db: Db, userId: string): Promise<string | null> {
  const account = await db
    .from('accounts')
    .select('display_name')
    .eq('user_id', userId)
    .maybeSingle();
  if (account.data) return account.data.display_name;
  const played = await db
    .from('room_players')
    .select('nickname, last_seen_at')
    .eq('user_id', userId)
    .order('last_seen_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return played.data?.nickname ?? null;
}

// ── The old phone ────────────────────────────────────────────────────────────

export interface StartedMove {
  code: string;
  takeBack: string;
  expiresAt: string;
}

/** Shows a move code: the session is sealed and handed over, and this phone steps aside. */
export async function startMove(ctx: CommandContext): Promise<CommandResult<StartedMove>> {
  const phone = await sessionClient();
  const { data } = await phone.auth.getSession();
  // The user is ctx.userId, from the verified claims of this same cookie; only the refresh token
  // is read here (reading `session.user` would trust the cookie unverified).
  const session = data.session;
  if (!session) return badInput('startMove');
  const k = keys();
  const code = newMoveCode();
  const takeBack = newTakeBackSecret();
  const started = await ctx.db.rpc('move_start', {
    p_user_id: ctx.userId,
    p_code_hash: hashForDb(k, code),
    p_take_back_hash: hashForDb(k, takeBack),
    p_token: sealToken(k, session.refresh_token),
  });
  if (started.error) {
    if (started.error.message === 'move.error.tooMany') return fail('move.code.tooMany');
    return dbFailure('move_start', started.error);
  }
  const expiresAt = z.string().safeParse(started.data);
  if (!expiresAt.success) return badReply('move_start');
  await stepAside();
  return ok({ code, takeBack, expiresAt: new Date(expiresAt.data).toISOString() });
}

const TakeBackInput = z.object({ takeBack: TakeBackSecret });

/** Whether the code was used yet: the old phone asks while it waits. */
export async function moveStatus(db: Db, input: unknown): Promise<CommandResult<MoveStatus>> {
  const parsed = TakeBackInput.safeParse(input);
  if (!parsed.success) return badInput('moveStatus');
  const status = await db.rpc('move_status', {
    p_take_back_hash: hashForDb(keys(), parsed.data.takeBack),
  });
  if (status.error) return dbFailure('move_status', status.error);
  const value = MoveStatus.safeParse(status.data);
  return value.success ? ok(value.data) : badReply('move_status');
}

/** The old phone takes its session back: it's itself again, with nothing lost. */
export async function takeBackMove(db: Db, input: unknown): Promise<CommandResult<null>> {
  const parsed = TakeBackInput.safeParse(input);
  if (!parsed.success) return badInput('takeBackMove');
  const k = keys();
  // A guest this phone became while it waited is replaced, as on a new phone.
  const before = await (await sessionClient()).auth.getClaims();
  const taken = await db.rpc('move_take_back', {
    p_take_back_hash: hashForDb(k, parsed.data.takeBack),
  });
  if (taken.error) {
    if (taken.error.message === 'move.error.gone') return fail('move.code.gone');
    return dbFailure('move_take_back', taken.error);
  }
  const handed = z.object({ userId: z.uuid(), token: z.string() }).safeParse(taken.data);
  if (!handed.success) return badReply('move_take_back');
  const token = openToken(k, handed.data.token);
  if (!token || !(await adopt(token))) return fail('state.error.title');
  const previous = before.data?.claims.sub;
  if (previous && previous !== handed.data.userId) {
    await db.rpc('discard_guest', { p_user_id: previous });
  }
  return ok(null);
}

// ── The new phone ────────────────────────────────────────────────────────────

/** This phone's own progress, so moving here can warn that it will be replaced. */
export async function ownProgress(ctx: CommandContext): Promise<CommandResult<{ streak: number }>> {
  const streak = await streakOf(ctx.db, ctx.userId);
  return ok({ streak: streak.current });
}

export interface Moved {
  name: string | null;
  streak: number;
}

const RedeemInput = z.object({ code: MoveCode });

/** Uses a move code: this phone becomes the old player, and its own guest is replaced. */
export async function redeemMove(
  ctx: CommandContext,
  input: unknown,
): Promise<CommandResult<Moved>> {
  const parsed = RedeemInput.safeParse(input);
  if (!parsed.success) return fail('move.here.wrong');
  const k = keys();
  const redeemed = await ctx.db.rpc('move_redeem', {
    p_user_id: ctx.userId,
    p_code_hash: hashForDb(k, parsed.data.code),
  });
  if (redeemed.error) {
    if (redeemed.error.message === 'move.error.tooMany') return fail('move.here.tooMany');
    return dbFailure('move_redeem', redeemed.error);
  }
  if (redeemed.data === null) return fail('move.here.wrong');
  const handed = z.object({ userId: z.uuid(), token: z.string() }).safeParse(redeemed.data);
  if (!handed.success) return badReply('move_redeem');
  const token = openToken(k, handed.data.token);
  if (!token || !(await adopt(token))) return fail('state.error.title');
  await ctx.db.rpc('discard_guest', { p_user_id: ctx.userId });
  const userId = handed.data.userId;
  const [name, streak] = await Promise.all([nameOf(ctx.db, userId), streakOf(ctx.db, userId)]);
  return ok({ name, streak: streak.current });
}
