'use client';

import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { clientEnv } from '@/env';
import type { Database } from '@/server/database.types';

// The phone's Supabase client: publishable key, the player's session, RLS applies. Used for the
// three read functions, Realtime and signing in; never for writes (docs/tech/06).

let client: SupabaseClient<Database> | undefined;

export function browserClient(): SupabaseClient<Database> {
  const env = clientEnv();
  client ??= createBrowserClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
  return client;
}

/**
 * Every player is an anonymous user (ADR-0006), signed in from the phone before its first
 * command. Signing in from the browser, not the server, keeps Supabase's per-IP limit on new
 * anonymous users meaningful: it counts the phone's address, not the server's.
 */
export async function ensureSignedIn(): Promise<string> {
  const auth = browserClient().auth;
  const { data } = await auth.getSession();
  if (data.session) return data.session.user.id;
  const signedIn = await auth.signInAnonymously();
  if (signedIn.error) throw signedIn.error;
  if (!signedIn.data.user) throw new Error('Anonymous sign-in returned no user');
  return signedIn.data.user.id;
}
