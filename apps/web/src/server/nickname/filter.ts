import 'server-only';
import { shapeNickname } from '@/lib/nickname';
import { EXTRA_WORDS, IGNORED, RESERVED, WHOLE_WORD_ONLY } from './additions';
import { LDNOOBW_EN } from './ldnoobw-en';

// The nickname filter (docs/tech/06#nickname-filter, ADR-0009). Checked on the server only; the
// caller shows one neutral message and never repeats the word.

const LEET: Record<string, string> = {
  '0': 'o',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  $: 's',
};

/** Lower case, accents removed, leetspeak mapped; `one` is how to read "1" (i or l). */
function normalise(text: string, one: 'i' | 'l'): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[0-9@$]/g, (c) => (c === '1' ? one : (LEET[c] ?? c)));
}

const lettersOnly = (text: string) => text.replace(/[^a-z]/g, '');
const collapse = (text: string) => text.replace(/(.)\1+/g, '$1');

/** Words of a name: split on spaces and punctuation, and between camelCase parts. */
function words(name: string, one: 'i' | 'l'): string[] {
  return name
    .replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')
    .split(/[^\p{L}\p{M}\p{Nd}]+/u)
    .map((word) => lettersOnly(normalise(word, one)))
    .filter((word) => word.length > 0);
}

/** "fuuck" and "f.u.c.k" are still the word; but "Niger" isn't "nigger". */
function sameWord(candidate: string, entry: string): boolean {
  return (
    candidate === entry ||
    (candidate !== collapse(candidate) && collapse(candidate) === collapse(entry))
  );
}

const ignored = new Set(IGNORED);
const entries = [...LDNOOBW_EN, ...EXTRA_WORDS].filter((entry) => !ignored.has(entry));
const toWords = (entry: string) =>
  entry
    .split(/[\s-]+/)
    .map((w) => lettersOnly(normalise(w, 'i')))
    .filter(Boolean);

const wholeOnly = new Set(WHOLE_WORD_ONLY);
const phrases = entries.filter((e) => /[\s-]/.test(e)).map(toWords);
const singles = entries.filter((e) => !/[\s-]/.test(e)).map((e) => lettersOnly(normalise(e, 'i')));
/** Matched anywhere in the name; short words only as whole words, since they hide in others. */
const anywhere = singles.filter((e) => e.length > 3 && !wholeOnly.has(e));
const whole = [...singles.filter((e) => e.length <= 3 || wholeOnly.has(e)), ...RESERVED];

function blocked(name: string, one: 'i' | 'l'): boolean {
  const compact = lettersOnly(normalise(name, one));
  const parts = words(name, one);
  // Runs of neighbouring words joined: "T.I.T", "Big As S" and "TiedUp" are read as words too.
  const runs = new Set([compact]);
  for (let i = 0; i < parts.length; i++) {
    for (let j = i + 1; j <= Math.min(parts.length, i + 3); j++)
      runs.add(parts.slice(i, j).join(''));
  }

  if (
    anywhere.some(
      (e) => compact.includes(e) || (e === collapse(e) && collapse(compact).includes(e)),
    )
  ) {
    return true;
  }
  if (whole.some((e) => [...runs].some((run) => sameWord(run, e)))) return true;
  return phrases.some((phrase) =>
    parts.some((_, i) =>
      phrase.every((word, k) => parts[i + k] !== undefined && sameWord(parts[i + k] ?? '', word)),
    ),
  );
}

export type CheckedNickname = { ok: true; nickname: string; key: string } | { ok: false };

/** Shape first, then the blocklist, reading "1" both as i and as l. */
export function checkNickname(input: string): CheckedNickname {
  const shaped = shapeNickname(input);
  if (!shaped.ok || blocked(shaped.nickname, 'i') || blocked(shaped.nickname, 'l'))
    return { ok: false };
  return shaped;
}

/**
 * A crew's name (ADR-0033): up to 24 characters of the same kinds as a nickname, through the same
 * blocklist. Returns the tidied name, or null.
 */
export function checkCrewName(input: string): string | null {
  const name = input.normalize('NFC').trim().replace(/\s+/gu, ' ');
  const length = Array.from(new Intl.Segmenter().segment(name)).length;
  if (length < 2 || length > 24 || !/^[\p{L}\p{M}\p{Nd} .'&_-]+$/u.test(name)) return null;
  if (/(.)\1{3,}/u.test(name.toLowerCase())) return null;
  return blocked(name, 'i') || blocked(name, 'l') ? null : name;
}
