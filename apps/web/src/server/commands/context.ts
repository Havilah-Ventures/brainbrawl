import 'server-only';
import type { CommandError, CommandResult, GameSettings, Ruleset } from '@quizcrown/contracts';
import { assertSettings, classicV2, classicV3 } from '@quizcrown/game-engine';
import type { PostgrestError } from '@supabase/supabase-js';
import { roundsEnabled, scenesEnabled } from '@/env';
import { commandErrorFrom } from '../db-errors';
import { log } from '../log';
import { checkNickname, type CheckedNickname } from '../nickname/filter';
import { overLimit } from '../rate-limit';
import type { Db } from '../supabase';

/** Who is asking, established by the server (docs/tech/06): never taken from the browser. */
export interface CommandContext {
  db: Db;
  /** From the verified session (getClaims). */
  userId: string;
  /** HMAC of the caller's IP address. */
  ipHash: string;
  /** The same keyed hash for any other value counted by a rate limit, such as an email address. */
  hash: (value: string) => string;
}

/**
 * The ruleset new games use. Published rulesets never change (ADR-0005): `classic@v3` brings the
 * new rounds (ADR-0037) and plays only with the ROUNDS switch on.
 */
export function currentRuleset(): Readonly<Ruleset> {
  return roundsEnabled() ? classicV3 : classicV2;
}

/**
 * The settings a game starts with under the current ruleset: what it doesn't offer is left out,
 * so a room set up while ROUNDS was on still starts after it is turned off.
 */
export function playableSettings(settings: GameSettings): GameSettings {
  const playable: GameSettings = { ...settings };
  if (!currentRuleset().teams) delete playable.teams;
  if (!currentRuleset().rounds) {
    delete playable.roundTypes;
    delete playable.surprises;
  }
  return playable;
}

/**
 * Settings as a room stores them: no scene while the SCENES switch is off (ADR-0044), so a room
 * only ever carries a scene its host could pick. Games copy the room's settings as stored.
 */
export function storableSettings<S extends { scene?: unknown }>(settings: S): S {
  if (scenesEnabled() || settings.scene === undefined) return settings;
  const { scene: _scene, ...rest } = settings;
  return rest as S;
}

export const ok = <T>(value: T): CommandResult<T> => ({ ok: true, value });
export const fail = (error: CommandError): { ok: false; error: CommandError } => ({
  ok: false,
  error,
});

/** A database error as the phone should see it; anything unexpected is logged. */
export function dbFailure(fn: string, error: PostgrestError) {
  const known = commandErrorFrom(error.message);
  if (known) return fail(known);
  log.error('db.unexpected', { fn, code: error.code, message: error.message });
  return fail('state.error.title');
}

/** A reply that doesn't match what the function promises: a bug, never shown as such. */
export function badReply(fn: string) {
  log.error('db.badReply', { fn });
  return fail('state.error.title');
}

/** Input the UI would never send. */
export function badInput(command: string) {
  log.warn('command.badInput', { command });
  return fail('state.error.title');
}

export function settingsAllowed(settings: GameSettings): boolean {
  try {
    assertSettings(currentRuleset(), settings);
    return true;
  } catch {
    return false;
  }
}

/** The nickname filter, plus its own limit on rejected names (docs/tech/06#rate-limits). */
export async function checkName(
  ctx: CommandContext,
  input: string,
): Promise<{ ok: false; error: CommandError } | Extract<CheckedNickname, { ok: true }>> {
  const checked = checkNickname(input);
  if (checked.ok) return checked;
  return fail(
    (await overLimit(ctx.db, 'nicknameRejected', ctx))
      ? 'join.error.rateLimited'
      : 'join.nickname.rejected',
  );
}
