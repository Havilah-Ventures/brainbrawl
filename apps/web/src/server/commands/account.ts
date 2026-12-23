import 'server-only';
import {
  AccountPurpose,
  type CommandResult,
  CountryCode,
  DisplayName,
  oldEnough,
} from '@quizcrown/contracts';
import { COUNTRY_REGION } from '@quizcrown/contracts/regions';
import { z } from 'zod';
import { log } from '../log';
import { checkNickname } from '../nickname/filter';
import { type AgePass, afterSignIn } from '../sign-in';
import type { Db } from '../supabase';
import { badInput, type CommandContext, dbFailure, fail, ok } from './context';

// Accounts (ADR-0036, ADR-0015, design guide §19): the age step, the display name that makes the
// account once Google has signed the person in, renaming, and deleting. The database checks again:
// it makes an account only for a user who has signed in with Google, never for a guest.

const ADULT = 18;

// ── The age step (A5) ─────────────────────────────────────────────────────────

const AgeInput = z.object({
  purpose: AccountPurpose,
  country: CountryCode.refine((code) => code in COUNTRY_REGION),
  birthYear: z.number().int().min(1900),
});

export type AgeAnswer = { young: true } | { young: false; pass: AgePass };

/** Old enough for this purpose here? Says only yes or no: never the age that passes. */
export function checkAge(input: unknown, thisYear: number): CommandResult<AgeAnswer> {
  const parsed = AgeInput.safeParse(input);
  if (!parsed.success || parsed.data.birthYear > thisYear) return badInput('checkAge');
  const { purpose, country, birthYear } = parsed.data;
  if (!oldEnough(purpose, country, birthYear, thisYear)) return ok({ young: true });
  return ok({ young: false, pass: { purpose, country, birthYear } });
}

// ── The account ───────────────────────────────────────────────────────────────

const Loaded = z
  .object({
    displayName: z.string(),
    country: z.string(),
    birthYear: z.number(),
    createdAt: z.string(),
  })
  .nullable();
export type Account = NonNullable<z.infer<typeof Loaded>>;

/** The account of a user, or null for a guest or someone who hasn't chosen a name yet. */
export async function loadAccount(db: Db, userId: string): Promise<Account | null> {
  const { data, error } = await db.rpc('account_load', { p_user_id: userId });
  if (error) {
    log.error('account.loadFailed', { message: error.message });
    return null;
  }
  const parsed = Loaded.safeParse(data);
  return parsed.success ? parsed.data : null;
}

/**
 * Whether this user's rooms stay family-friendly whatever the settings say: account holders under
 * 18 (ADR-0015). Guests have no age on record; their rooms follow the settings.
 */
export async function familyLocked(db: Db, userId: string, thisYear: number): Promise<boolean> {
  const account = await loadAccount(db, userId);
  return account !== null && thisYear - account.birthYear - 1 < ADULT;
}

/** Room settings as a host may have them: family-friendly stays on for account holders under 18. */
export async function lockedSettings<S extends { familyFriendly: boolean }>(
  ctx: CommandContext,
  settings: S,
): Promise<S> {
  if (settings.familyFriendly) return settings;
  const locked = await familyLocked(ctx.db, ctx.userId, new Date().getUTCFullYear());
  return locked ? { ...settings, familyFriendly: true } : settings;
}

const NameInput = z.object({ displayName: z.string().max(64) });

function checkedName(input: unknown): string | null {
  const parsed = NameInput.safeParse(input);
  if (!parsed.success) return null;
  const shaped = DisplayName.safeParse(parsed.data.displayName);
  if (!shaped.success) return null;
  const checked = checkNickname(shaped.data);
  return checked.ok ? checked.nickname : null;
}

/** A6, after Google: the display name makes the account. Returns where to go next. */
export async function createAccount(
  ctx: CommandContext,
  input: unknown,
  pass: AgePass | null,
): Promise<CommandResult<{ next: string }>> {
  if (!pass) return fail('signin.again');
  const name = checkedName(input);
  if (!name) return fail('name.rejected');
  const { error } = await ctx.db.rpc('account_create', {
    p_user_id: ctx.userId,
    p_display_name: name,
    p_country: pass.country,
    p_birth_year: pass.birthYear,
    p_purpose: pass.purpose,
  });
  if (error) {
    // Made already (a second tab, a reload): carry on to where they were going.
    if (error.message === 'account.error.exists') return ok({ next: afterSignIn(pass.purpose) });
    if (error.message === 'account.error.notLinked') return fail('signin.again');
    return dbFailure('account_create', error);
  }
  return ok({ next: afterSignIn(pass.purpose) });
}

export async function renameAccount(
  ctx: CommandContext,
  input: unknown,
): Promise<CommandResult<{ displayName: string }>> {
  const name = checkedName(input);
  if (!name) return fail('name.rejected');
  const { error } = await ctx.db.rpc('account_rename', {
    p_user_id: ctx.userId,
    p_display_name: name,
  });
  if (error) {
    if (error.message === 'account.error.none') return badInput('renameAccount');
    return dbFailure('account_rename', error);
  }
  return ok({ displayName: name });
}

/** Deletes the account and the user behind it, with their progress, for good. */
export async function deleteAccount(ctx: CommandContext): Promise<CommandResult<null>> {
  const { error } = await ctx.db.rpc('account_delete', { p_user_id: ctx.userId });
  if (error) {
    if (error.message === 'account.error.none') return badInput('deleteAccount');
    return dbFailure('account_delete', error);
  }
  return ok(null);
}
