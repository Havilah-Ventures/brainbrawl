/** One player's running totals in one game: what `game_players` stores (docs/tech/04). */
export interface PlayerState {
  playerId: string;
  /** The first round this player plays: 1, or later for a late joiner. */
  firstRoundNo: number;
  score: number;
  /** Consecutive correct answers up to the last closed round. */
  streak: number;
  bestStreak: number;
  correctCount: number;
  /** Sum of `t` over correct answers: the ranking tie-break and the Speed Demon measure. */
  correctTMs: number;
  /** Rank after the last closed round (everyone starts tied at 1). */
  rank: number;
  /** Rank before the last closed round; null until a round has closed for this player. */
  prevRank: number | null;
  /** Rank after round ⌊n/2⌋, for Comeback; null until then, or for a later joiner. */
  halftimeRank: number | null;
  // The award measures of `classic@v3` (ADR-0037). Absent in games stored before it, and read as
  // their starting values, so older games score exactly as they did.
  /** Rounds answered in time. Steady Hand: every round the player was in. */
  answeredCount?: number;
  /** Score after round ⌊n/2⌋, for Late Bloomer; null until then, or for a later joiner. */
  halftimeScore?: number | null;
  /** The fastest correct answer's `t` and its round, for Lightning; null until there is one. */
  fastestTMs?: number | null;
  fastestRoundNo?: number | null;
  /** Correct answers on questions most of the room got wrong, for Bold Guess. */
  boldCount?: number;
}

/** A player at the start of a game. */
export function newPlayerState(playerId: string, firstRoundNo = 1, rank = 1): PlayerState {
  return {
    playerId,
    firstRoundNo,
    score: 0,
    streak: 0,
    bestStreak: 0,
    correctCount: 0,
    correctTMs: 0,
    rank,
    prevRank: null,
    halftimeRank: null,
    answeredCount: 0,
    halftimeScore: null,
    fastestTMs: null,
    fastestRoundNo: null,
    boldCount: 0,
  };
}

/**
 * A late joiner, ranked among the players already in the game. With 0 points and no correct
 * answers they tie with anyone else on 0 or come last, so no one else's rank changes.
 */
export function latePlayerState(
  players: readonly PlayerState[],
  playerId: string,
  firstRoundNo: number,
): PlayerState {
  if (players.some((p) => p.playerId === playerId)) {
    throw new RangeError(`${playerId} is already in the game`);
  }
  const ahead = players.filter((p) => p.score > 0 || p.correctTMs > 0).length;
  return newPlayerState(playerId, firstRoundNo, ahead + 1);
}
