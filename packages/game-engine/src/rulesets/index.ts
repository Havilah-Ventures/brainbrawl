import type { Ruleset, RulesetRef } from '@brainbrawl/contracts';
import { classicV1 } from './classic-v1';

export { classicV1 };

const published: readonly Readonly<Ruleset>[] = [classicV1];

/** Looks up a published ruleset by id and version. Throws for an unknown one: that is a bug, not a user error. */
export function getRuleset(ref: RulesetRef): Readonly<Ruleset> {
  const found = published.find((r) => r.id === ref.id && r.version === ref.version);
  if (!found) throw new RangeError(`Unknown ruleset ${ref.id}@v${ref.version}`);
  return found;
}
