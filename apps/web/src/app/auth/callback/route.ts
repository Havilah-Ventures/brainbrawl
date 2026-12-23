import { type NextRequest, NextResponse } from 'next/server';
import { googleSignInEnabled } from '@/env';
import { loadAccount } from '@/server/commands/account';
import { log } from '@/server/log';
import { afterSignIn, readAgePass } from '@/server/sign-in';
import { adminClient, sessionClient } from '@/server/supabase';

// Back from Google (ADR-0036, design guide §19). Supabase sends a one-time code that becomes this
// phone's session: the guest's own user, now linked to Google, or the account Google belongs to.

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const to = (path: string) => NextResponse.redirect(new URL(path, url.origin));
  if (!googleSignInEnabled()) return to('/account');

  // Linking a Google account that another Quiz Crown account already has.
  const code = url.searchParams.get('code');
  if (!code) {
    const reason = url.searchParams.get('error_code') ?? url.searchParams.get('error') ?? 'none';
    if (reason === 'identity_already_exists') return to('/account/sign-in?taken=1');
    log.warn('signIn.callbackError', { reason });
    return to('/account?signIn=failed');
  }

  const session = await sessionClient();
  const { data, error } = await session.auth.exchangeCodeForSession(code);
  if (error) {
    log.warn('signIn.exchangeFailed', { message: error.message });
    return to('/account?signIn=failed');
  }
  // Signed in to an account that already has its name: straight back to where they were going.
  if (await loadAccount(adminClient(), data.user.id)) {
    const pass = await readAgePass();
    return to(afterSignIn(pass?.purpose ?? 'keep'));
  }
  return to('/account/name');
}
