import type { CrownRuleset } from '@quizcrown/contracts';
import { deepFreeze } from '../freeze';

/**
 * `crown@v1`: the traveling crown of ADR-0033. Once crowns ship, this object is frozen forever.
 * Any change is a new version (`crown@v2`).
 */
export const crownV1: Readonly<CrownRuleset> = deepFreeze({
  id: 'crown',
  version: 1,
  minQuestions: 5,
  minEligible: 2,
  deadlineDays: [7, 14],
  matchesPerDay: 5,
} satisfies CrownRuleset);
