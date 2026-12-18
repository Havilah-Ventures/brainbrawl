const numbers = new Intl.NumberFormat('en');

/** 1654 → "1,654": scores and points everywhere (design guide copy uses separators). */
export function formatPoints(n: number): string {
  return numbers.format(n);
}
