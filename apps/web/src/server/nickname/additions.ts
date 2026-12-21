import 'server-only';

// Our own nickname blocklist entries, added to LDNOOBW (docs/tech/06#nickname-filter).
// Fix a false positive by editing these lists, and add a test for it in filter.test.ts.

/** Words that are never acceptable in a name, matched anywhere. */
export const EXTRA_WORDS: readonly string[] = ['nazi', 'hitler', 'killyourself'];

/** Names that would pass for the app or its staff, matched as the whole name or a whole word. */
export const RESERVED: readonly string[] = [
  'host',
  'admin',
  'administrator',
  'moderator',
  'mod',
  'brainbrawl',
  'quizcrown',
  'system',
  'staff',
  'support',
  'official',
  'everyone',
  'kkk',
  'kys',
];

/**
 * Blocklist words that are also part of everyday words or names, so they match only as a whole
 * word: "ass" blocks "Big Ass" but not "Class"; "cunt" doesn't block "Scunthorpe".
 */
export const WHOLE_WORD_ONLY: readonly string[] = [
  'anal',
  'anus',
  'ass',
  'bbw',
  'butt',
  'cialis',
  'cock',
  'cocks',
  'coon',
  'coons',
  'cum',
  'cunt',
  'dick',
  'dvda',
  'escort',
  'fag',
  'guro',
  'honkey',
  'hooker',
  'horny',
  'kike',
  'kinky',
  'lolita',
  'mong',
  'negro',
  'nude',
  'orgy',
  'paki',
  'pikey',
  'poof',
  'poon',
  'pubes',
  'pussy',
  'quim',
  'rape',
  'raping',
  'rapist',
  'scat',
  'semen',
  'sex',
  'sexo',
  'shota',
  'skeet',
  'sm',
  'smut',
  'snatch',
  'spic',
  'spunk',
  'suck',
  'sucks',
  'tit',
  'tits',
  'titty',
  'twink',
  'wank',
  'xx',
  'xxx',
];

/**
 * LDNOOBW phrases left out because, as names, they are everyday phrases ("Girl On Fire",
 * "Big Black Cat", "Jelly Donut").
 */
export const IGNORED: readonly string[] = [
  'big black',
  'blonde action',
  'brunette action',
  'dirty pillows',
  'girl on',
  'hard core',
  'hot chick',
  'jelly donut',
  'tainted love',
  'taste my',
  'tied up',
  'tight white',
  'tongue in a',
];
