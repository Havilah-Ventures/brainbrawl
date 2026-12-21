import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { clientEnv, serverEnv } from '@/env';
import { fetchWithAnalytics } from './analytics';
import type { Database } from './database.types';

// The only file that uses the secret key (docs/tech/03#rules, enforced by lint).

export type Db = SupabaseClient<Database>;

/** Acts as the signed-in player: their session cookie, the publishable key, RLS applies. */
export async function sessionClient(): Promise<Db> {
  const store = await cookies();
  const env = clientEnv();
  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (list) => {
          try {
            for (const { name, value, options } of list) store.set(name, value, options);
          } catch {
            // Server components can't set cookies; the proxy refreshes the session instead.
          }
        },
      },
    },
  );
}

let admin: Db | undefined;

/** Acts as the server (secret key): the only caller of the write functions (docs/tech/06). */
export function adminClient(): Db {
  const env = serverEnv();
  admin ??= createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    // Each command's language and country reach the analytics events (ADR-0025).
    global: { fetch: fetchWithAnalytics },
  });
  return admin;
}
