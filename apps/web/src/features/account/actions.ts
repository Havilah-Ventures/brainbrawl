'use server';

import {
  moveStatus,
  ownProgress,
  redeemMove,
  startMove,
  takeBackMove,
} from '@/server/commands/move';
import { googleSignInEnabled } from '@/env';
import { checkAge, createAccount, deleteAccount, renameAccount } from '@/server/commands/account';
import { log } from '@/server/log';
import { runCommand, runWithoutSession } from '@/server/request';
import {
  clearAgePass,
  forgetSession,
  readAgePass,
  requestOrigin,
  saveAgePass,
} from '@/server/sign-in';
import { sessionClient } from '@/server/supabase';

// Server actions for your progress (ADR-0036): moving to a new phone, and signing in with Google.
// Input is untrusted: each command parses it, and the database decides what a code, a take-back
// secret or a user may do.

export async function startMoveAction() {
  return runCommand(startMove, null);
}

export async function moveStatusAction(input: unknown) {
  return runWithoutSession(moveStatus, input);
}

export async function takeBackMoveAction(input: unknown) {
  return runWithoutSession(takeBackMove, input);
}

export async function ownProgressAction() {
  const { data } = await (await sessionClient()).auth.getClaims();
  if (!data) return { ok: true as const, value: { streak: 0 } };
  return runCommand(ownProgress, null);
}

export async function redeemMoveAction(input: unknown) {
  return runCommand(redeemMove, input);
}

// ── Signing in with Google (ADR-0036) ────────────────────────────────────────

/** A5: old enough? If so, the answers ride through Google in a signed cookie. */
export async function checkAgeAction(input: unknown) {
  if (!googleSignInEnabled()) return { ok: false as const, error: 'state.error.title' as const };
  const now = Date.now();
  const result = checkAge(input, new Date(now).getUTCFullYear());
  if (!result.ok) return result;
  if (result.value.young) return { ok: true as const, value: { young: true } };
  await saveAgePass(result.value.pass, now);
  return { ok: true as const, value: { young: false } };
}

/**
 * Google's address for this phone. A guest links Google to their own user, so their id and
 * progress stay; a phone with no guest yet simply signs in.
 */
export async function startGoogleAction() {
  if (!googleSignInEnabled() || !(await readAgePass(Date.now()))) {
    return { ok: false as const, error: 'signin.again' as const };
  }
  return googleAddress('link');
}

/** The Google account belongs to another Quiz Crown account: sign in to that one instead. */
export async function signInToTakenAction() {
  if (!googleSignInEnabled()) return { ok: false as const, error: 'state.error.title' as const };
  return googleAddress('signIn');
}

async function googleAddress(mode: 'link' | 'signIn') {
  const session = await sessionClient();
  const { data } = await session.auth.getClaims();
  const options = {
    redirectTo: `${await requestOrigin()}/auth/callback`,
    skipBrowserRedirect: true,
  };
  const linking = mode === 'link' && data?.claims.is_anonymous === true;
  const result = linking
    ? await session.auth.linkIdentity({ provider: 'google', options })
    : await session.auth.signInWithOAuth({ provider: 'google', options });
  if (result.error) {
    log.error('signIn.startFailed', { message: result.error.message });
    return { ok: false as const, error: 'signin.failed' as const };
  }
  return { ok: true as const, value: { url: result.data.url } };
}

/** A6, after Google: the display name makes the account. */
export async function createAccountAction(input: unknown) {
  const pass = await readAgePass(Date.now());
  const result = await runCommand((ctx, raw) => createAccount(ctx, raw, pass), input);
  if (result.ok) await clearAgePass();
  return result;
}

export async function renameAccountAction(input: unknown) {
  return runCommand(renameAccount, input);
}

/** Deletes the account for good; this phone starts again as a new guest. */
export async function deleteAccountAction() {
  const result = await runCommand(deleteAccount, null);
  if (result.ok) await forgetSession();
  return result;
}

/** The progress stays with the account; this phone starts again as a new guest. */
export async function signOutAction() {
  const session = await sessionClient();
  const { error } = await session.auth.signOut({ scope: 'local' });
  if (error) log.warn('signOut.failed', { message: error.message });
  await forgetSession();
  return { ok: true as const, value: null };
}
