import 'server-only';
import { timingSafeEqual } from 'node:crypto';
import { type AccountPurpose, AccountPurpose as Purpose } from '@quizcrown/contracts';
import { cookies, headers } from 'next/headers';
import { canonicalOrigin, runtimeMode, serverEnv } from '@/env';
import { hashIp } from './rate-limit';

// Signing in (ADR-0036, design guide §19, A5). The age step's answers ride through Google's
// redirect in a short-lived signed cookie, so nothing about the person is stored until they have
// signed in and chosen a name: then the account is made from it, and the cookie is cleared.

const COOKIE = 'qc-age';
const LIFETIME_S = 30 * 60;

export interface AgePass {
  purpose: AccountPurpose;
  country: string;
  birthYear: number;
}

function sign(payload: string): string {
  const secret = serverEnv().RATE_LIMIT_SECRET;
  // A purpose prefix, so the signature means nothing anywhere else the keyed hash is used.
  return hashIp(`qc.age.v1|${payload}`, secret);
}

/** Records that the age step passed, for the next 30 minutes on this phone. */
export async function saveAgePass(pass: AgePass, nowMs: number) {
  const expires = Math.floor(nowMs / 1000) + LIFETIME_S;
  const payload = `${pass.purpose}.${pass.country}.${String(pass.birthYear)}.${String(expires)}`;
  const store = await cookies();
  store.set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: !runtimeMode().dev,
    path: '/',
    maxAge: LIFETIME_S,
  });
}

/** The age step's answers, or null when there are none, they ran out, or were tampered with. */
export async function readAgePass(nowMs = Date.now()): Promise<AgePass | null> {
  const value = (await cookies()).get(COOKIE)?.value;
  if (!value || value.length > 120) return null;
  const match = /^([a-z]+)\.([A-Z]{2})\.(\d{4})\.(\d+)\.([\w-]+)$/.exec(value);
  if (!match) return null;
  const [, purpose = '', country = '', year = '', expires = '', sig = ''] = match;
  const expected = Buffer.from(sign(`${purpose}.${country}.${year}.${expires}`));
  const given = Buffer.from(sig);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  if (Number(expires) * 1000 < nowMs) return null;
  const parsed = Purpose.safeParse(purpose);
  return parsed.success ? { purpose: parsed.data, country, birthYear: Number(year) } : null;
}

/** Forgets this phone's session without signing out on the server (a move hands it over). */
export async function forgetSession() {
  const store = await cookies();
  for (const { name } of store.getAll()) if (name.startsWith('sb-')) store.delete(name);
}

export async function clearAgePass() {
  (await cookies()).delete(COOKIE);
}

/** Where a purpose returns to once signed in. Crews, quizzes and the pass add theirs. */
export function afterSignIn(purpose: AccountPurpose): string {
  switch (purpose) {
    case 'crew':
      return '/c/new';
    case 'keep':
    case 'quiz':
    case 'pass':
      return '/account';
  }
}

/** This request's own origin, for Google's way back: the public address in production. */
export async function requestOrigin(): Promise<string> {
  const canonical = canonicalOrigin();
  if (canonical) return canonical;
  const request = await headers();
  const host = request.get('x-forwarded-host') ?? request.get('host') ?? 'localhost:3000';
  const proto =
    request.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https');
  return `${proto}://${host}`;
}
