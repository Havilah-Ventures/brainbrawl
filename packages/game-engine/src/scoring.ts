import type { Ruleset } from '@brainbrawl/contracts';

export interface ScoreInput {
  /** When the question appeared (database time, epoch ms). */
  revealedAt: number;
  /** `revealedAt` + the round's time limit. */
  endsAt: number;
  /** When the database received the answer; `null` if the player didn't answer. */
  receivedAt: number | null;
  /** Whether the chosen option is the right one. Ignored when `receivedAt` is null. */
  correct: boolean;
  /** Consecutive correct answers before this round. */
  streakBefore: number;
}

export type AnswerOutcome = 'correct' | 'wrong' | 'missed' | 'late';

export interface ScoredAnswer {
  outcome: AnswerOutcome;
  /** Response time `t` in ms, or `null` for missed and late answers. */
  tMs: number | null;
  speedPoints: number;
  streakPoints: number;
  points: number;
  /** Consecutive correct answers including this round. */
  streak: number;
}

/**
 * Scores one answer under a ruleset (ADR-0005):
 *
 *   t        = clamp(received − revealed − g, 0, T)
 *   accepted = received ≤ ends + acceptance grace
 *   correct  → base + round(speedMax × (T − t) / T) + min(step × (s − 1), cap)
 *   otherwise → 0, and the streak resets
 */
export function scoreAnswer(ruleset: Readonly<Ruleset>, input: ScoreInput): ScoredAnswer {
  const { revealedAt, endsAt, receivedAt, correct, streakBefore } = input;
  const s = ruleset.scoring;
  const timeLimitMs = endsAt - revealedAt;

  if (!(timeLimitMs > 0)) throw new RangeError('endsAt must be after revealedAt');
  if (!Number.isInteger(streakBefore) || streakBefore < 0) {
    throw new RangeError('streakBefore must be a non-negative integer');
  }

  if (receivedAt === null) return zero('missed', null);
  if (receivedAt > endsAt + s.acceptanceGraceMs) return zero('late', null);

  const tMs = clamp(receivedAt - revealedAt - s.speedGraceMs, 0, timeLimitMs);
  if (!correct) return zero('wrong', tMs);

  const streak = streakBefore + 1;
  const speedPoints = Math.round((s.speedBonusMax * (timeLimitMs - tMs)) / timeLimitMs);
  const streakPoints = Math.min(s.streakStep * (streak - 1), s.streakCap);
  return {
    outcome: 'correct',
    tMs,
    speedPoints,
    streakPoints,
    points: s.basePoints + speedPoints + streakPoints,
    streak,
  };
}

function zero(outcome: Exclude<AnswerOutcome, 'correct'>, tMs: number | null): ScoredAnswer {
  return { outcome, tMs, speedPoints: 0, streakPoints: 0, points: 0, streak: 0 };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
