/** Orders ids by code unit, the same on every machine (no locale). Branch-free on purpose. */
export const compareIds = (a: string, b: string): number => Number(a > b) - Number(a < b);
