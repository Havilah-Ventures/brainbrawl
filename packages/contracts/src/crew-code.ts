// The crew-code rule without Zod, for the light Join screen (ADR-0033): 8 symbols of the
// room-code alphabet, so a code read aloud can't be misread. `CrewCode` in crew.ts uses it.

export const CREW_CODE_LENGTH = 8;
export const CREW_CODE_PATTERN = /^[2-9A-HJKMNPR-Z]{8}$/;

export function isCrewCode(value: unknown): value is string {
  return typeof value === 'string' && CREW_CODE_PATTERN.test(value);
}

/** Upper case, look-alikes and separators dropped (never guessed), at most 8 symbols. */
export function normaliseCrewCodeInput(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^2-9A-HJKMNPR-Z]/g, '')
    .slice(0, CREW_CODE_LENGTH);
}
