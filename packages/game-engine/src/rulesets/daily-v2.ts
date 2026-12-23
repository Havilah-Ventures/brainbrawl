import type { DailyRuleset } from '@quizcrown/contracts';
import { deepFreeze } from '../freeze';
import { dailyV1 } from './daily-v1';

/**
 * `daily@v2`: `daily@v1` with at most one question per category in a classic mix (ADR-0034, as
 * narrowed by ADR-0041). Written Dailies keep their theme. Frozen forever; a change is a new
 * version.
 */
export const dailyV2: Readonly<DailyRuleset> = deepFreeze({
  ...dailyV1,
  version: 2,
  scoring: { ...dailyV1.scoring },
  curve: { ...dailyV1.curve },
  mixCategoryMax: 1,
} satisfies DailyRuleset);
