import type { Award, Moment, Pacing, Ruleset } from '@quizcrown/contracts';
import { computeAwards } from './awards';
import { pickMoment } from './moments';
import type { PlayerState } from './player-state';
import { rankPlayers } from './ranking';
import { scoreAnswer, type AnswerOutcome } from './scoring';

export interface RoundInput {
  roundNo: number;
  revealedAt: number;
  endsAt: number;
  timeLimitMs: number;
  /** The right answer's display slot (0–3), after the round's shuffle. */
  correctChoice: number;
}

export interface SubmittedAnswer {
  playerId: string;
  /** Display slot the player tapped (0–3). */
  choice: number;
  /** Database time the answer was accepted (epoch ms). */
  receivedAt: number;
}

/** One player's result in the round; `missed` for anyone in the round who didn't answer. */
export interface PlayerRoundResult {
  playerId: string;
  outcome: AnswerOutcome;
  tMs: number | null;
  speedPoints: number;
  streakPoints: number;
  points: number;
  streak: number;
}

export interface RoundOutcome {
  results: PlayerRoundResult[];
  /** Every game player, in input order, after this round. */
  players: PlayerState[];
  summary: {
    /** Accepted answers per display slot. */
    counts: [number, number, number, number];
    gotIt: number;
    moment: Moment | null;
  };
  next: { kind: 'round'; roundNo: number } | { kind: 'finish'; awards: Award[] };
  /** Offsets for the next round; the database adds them to its own now(). Null when the game ends. */
  schedule: { introDelayMs: number; introMs: number; timeLimitMs: number } | null;
}

/**
 * Scores one round and decides what happens next (docs/tech/05#engine-api). Pure: the same
 * input always gives the same outcome, so a close can be retried or replayed safely.
 */
export function closeRound(input: {
  ruleset: Readonly<Ruleset>;
  questionCount: number;
  round: RoundInput;
  /** Every game player, late joiners included. */
  players: readonly PlayerState[];
  answers: readonly SubmittedAnswer[];
  /**
   * Players expected to answer: in the round, active and connected (the database knows who is
   * connected). Defaults to everyone in the round. Used only for "Everyone got it!".
   */
  eligible?: readonly string[];
  /** The game's pace, stored when it started (ADR-0034). Defaults to the ruleset's. */
  pacing?: Readonly<Pacing>;
}): RoundOutcome {
  const { ruleset, questionCount, round, players, answers } = input;
  const pacing = input.pacing ?? ruleset.pacing;
  validate(input);

  const inRound = (p: PlayerState) => p.firstRoundNo <= round.roundNo;
  const answerOf = new Map(answers.map((a) => [a.playerId, a]));

  const results: PlayerRoundResult[] = [];
  const updated = players.map((p): PlayerState => {
    if (!inRound(p)) return { ...p };
    const answer = answerOf.get(p.playerId);
    const scored = scoreAnswer(ruleset, {
      revealedAt: round.revealedAt,
      endsAt: round.endsAt,
      receivedAt: answer?.receivedAt ?? null,
      correct: answer?.choice === round.correctChoice,
      streakBefore: p.streak,
    });
    results.push({ playerId: p.playerId, ...scored });
    const correct = scored.outcome === 'correct';
    return {
      ...p,
      score: p.score + scored.points,
      streak: scored.streak,
      bestStreak: Math.max(p.bestStreak, scored.streak),
      correctCount: p.correctCount + (correct ? 1 : 0),
      correctTMs: p.correctTMs + (correct ? Number(scored.tMs) : 0),
    };
  });

  const rankOf = new Map(rankPlayers(updated).map((s) => [s.playerId, s.rank]));
  const halftime = round.roundNo === Math.floor(questionCount / 2);
  const ranked = updated.map((p) => {
    const rank = rankOf.get(p.playerId) ?? p.rank; // every player is ranked; ?? only satisfies the type
    // Before a player's first round, their rank is a placeholder: no movement to show (B3).
    const prevRank = round.roundNo > p.firstRoundNo ? p.rank : null;
    return { ...p, rank, prevRank, halftimeRank: halftime ? rank : p.halftimeRank };
  });

  const counts: [number, number, number, number] = [0, 0, 0, 0];
  const outcomeOf = new Map(results.map((r) => [r.playerId, r.outcome]));
  for (const a of answers) {
    if (outcomeOf.get(a.playerId) !== 'late') counts[a.choice as 0 | 1 | 2 | 3] += 1;
  }
  const gotIt = results.filter((r) => r.outcome === 'correct').length;

  const eligible = input.eligible ?? players.filter(inRound).map((p) => p.playerId);
  const allCorrect = eligible.length > 0 && eligible.every((id) => outcomeOf.get(id) === 'correct');

  const last = round.roundNo === questionCount;
  return {
    results,
    players: ranked,
    summary: {
      counts,
      gotIt,
      moment: pickMoment(ruleset, { allCorrect, players: ranked.filter(inRound) }),
    },
    next: last
      ? { kind: 'finish', awards: computeAwards(ruleset, ranked) }
      : { kind: 'round', roundNo: round.roundNo + 1 },
    schedule: last
      ? null
      : {
          introDelayMs: pacing.revealMs + pacing.boardMs,
          introMs: pacing.introMs,
          timeLimitMs: round.timeLimitMs,
        },
  };
}

function validate(input: Parameters<typeof closeRound>[0]): void {
  const { questionCount, round, players, answers, eligible } = input;
  const fail = (message: string) => {
    throw new RangeError(message);
  };
  if (!Number.isInteger(round.roundNo) || round.roundNo < 1 || round.roundNo > questionCount) {
    fail('roundNo must be between 1 and questionCount');
  }
  if (round.endsAt - round.revealedAt !== round.timeLimitMs)
    fail('endsAt must be revealedAt + timeLimitMs');
  if (!isSlot(round.correctChoice)) fail('correctChoice must be 0–3');

  const ids = new Set(players.map((p) => p.playerId));
  if (ids.size !== players.length) fail('Duplicate player');
  const inRound = new Set(
    players.filter((p) => p.firstRoundNo <= round.roundNo).map((p) => p.playerId),
  );

  const answered = new Set<string>();
  for (const a of answers) {
    if (!inRound.has(a.playerId))
      fail(`${a.playerId} isn't playing round ${String(round.roundNo)}`);
    if (answered.has(a.playerId)) fail(`${a.playerId} answered twice`);
    if (!isSlot(a.choice)) fail('choice must be 0–3');
    answered.add(a.playerId);
  }
  for (const id of eligible ?? []) {
    if (!inRound.has(id)) fail(`${id} isn't playing round ${String(round.roundNo)}`);
  }
}

const isSlot = (n: number) => Number.isInteger(n) && n >= 0 && n <= 3;
