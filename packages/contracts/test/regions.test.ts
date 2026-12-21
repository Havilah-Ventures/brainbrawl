import { describe, expect, it } from 'vitest';
import {
  COUNTRY_REGION,
  Regions,
  WORLD_REGIONS,
  capKeys,
  regionBalance,
  regionCap,
} from '../src/regions';

describe('COUNTRY_REGION', () => {
  const names = new Intl.DisplayNames(['en'], { type: 'region' });

  it('maps real ISO 3166-1 codes, each to one world region', () => {
    const codes = Object.keys(COUNTRY_REGION);
    expect(codes.length).toBeGreaterThan(240);
    for (const code of codes) {
      expect(code).toMatch(/^[A-Z]{2}$/);
      expect(names.of(code), code).not.toBe(code);
      expect(WORLD_REGIONS).toContain(COUNTRY_REGION[code]);
    }
  });

  it('places the countries people ask about where the ADR puts them', () => {
    expect(COUNTRY_REGION).toMatchObject({
      NG: 'africa',
      EG: 'africa',
      IR: 'middle-east',
      TR: 'middle-east',
      RU: 'europe',
      MX: 'latin-america',
      JM: 'latin-america',
      US: 'north-america',
      IN: 'south-asia',
      ID: 'southeast-asia',
      JP: 'east-asia',
      KZ: 'central-asia',
      FJ: 'oceania',
    });
  });
});

describe('Regions', () => {
  it.each([[['global']], [['NG']], [['NG', 'GH']], [['africa']], [['JP', 'east-asia']]])(
    'accepts %j',
    (tags) => {
      expect(Regions.safeParse(tags).success).toBe(true);
    },
  );

  it.each([
    [[]],
    [['global', 'NG']],
    [['NG', 'NG']],
    [['XX']],
    [['ng']],
    [['Africa']],
    [['world']],
  ])('refuses %j', (tags) => {
    expect(Regions.safeParse(tags).success).toBe(false);
  });
});

describe('capKeys', () => {
  it('counts a country and its region, each once; global counts against nothing', () => {
    expect(capKeys(['global'])).toEqual([]);
    expect(capKeys(['NG'])).toEqual(['NG', 'africa']);
    expect(capKeys(['NG', 'GH'])).toEqual(['NG', 'africa', 'GH']);
    expect(capKeys(['africa'])).toEqual(['africa']);
  });
});

describe('regionCap', () => {
  it('allows 1 in 10, and always at least one', () => {
    expect([5, 10, 15, 20].map(regionCap)).toEqual([1, 1, 1, 2]);
  });
});

describe('regionBalance', () => {
  const qs = (n: number, regions: string[], prefix: string, familySafe = true) =>
    Array.from({ length: n }, (_, i) => ({ ref: `${prefix}-${String(i)}`, regions, familySafe }));

  it('passes a world-fair category, and counts its regions', () => {
    const result = regionBalance(
      'general',
      [...qs(100, ['global'], 'g'), ...qs(2, ['NG'], 'ng'), ...qs(1, ['JP'], 'jp')],
      20,
    );
    expect(result).toEqual({ problems: [], tagged: 3, byRegion: { africa: 2, 'east-asia': 1 } });
  });

  it('fails a country above about 2% of the category, naming its questions', () => {
    const { problems } = regionBalance(
      'civics',
      [...qs(96, ['global'], 'g'), ...qs(4, ['NG'], 'ng')],
      20,
    );
    expect(problems).toEqual([
      'civics: NG has 4 questions, over about 2% (2 of 100): ng-0, ng-1, ng-2, ng-3',
    ]);
  });

  it('fails a category that cannot fill its longest game within the cap', () => {
    const { problems } = regionBalance(
      'geography',
      [
        ...qs(15, ['global'], 'g'),
        ...qs(2, ['global'], 'adult', false),
        ...qs(1, ['NG'], 'ng'),
        ...qs(1, ['GH'], 'gh'),
        ...qs(1, ['africa'], 'af'),
        ...qs(1, ['JP'], 'jp'),
      ],
      20,
    );
    expect(problems).toEqual([
      'geography: only 18 family-friendly questions fit a 20-question game within 1 in 10 per region',
    ]);
  });
});
