import 'server-only';
import { COUNTRY_REGION } from '@quizcrown/contracts/regions';

export interface CountryOption {
  code: string;
  name: string;
}

/** Every country, named in English and sorted by name: built on the server, not in the bundle. */
export function countryOptions(): CountryOption[] {
  const names = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
  return Object.keys(COUNTRY_REGION)
    .map((code) => ({ code, name: names.of(code) ?? '' }))
    .filter((c) => c.name !== '')
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
}
