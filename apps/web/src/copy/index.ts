import { en, type CopyKey } from './en';

export type { CopyKey };

type Vars = Readonly<Record<string, string | number>>;

/**
 * Looks up a string and fills its {placeholders}. A missing variable throws, so a broken
 * key shows up in tests rather than as "{name}" on a player's screen.
 */
export function t(key: CopyKey, vars: Vars = {}): string {
  return en[key].replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = vars[name];
    if (value === undefined) throw new Error(`Missing "${name}" for copy key "${key}"`);
    return String(value);
  });
}
