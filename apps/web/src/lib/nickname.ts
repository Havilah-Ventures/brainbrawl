// The shape of a nickname (docs/tech/06#nickname-filter, step 1). Framework-free and safe in the
// browser, so the name field can check as you type; the server checks again, then runs the
// blocklist (server/nickname), which never ships to browsers.

export const NICKNAME_MIN = 2;
export const NICKNAME_MAX = 16;

/** Letters of any language (with their accents), digits, spaces and . ' _ - */
const ALLOWED = /^[\p{L}\p{M}\p{Nd} .'_-]+$/u;
/** The same character 4 or more times in a row. */
const LONG_RUN = /(.)\1{3,}/u;

const graphemes = new Intl.Segmenter();
/** Length as a person counts it: "é" and "李" are one character each. */
export const lengthOf = (text: string) => Array.from(graphemes.segment(text)).length;

export type ShapedNickname =
  | { ok: true; nickname: string; key: string }
  | { ok: false; reason: 'length' | 'characters' | 'repeats' };

/**
 * Tidies a typed name (Unicode NFC, trimmed, inner spaces collapsed) and checks its shape.
 * `key` is what must be unique in a room: case and spacing ignored, so "Sam", "SAM" and "S am"
 * are the same name.
 */
export function shapeNickname(input: string): ShapedNickname {
  const nickname = input.normalize('NFC').trim().replace(/\s+/gu, ' ');
  const length = lengthOf(nickname);
  if (length < NICKNAME_MIN || length > NICKNAME_MAX) return { ok: false, reason: 'length' };
  if (!ALLOWED.test(nickname)) return { ok: false, reason: 'characters' };
  if (LONG_RUN.test(nickname.toLowerCase())) return { ok: false, reason: 'repeats' };
  const key = nickname.normalize('NFKC').toLowerCase().replace(/ /g, '');
  if (lengthOf(key) < NICKNAME_MIN) return { ok: false, reason: 'length' };
  return { ok: true, nickname, key };
}
