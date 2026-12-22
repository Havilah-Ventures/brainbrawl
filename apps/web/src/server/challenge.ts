import 'server-only';
import { timingSafeEqual } from 'node:crypto';
import { LocalDate } from '@quizcrown/contracts';
import { serverEnv } from '@/env';
import { hashIp } from './rate-limit';

// A friend's challenge (design guide §16, D5): the Daily's date and the sharer's score, signed by
// the server so a link can't be made up. Nothing about the sharer is in it: no name, no id. A
// tampered or malformed token is dropped quietly and the plain Daily opens.

export interface Challenge {
  date: LocalDate;
  /** Right answers out of 7. */
  score: number;
}

/** The server's keyed hash (an HMAC with its secret), as commands receive it in their context. */
type KeyedHash = (value: string) => string;

const SIG_LENGTH = 16;

function signature(payload: string, hash: KeyedHash): string {
  // A purpose prefix, so the signature means nothing anywhere else the keyed hash is used.
  return hash(`qc.challenge.v1|${payload}`).slice(0, SIG_LENGTH);
}

/** `20261222-6-<signature>`: short enough for a shared link. */
export function signChallenge(challenge: Challenge, hash: KeyedHash): string {
  const payload = `${challenge.date.replaceAll('-', '')}-${String(challenge.score)}`;
  return `${payload}-${signature(payload, hash)}`;
}

/** The challenge in a token, or null when it isn't one this server signed. */
export function readChallenge(token: string | null | undefined, hash: KeyedHash): Challenge | null {
  if (!token || token.length > 64) return null;
  const match = /^(\d{4})(\d{2})(\d{2})-([0-7])-(.+)$/.exec(token);
  if (!match) return null;
  const [, y = '', m = '', d = '', score = '', sig = ''] = match;
  const expected = Buffer.from(signature(`${y}${m}${d}-${score}`, hash));
  const given = Buffer.from(sig);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  const date = LocalDate.safeParse(`${y}-${m}-${d}`);
  return date.success ? { date: date.data, score: Number(score) } : null;
}

/** Reads a token outside a command (page metadata, the preview image) with the server's key. */
export function readChallengeToken(token: string | null | undefined): Challenge | null {
  const secret = serverEnv().RATE_LIMIT_SECRET;
  return readChallenge(token, (value) => hashIp(value, secret));
}
