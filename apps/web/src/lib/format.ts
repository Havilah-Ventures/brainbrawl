import { t } from '@/copy';

const numbers = new Intl.NumberFormat('en');

/** 1654 → "1,654": scores and points everywhere (design guide copy uses separators). */
export function formatPoints(n: number): string {
  return numbers.format(n);
}

const ordinals = new Intl.PluralRules('en', { type: 'ordinal' });

/** 1 → "1st", 22 → "22nd": places on the podium, the awards and the final card. */
export function formatPlace(n: number): string {
  const rule = ordinals.select(n);
  const key =
    rule === 'one'
      ? 'place.one'
      : rule === 'two'
        ? 'place.two'
        : rule === 'few'
          ? 'place.few'
          : 'place.other';
  return t(key, { n });
}
