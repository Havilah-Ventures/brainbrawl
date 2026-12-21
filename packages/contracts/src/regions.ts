import { z } from 'zod';

/**
 * World regions for fair question sets (ADR-0026). Based on the UN M49 geoscheme, with Iran in
 * the Middle East rather than South Asia, and Central America, South America and the Caribbean
 * together as Latin America. The Middle East is the UN's Western Asia (including the Caucasus,
 * Turkey and Cyprus); Egypt and the rest of North Africa are in Africa.
 */
export const WORLD_REGIONS = [
  'africa',
  'europe',
  'north-america',
  'latin-america',
  'middle-east',
  'central-asia',
  'south-asia',
  'east-asia',
  'southeast-asia',
  'oceania',
] as const;
export const WorldRegion = z.enum(WORLD_REGIONS);
export type WorldRegion = z.infer<typeof WorldRegion>;

const COUNTRIES_BY_REGION: Record<WorldRegion, string> = {
  africa:
    'DZ EG LY MA SD TN EH BI KM DJ ER ET KE MG MW MU YT MZ RE RW SC SO SS UG TZ ZM ZW IO TF ' +
    'AO CM CF TD CG CD GQ GA ST BW SZ LS NA ZA BJ BF CV CI GM GH GN GW LR ML MR NE NG SH SN SL TG',
  europe:
    'BY BG CZ HU MD PL RO RU SK UA AX DK EE FO FI GG IS IE IM JE LV LT NO SJ SE GB ' +
    'AL AD BA HR GI GR VA IT MT ME MK PT SM RS SI ES AT BE FR DE LI LU MC NL CH',
  'north-america': 'BM CA GL PM US',
  'latin-america':
    'AI AG AW BS BB BQ VG KY CU CW DM DO GD GP HT JM MQ MS PR BL KN LC MF VC SX TT TC VI ' +
    'BZ CR SV GT HN MX NI PA AR BO BR CL CO EC FK GF GY PY PE SR UY VE BV GS',
  'middle-east': 'AM AZ BH CY GE IQ IL JO KW LB OM QA SA PS SY TR AE YE IR',
  'central-asia': 'KZ KG TJ TM UZ',
  'south-asia': 'AF BD BT IN LK MV NP PK',
  'east-asia': 'CN HK MO JP KP KR MN TW',
  'southeast-asia': 'BN KH ID LA MY MM PH SG TH TL VN',
  oceania: 'AU NZ NF CX CC HM FJ NC PG SB VU GU KI MH FM NR MP PW UM AS CK PF NU PN WS TK TO TV WF',
};

/** Every ISO 3166-1 country or territory code we tag with, and its one world region. */
export const COUNTRY_REGION: Readonly<Record<string, WorldRegion>> = Object.fromEntries(
  WORLD_REGIONS.flatMap((region) =>
    COUNTRIES_BY_REGION[region].split(' ').map((code) => [code, region] as const),
  ),
);

/**
 * One region tag: `global`, a world region, or an ISO country code. A question is tagged with a
 * country only when it needs knowledge specific to that country (ADR-0026); things known around
 * the world stay `global`, wherever they come from.
 */
export const RegionTag = z.union([
  z.literal('global'),
  WorldRegion,
  z.string().refine((code) => Object.hasOwn(COUNTRY_REGION, code), {
    error: 'Not a known region or ISO country code',
  }),
]);

/** A question's region tags: `["global"]`, or one or more regions and countries. */
export const Regions = z
  .array(RegionTag)
  .min(1)
  .refine((tags) => new Set(tags).size === tags.length, { error: 'Repeated region tag' })
  .refine((tags) => !tags.includes('global') || tags.length === 1, {
    error: '"global" stands alone',
  });
export type Regions = z.infer<typeof Regions>;

/**
 * What a question counts against in a game's 1-in-10 cap: each country it's tagged with, and the
 * region of each, once. A global question counts against nothing.
 */
export function capKeys(regions: readonly string[]): string[] {
  const keys = new Set<string>();
  for (const tag of regions) {
    if (tag === 'global') continue;
    keys.add(tag);
    const region = COUNTRY_REGION[tag];
    if (region) keys.add(region);
  }
  return [...keys];
}

/** The most questions one country or region may have in a game of `questionCount` (1 in 10). */
export function regionCap(questionCount: number): number {
  return Math.max(1, Math.floor(questionCount / 10));
}

/** No country above about 2% of a category's live questions (ADR-0026), rounded up. */
export const COUNTRY_SHARE_CAP = 0.02;

export interface BalanceQuestion {
  ref: string;
  regions: readonly string[];
  /** Drawn when the host keeps family-friendly on (age rating `all`). */
  familySafe: boolean;
}

export interface RegionBalance {
  problems: string[];
  /** Questions tagged with any country or region. */
  tagged: number;
  /** Questions counting against each world region. */
  byRegion: Partial<Record<WorldRegion, number>>;
}

/**
 * The bank-wide checks for one category's live questions (ADR-0026), run by `pnpm seed:build`:
 * no country above about 2%, and the category alone can fill its longest game, family-friendly,
 * within the per-game cap, so a host never meets "not enough questions" because of it.
 */
export function regionBalance(
  category: string,
  questions: readonly BalanceQuestion[],
  longestGame: number,
): RegionBalance {
  const problems: string[] = [];
  const limit = Math.ceil(questions.length * COUNTRY_SHARE_CAP);
  const perCountry = new Map<string, string[]>();
  const byRegion: Partial<Record<WorldRegion, number>> = {};
  let tagged = 0;

  for (const q of questions) {
    const keys = capKeys(q.regions);
    if (keys.length > 0) tagged++;
    for (const key of keys) {
      if (Object.hasOwn(COUNTRY_REGION, key)) {
        perCountry.set(key, [...(perCountry.get(key) ?? []), q.ref]);
      } else {
        const region = key as WorldRegion;
        byRegion[region] = (byRegion[region] ?? 0) + 1;
      }
    }
  }
  for (const [country, refs] of perCountry) {
    if (refs.length > limit) {
      problems.push(
        `${category}: ${country} has ${String(refs.length)} questions, over about 2% (${String(limit)} of ${String(questions.length)}): ${refs.join(', ')}`,
      );
    }
  }

  // Every global question, then tagged ones while the cap allows: the most any game could take.
  const cap = regionCap(longestGame);
  const used = new Map<string, number>();
  const safe = questions.filter((q) => q.familySafe);
  let fill = Math.min(safe.filter((q) => capKeys(q.regions).length === 0).length, longestGame);
  for (const q of safe) {
    if (fill >= longestGame) break;
    const keys = capKeys(q.regions);
    if (keys.length === 0 || keys.some((k) => (used.get(k) ?? 0) >= cap)) continue;
    fill++;
    for (const k of keys) used.set(k, (used.get(k) ?? 0) + 1);
  }
  if (fill < longestGame) {
    problems.push(
      `${category}: only ${String(fill)} family-friendly questions fit a ${String(longestGame)}-question game within 1 in 10 per region`,
    );
  }

  return { problems, tagged, byRegion };
}
