import 'server-only';
import { createHmac } from 'node:crypto';
import type { Db } from './supabase';

// Fixed-window limits stored in Postgres (docs/tech/06#rate-limits). Keys hold a user id or a
// keyed hash of an IP address, never the address itself.

type Limit = readonly [hits: number, windowSeconds: number];
interface Limits {
  user: Limit;
  ip?: Limit;
}

export const LIMITS = {
  create: { user: [5, 3600], ip: [20, 3600] },
  join: { user: [20, 600], ip: [150, 600] }, // a 30-player room on one Wi-Fi (ADR-0018)
  nicknameRejected: { user: [10, 600] },
  command: { user: [120, 60], ip: [600, 60] },
  news: { user: [5, 3600], ip: [30, 3600] }, // the mailing list (ADR-0019)
  report: { user: [10, 3600], ip: [100, 3600] }, // question reports (ADR-0025); a room on one Wi-Fi
} as const satisfies Record<string, Limits>;

export type LimitName = keyof typeof LIMITS;

/** HMAC of the address with the server's secret: stable for counting, useless if leaked. */
export function hashIp(ip: string, secret: string): string {
  return createHmac('sha256', secret).update(ip).digest('base64url').slice(0, 22);
}

/** Sign-ups for one address a day: nobody can flood someone else's inbox later (ADR-0019). */
export const NEWS_ADDRESS_LIMIT: Limit = [3, 86_400];

/** Counts one hit for one key, such as the keyed hash of an email address; true when over. */
export async function overKeyLimit(db: Db, key: string, [hits, seconds]: Limit): Promise<boolean> {
  const { data, error } = await db.rpc('hit_rate_limit', {
    p_key: key,
    p_limit: hits,
    p_window_seconds: seconds,
  });
  if (error) throw new Error(`hit_rate_limit failed: ${error.message}`);
  return data;
}

/** Counts one hit for the user and their IP; true when either is over its limit. */
export async function overLimit(
  db: Db,
  name: LimitName,
  who: { userId: string; ipHash: string },
): Promise<boolean> {
  const limits: Limits = LIMITS[name];
  const checks: [string, Limit][] = [[`${name}:u:${who.userId}`, limits.user]];
  if (limits.ip) checks.push([`${name}:ip:${who.ipHash}`, limits.ip]);
  const results = await Promise.all(
    checks.map(([key, [hits, seconds]]) =>
      db.rpc('hit_rate_limit', { p_key: key, p_limit: hits, p_window_seconds: seconds }),
    ),
  );
  for (const { error } of results)
    if (error) throw new Error(`hit_rate_limit failed: ${error.message}`);
  return results.some(({ data }) => data === true);
}
