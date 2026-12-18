export interface RankInput {
  playerId: string;
  score: number;
  /** Sum of `t` over correct answers only: the tie-break, lower is better (ADR-0005). */
  correctTMs: number;
}

export interface Standing extends RankInput {
  /** 1-based. Players still tied after the tie-break share a rank (1, 1, 3). */
  rank: number;
}

/**
 * Orders players by score (highest first), then by total response time on correct answers
 * (lowest first). Players equal on both share a rank. Within a shared rank the order is by
 * player id, so the result never depends on input order.
 */
export function rankPlayers(players: readonly RankInput[]): Standing[] {
  const sorted = [...players].sort(
    (a, b) =>
      b.score - a.score ||
      a.correctTMs - b.correctTMs ||
      (a.playerId < b.playerId ? -1 : a.playerId > b.playerId ? 1 : 0),
  );

  const standings: Standing[] = [];
  sorted.forEach((player, index) => {
    const previous = standings[index - 1];
    const tied = previous?.score === player.score && previous.correctTMs === player.correctTMs;
    standings.push({ ...player, rank: tied ? previous.rank : index + 1 });
  });
  return standings;
}
