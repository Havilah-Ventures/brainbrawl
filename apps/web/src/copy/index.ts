import { en, type CopyKey } from './en';
import { fill, type Vars } from './fill';

export type { CopyKey };

/** Looks up a string and fills its {placeholders}; a missing variable throws. */
export function t(key: CopyKey, vars: Vars = {}): string {
  return fill(en[key], key, vars);
}
