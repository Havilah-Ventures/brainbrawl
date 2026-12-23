import { z } from 'zod';

// Accounts (ADR-0036, ADR-0015): who may keep an account, and what one holds. Players never need
// one; a crew, the quiz maker and the pass do.

/** Why someone signs in: the screen that asked, and the age it needs. */
export const AccountPurpose = z.enum(['keep', 'quiz', 'crew', 'pass']);
export type AccountPurpose = z.infer<typeof AccountPurpose>;

export const CountryCode = z.string().regex(/^[A-Z]{2}$/);

/** 2–16 characters, as the database checks; the nickname filter runs on the server too. */
export const DisplayName = z.string().trim().min(2).max(16);

/**
 * The age of digital consent where it is above 13: the youngest age at which a person may agree
 * to an account themselves (GDPR Article 8 in Europe; laws that treat everyone under 18 as a
 * child elsewhere). The rule lives in this one table (ADR-0015), reviewed with a lawyer before
 * the public launch and whenever a country is added. Every other country: 13.
 */
export const DIGITAL_CONSENT_AGE: Readonly<Record<string, number>> = {
  // Europe (GDPR Article 8 and national law)
  AT: 14,
  BG: 14,
  CY: 14,
  CZ: 15,
  DE: 16,
  ES: 14,
  FR: 15,
  GR: 15,
  HR: 16,
  HU: 16,
  IE: 16,
  IT: 14,
  LI: 16,
  LT: 14,
  LU: 16,
  NL: 16,
  PL: 16,
  RO: 16,
  SI: 15,
  SK: 16,
  // Elsewhere
  CN: 14,
  ID: 18,
  IN: 18,
  KR: 14,
  NG: 18,
  PE: 14,
  ZA: 18,
};

const MINIMUM_AGE = 13;
const ADULT = 18;

/** The age a purpose needs in a country: 18 for a crew or the pass, else the consent age. */
export function ageNeeded(purpose: AccountPurpose, country: string): number {
  const consent = Math.max(MINIMUM_AGE, DIGITAL_CONSENT_AGE[country] ?? MINIMUM_AGE);
  return purpose === 'crew' || purpose === 'pass' ? Math.max(ADULT, consent) : consent;
}

/**
 * Whether someone born in `birthYear` is old enough this year. Only the year is asked, so the
 * birthday is taken as still to come: the youngest they could be, never older than they are.
 */
export function oldEnough(
  purpose: AccountPurpose,
  country: string,
  birthYear: number,
  thisYear: number,
): boolean {
  return thisYear - birthYear - 1 >= ageNeeded(purpose, country);
}
