import 'server-only';
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
  randomInt,
} from 'node:crypto';
import { MOVE_CODE_LENGTH, ROOM_CODE_ALPHABET } from '@quizcrown/contracts';

// Move codes (ADR-0036's note). One server-only key, MOVE_CODE_KEY, is stretched into two: one
// makes the HMACs the database stores for the code and the take-back secret, the other encrypts
// the session a move hands over (AES-256-GCM). The database never sees either key.

interface MoveKeys {
  hmac: Buffer;
  seal: Buffer;
}

export function moveKeys(secret: string): MoveKeys {
  const derive = (info: string) =>
    Buffer.from(hkdfSync('sha256', secret, 'quiz-crown-move', info, 32));
  return { hmac: derive('code-hmac'), seal: derive('token-seal') };
}

/** 10 characters from the room-code alphabet: about 49 bits, chosen by the server. */
export function newMoveCode(): string {
  let code = '';
  for (let i = 0; i < MOVE_CODE_LENGTH; i++)
    code += ROOM_CODE_ALPHABET.charAt(randomInt(ROOM_CODE_ALPHABET.length));
  return code;
}

/** 32 random bytes the old phone keeps, to take its session back. */
export function newTakeBackSecret(): string {
  return randomBytes(32).toString('base64url');
}

/** The HMAC the database stores, as Postgres reads a bytea from JSON. */
export function hashForDb(keys: MoveKeys, value: string): string {
  return `\\x${createHmac('sha256', keys.hmac).update(value).digest('hex')}`;
}

/** Encrypts a refresh token: base64url of nonce · tag · ciphertext. */
export function sealToken(keys: MoveKeys, token: string): string {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keys.seal, nonce);
  const body = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), body]).toString('base64url');
}

/** The refresh token back, or null when the sealed value was changed or made with another key. */
export function openToken(keys: MoveKeys, sealed: string): string | null {
  try {
    const raw = Buffer.from(sealed, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', keys.seal, raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}
