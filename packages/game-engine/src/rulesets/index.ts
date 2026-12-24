import type { CrownRuleset, DailyRuleset, Ruleset, RulesetRef } from '@quizcrown/contracts';
import { classicV1 } from './classic-v1';
import { classicV2 } from './classic-v2';
import { classicV3 } from './classic-v3';
import { crownV1 } from './crown-v1';
import { dailyV1 } from './daily-v1';
import { dailyV2 } from './daily-v2';

export { classicV1, classicV2, classicV3, crownV1, dailyV1, dailyV2 };

const published: readonly Readonly<Ruleset>[] = [classicV1, classicV2, classicV3];

/** Looks up a published ruleset by id and version. Throws for an unknown one: that is a bug, not a user error. */
export function getRuleset(ref: RulesetRef): Readonly<Ruleset> {
  const found = published.find((r) => r.id === ref.id && r.version === ref.version);
  if (!found) throw new RangeError(`Unknown ruleset ${ref.id}@v${ref.version}`);
  return found;
}

const publishedDaily: readonly Readonly<DailyRuleset>[] = [dailyV1, dailyV2];

/** Looks up a published Daily ruleset by version. Throws for an unknown one. */
export function getDailyRuleset(version: number): Readonly<DailyRuleset> {
  const found = publishedDaily.find((r) => r.version === version);
  if (!found) throw new RangeError(`Unknown ruleset daily@v${String(version)}`);
  return found;
}

const publishedCrown: readonly Readonly<CrownRuleset>[] = [crownV1];

/** Looks up a published crown ruleset by version. Throws for an unknown one. */
export function getCrownRuleset(version: number): Readonly<CrownRuleset> {
  const found = publishedCrown.find((r) => r.version === version);
  if (!found) throw new RangeError(`Unknown ruleset crown@v${String(version)}`);
  return found;
}
