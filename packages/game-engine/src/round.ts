import type { Award, Moment, Pacing, Ruleset } from '@quizcrown/contracts';
import { computeAwards } from './awards';
import { pickMoment } from './moments';
import type { PlayerState } from './player-state';
import { rankPlayers } from './ranking';
import {
  scoreAnswer,
  scoreClosest,
  type AnswerOutcome,
  type ScoredAnswer,
  type ScoredGuess,
} from './scoring';

export interface RoundInput {
  roundNo: number;
  revealedAt: number;
  endsAt: number;
  timeLimitMs: number;
  /** A choice round: the right answer's display slot, after the round's shuffle. */
  correctChoice?: number;
  /** Answers in a choice round: 4, or 2 for true or false (ADR-0037). Defaults to 4. */
  optionCount?: 2 | 4;
  /** A closest-number round (ADR-0037): the answer. Exactly one of this and `correctChoice`. */
  answer?: number;
  /** Double points and the Crown Round (ADR-0037): every point in the round is multiplied. */
  multiplier?: number;
}

export interface SubmittedAnswer {
  playerId: string;
  /** A choice round: the display slot the player tapped. */
  choice?: number;
  /** A closest-number round: the number the player locked in. */
  value?: number;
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
  /** Present when the round's points were multiplied (ADR-0037). */
  multiplier?: number;
  /** Closest-number rounds only: how far the guess was, and the exact bonus in `points`. */
  distance?: number | null;
  exactPoints?: number;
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
  /**
   * The next round's time limit, when it differs from this one's: a picture question gets extra
   * seconds and a sound question its clip's length (ADR-0037, `timeLimitFor`).
   */
  nextTimeLimitMs?: number;
}): RoundOutcome {
  const { ruleset, questionCount, round, players, answers } = input;
  const pacing = input.pacing ?? ruleset.pacing;
  validate(input);

  const inRound = (p: PlayerState) => p.firstRoundNo <= round.roundNo;
  const answerOf = new Map(answers.map((a) => [a.playerId, a]));
  const multiplier = round.multiplier ?? 1;
  // `classic@v3` tracks the measures of its new awards; older rulesets return exactly what they
  // always did, so their games replay unchanged (ADR-0005).
  const tracks = ruleset.awards.minAwards !== undefined;
  const lastAccepted = round.endsAt + ruleset.scoring.acceptanceGraceMs;

  // The closest guess decides a closest-number round. Late answers don't count (ADR-0037).
  const bestDistance =
    round.answer === undefined
      ? 0
      : Math.min(
          Infinity,
          ...answers
            .filter((a) => a.receivedAt <= lastAccepted)
            .map((a) => Math.abs(Number(a.value) - Number(round.answer))),
        );

  const results: PlayerRoundResult[] = [];
  for (const p of players) {
    if (!inRound(p)) continue;
    const answer = answerOf.get(p.playerId);
    const base = {
      revealedAt: round.revealedAt,
      endsAt: round.endsAt,
      receivedAt: answer?.receivedAt ?? null,
      streakBefore: p.streak,
    };
    const guess: ScoredGuess | null =
      round.answer === undefined
        ? null
        : scoreClosest(ruleset, {
            ...base,
            value: answer?.value ?? 0,
            answer: round.answer,
            bestDistance: Number.isFinite(bestDistance) ? bestDistance : 0,
          });
    const scored: ScoredAnswer =
      guess ?? scoreAnswer(ruleset, { ...base, correct: answer?.choice === round.correctChoice });
    results.push({
      playerId: p.playerId,
      outcome: scored.outcome,
      tMs: scored.tMs,
      speedPoints: scored.speedPoints * multiplier,
      streakPoints: scored.streakPoints * multiplier,
      points: scored.points * multiplier,
      streak: scored.streak,
      ...(multiplier === 1 ? {} : { multiplier }),
      ...(guess ? { distance: guess.distance, exactPoints: guess.exactPoints * multiplier } : {}),
    });
  }
  const resultOf = new Map(results.map((r) => [r.playerId, r]));
  const gotIt = results.filter((r) => r.outcome === 'correct').length;

  // Bold Guess: a choice round most of the room got wrong, with enough players in it.
  const bold =
    tracks &&
    round.answer === undefined &&
    results.length >= (ruleset.awards.boldMinPlayers ?? Infinity) &&
    gotIt * 2 < results.length;
  const halftime = round.roundNo === Math.floor(questionCount / 2);

  const updated = players.map((p): PlayerState => {
    const result = resultOf.get(p.playerId);
    if (!result) return { ...p };
    const correct = result.outcome === 'correct';
    const next: PlayerState = {
      ...p,
      score: p.score + result.points,
      streak: result.streak,
      bestStreak: Math.max(p.bestStreak, result.streak),
      correctCount: p.correctCount + (correct ? 1 : 0),
      correctTMs: p.correctTMs + (correct ? Number(result.tMs) : 0),
    };
    if (!tracks) return next;

    const answered = result.outcome !== 'missed' && result.outcome !== 'late';
    const fastest = p.fastestTMs ?? null;
    // Lightning times taps: a closest-number answer is typed, so it isn't a fair race.
    const faster =
      correct && round.answer === undefined && (fastest === null || Number(result.tMs) < fastest);
    return {
      ...next,
      answeredCount: (p.answeredCount ?? 0) + (answered ? 1 : 0),
      halftimeScore: halftime ? next.score : (p.halftimeScore ?? null),
      fastestTMs: faster ? Number(result.tMs) : fastest,
      fastestRoundNo: faster ? round.roundNo : (p.fastestRoundNo ?? null),
      boldCount: (p.boldCount ?? 0) + (bold && correct ? 1 : 0),
    };
  });

  const rankOf = new Map(rankPlayers(updated).map((s) => [s.playerId, s.rank]));
  const ranked = updated.map((p) => {
    const rank = rankOf.get(p.playerId) ?? p.rank; // every player is ranked; ?? only satisfies the type
    // Before a player's first round, their rank is a placeholder: no movement to show (B3).
    const prevRank = round.roundNo > p.firstRoundNo ? p.rank : null;
    return { ...p, rank, prevRank, halftimeRank: halftime ? rank : p.halftimeRank };
  });

  // Accepted answers per slot. A closest-number round has no slots: its counts stay at 0.
  const counts: [number, number, number, number] = [0, 0, 0, 0];
  const outcomeOf = new Map(results.map((r) => [r.playerId, r.outcome]));
  for (const a of answers) {
    if (a.choice !== undefined && outcomeOf.get(a.playerId) !== 'late') {
      counts[a.choice as 0 | 1 | 2 | 3] += 1;
    }
  }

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
      ? { kind: 'finish', awards: computeAwards(ruleset, ranked, questionCount) }
      : { kind: 'round', roundNo: round.roundNo + 1 },
    schedule: last
      ? null
      : {
          introDelayMs: pacing.revealMs + pacing.boardMs,
          introMs: pacing.introMs,
          timeLimitMs: input.nextTimeLimitMs ?? round.timeLimitMs,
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
  const numberRound = round.answer !== undefined;
  if (numberRound === (round.correctChoice !== undefined)) {
    fail('A round has either correctChoice or answer');
  }
  const options = round.optionCount ?? 4;
  // Checked at runtime too: the server's input isn't typed.
  if (![2, 4].includes(options)) fail('optionCount must be 2 or 4');
  if (numberRound && !Number.isFinite(round.answer)) fail('answer must be a finite number');
  if (!numberRound && !isSlot(round.correctChoice, options)) {
    fail(`correctChoice must be 0–${String(options - 1)}`);
  }
  const multiplier = round.multiplier ?? 1;
  if (!Number.isInteger(multiplier) || multiplier < 1)
    fail('multiplier must be a whole number ≥ 1');
  if (input.nextTimeLimitMs !== undefined && !(input.nextTimeLimitMs > 0)) {
    fail('nextTimeLimitMs must be positive');
  }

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
    if (numberRound) {
      if (a.choice !== undefined || !Number.isFinite(a.value)) fail('A guess needs a finite value');
    } else if (a.value !== undefined || !isSlot(a.choice, options)) {
      fail(`choice must be 0–${String(options - 1)}`);
    }
    answered.add(a.playerId);
  }
  for (const id of eligible ?? []) {
    if (!inRound.has(id)) fail(`${id} isn't playing round ${String(round.roundNo)}`);
  }
}

const isSlot = (n: number | undefined, options = 4): n is number =>
  n !== undefined && Number.isInteger(n) && n >= 0 && n < options;
