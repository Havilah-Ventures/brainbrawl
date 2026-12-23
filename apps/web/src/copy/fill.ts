export type Vars = Readonly<Record<string, string | number>>;

/**
 * Fills a string's {placeholders}. A missing variable throws, so a broken key shows up in tests
 * rather than as "{name}" on a player's screen.
 */
export function fill(text: string, key: string, vars: Vars): string {
  return text.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = vars[name];
    if (value === undefined) throw new Error(`Missing "${name}" for copy key "${key}"`);
    return String(value);
  });
}
