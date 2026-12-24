import type { Ruleset } from '@quizcrown/contracts';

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

/**
 * `near` (closest-number rounds, ADR-0037): answered but not the closest. It can still earn
 * points, and it resets the streak.
 */
export type AnswerOutcome = 'correct' | 'near' | 'wrong' | 'missed' | 'late';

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

export interface ClosestInput {
  revealedAt: number;
  endsAt: number;
  receivedAt: number | null;
  /** The player's number; ignored when `receivedAt` is null. */
  value: number;
  answer: number;
  /** The smallest distance of any accepted guess in the round (the closest players' distance). */
  bestDistance: number;
  streakBefore: number;
}

export interface ScoredGuess extends ScoredAnswer {
  /** How far the guess was from the answer; null for missed and late answers. */
  distance: number | null;
  /** The exact answer's bonus, already in `points`. */
  exactPoints: number;
}

/**
 * Scores one closest-number guess under `closest@v1` (ADR-0037). Compared on the server only:
 *
 *   d       = |value − answer|
 *   closest → base (every guess tied at the best distance), plus the exact bonus when d = 0;
 *             the streak continues
 *   other   → round(base × max(0, 1 − (d / max(|answer|, 1)) / zeroAt)), outcome `near`;
 *             the streak resets
 *
 * No speed bonus. `tMs` is kept, as for any answer.
 */
export function scoreClosest(ruleset: Readonly<Ruleset>, input: ClosestInput): ScoredGuess {
  const c = ruleset.closest;
  if (!c) throw new RangeError(`${ruleset.id}@v${String(ruleset.version)} has no closest rounds`);
  const { revealedAt, endsAt, receivedAt, value, answer, bestDistance, streakBefore } = input;
  const timeLimitMs = endsAt - revealedAt;
  if (!(timeLimitMs > 0)) throw new RangeError('endsAt must be after revealedAt');
  if (!Number.isInteger(streakBefore) || streakBefore < 0) {
    throw new RangeError('streakBefore must be a non-negative integer');
  }
  if (![value, answer, bestDistance].every(Number.isFinite) || bestDistance < 0) {
    throw new RangeError('value, answer and bestDistance must be finite numbers');
  }

  if (receivedAt === null) return { ...zero('missed', null), distance: null, exactPoints: 0 };
  if (receivedAt > endsAt + ruleset.scoring.acceptanceGraceMs) {
    return { ...zero('late', null), distance: null, exactPoints: 0 };
  }

  const tMs = clamp(receivedAt - revealedAt - ruleset.scoring.speedGraceMs, 0, timeLimitMs);
  const distance = Math.abs(value - answer);
  if (distance < bestDistance) throw new RangeError('A guess is closer than bestDistance');

  if (distance === bestDistance) {
    const streak = streakBefore + 1;
    const streakPoints = Math.min(
      ruleset.scoring.streakStep * (streak - 1),
      ruleset.scoring.streakCap,
    );
    const exactPoints = distance === 0 ? c.exactBonus : 0;
    return {
      outcome: 'correct',
      tMs,
      speedPoints: 0,
      streakPoints,
      points: c.basePoints + streakPoints + exactPoints,
      streak,
      distance,
      exactPoints,
    };
  }

  const off = distance / Math.max(Math.abs(answer), 1);
  const points = Math.round(c.basePoints * Math.max(0, 1 - off / (c.zeroAtPercent / 100)));
  return {
    outcome: 'near',
    tMs,
    speedPoints: 0,
    streakPoints: 0,
    points,
    streak: 0,
    distance,
    exactPoints: 0,
  };
}

function zero(
  outcome: Exclude<AnswerOutcome, 'correct' | 'near'>,
  tMs: number | null,
): ScoredAnswer {
  return { outcome, tMs, speedPoints: 0, streakPoints: 0, points: 0, streak: 0 };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
