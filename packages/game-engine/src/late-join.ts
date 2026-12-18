/**
 * The round a late joiner starts from: the first whose intro hasn't started (docs/tech/05#who-plays-a-round),
 * so nobody lands inside a running timer. `null` once the last round's intro has started: the
 * player waits for the rematch. Rounds not yet scheduled have `introAt: null`.
 */
export function firstEligibleRound(
  rounds: readonly { roundNo: number; introAt: number | null }[],
  now: number,
): number | null {
  const next = [...rounds]
    .sort((a, b) => a.roundNo - b.roundNo)
    .find((r) => r.introAt === null || r.introAt > now);
  return next?.roundNo ?? null;
}
