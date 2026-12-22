import type { Difficulty } from '@quizcrown/contracts';
import { deepFreeze } from './freeze';

/**
 * Calibrated difficulty (ADR-0025): after enough first answers, a question's label comes from how
 * often the world gets it right, not from its author. The bands are tuned with data; a change is
 * a new version, so old labels can be explained.
 */
export const calibrationV1 = deepFreeze({
  version: 1,
  minAnswers: 200,
  /** At least this share right is Easy. */
  easyFrom: 0.7,
  /** Under this share right is Hard; in between is Medium. */
  hardUnder: 0.35,
});

/** The label to use: measured once a question has enough answers, the author's until then. */
export function calibratedDifficulty(input: {
  authored: Difficulty;
  answered: number;
  correct: number;
}): Difficulty {
  const { authored, answered, correct } = input;
  if (
    !Number.isInteger(answered) ||
    !Number.isInteger(correct) ||
    correct < 0 ||
    correct > answered
  ) {
    throw new RangeError('correct must be a count no larger than answered');
  }
  if (answered < calibrationV1.minAnswers) return authored;
  const rate = correct / answered;
  if (rate >= calibrationV1.easyFrom) return 'easy';
  if (rate < calibrationV1.hardUnder) return 'hard';
  return 'medium';
}
