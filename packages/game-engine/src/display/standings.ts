// Pure helpers for the standings and results screens (ADR-0037, design guide §22 R6 and R10).

/** A row of the standings, as a phone has it from the snapshot. */
export interface StandingRow {
  id: string;
  score: number;
  /** 1 + the number of rows strictly ahead. */
  rank: number;
}

/**
 * The live crown (§22 R6): the one leader, or null when first place is shared or nobody has
 * scored. The crown only moves when someone passes the leader outright.
 */
export function leaderOf(rows: readonly StandingRow[]): string | null {
  const first = rows.filter((r) => r.rank === 1 && r.score > 0);
  return first.length === 1 ? (first[0]?.id ?? null) : null;
}

/** True when the leader has changed, for the one "{name} takes the lead" announcement. */
export function leadChanged(before: string | null, after: string | null): boolean {
  return after !== null && after !== before;
}

/** How close a row came to the place above it (§22 R10). */
export interface NearMiss {
  /** Points behind the next place up. */
  gap: number;
  /** That place: the rank a row would have taken. */
  place: number;
}

/**
 * "You were {gap} points from {place}. Rematch?": shown when the next place up is within
 * `maxGap` points (500 in the design: half a right answer). Never for first place, and null when
 * the row shares its place with the row above.
 */
export function nearMiss(
  rows: readonly StandingRow[],
  id: string,
  maxGap: number,
): NearMiss | null {
  const me = rows.find((r) => r.id === id);
  if (!me || me.rank === 1) return null;
  const above = rows.filter((r) => r.score > me.score);
  if (above.length === 0) return null;
  const next = Math.min(...above.map((r) => r.score));
  const gap = next - me.score;
  if (gap > maxGap) return null;
  const place = 1 + rows.filter((r) => r.score > next).length;
  return { gap, place };
}
