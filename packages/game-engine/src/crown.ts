import type {
  CrownResultKind,
  CrownRuleset,
  CrownState,
  CrownVoidReason,
} from '@quizcrown/contracts';
import { compareIds } from './compare';

// The traveling crown, `crown@v1` (ADR-0033). Pure: the crown, the match and every instant are
// passed in. The server runs `settleCrown` when a crown match finishes and stores what it returns.

const DAY_MS = 86_400_000;

/** A crew with no crown yet, or whose holder left. */
export function vacantCrown(): CrownState {
  return { holder: null, heldSince: null, defendBy: null, defences: 0, reignDays: null };
}

/** One player of a finished crown match, members and guests alike. */
export interface CrownPlayer {
  /** The crew member playing, or null for a guest who isn't in the crew. */
  memberId: string | null;
  /** The round they played from: 1 for everyone present at the first question. */
  firstRound: number;
  /** Their place in the whole game, from `rankPlayers` (ADR-0005 tie-break included). */
  rank: number;
  score: number;
  /** When they joined the crew: the last tie-break, earliest first. Ignored for guests. */
  joinedCrewAt: number;
}

export interface CrownMatch {
  questionCount: number;
  /** The game reached its end normally, rather than being abandoned. */
  finished: boolean;
  startedAt: number;
  finishedAt: number;
  players: readonly CrownPlayer[];
}

export interface CrownResult {
  kind: CrownResultKind;
  /** Set when `kind` is `void`. */
  voidReason: CrownVoidReason | null;
  /** The crown after the match: unchanged when absent or void. */
  state: CrownState;
  /** Who holds the crown after a claim, steal or defence. */
  winner: string | null;
  /** Who held it before, when it changed hands. */
  previousHolder: string | null;
  /** The crown was up for grabs when the match started. */
  upForGrabs: boolean;
  /** Points between the winner and the next eligible member (a steal: the old holder). */
  margin: number | null;
  /** How long the reign that just ended lasted, when the crown changed hands. */
  endedReignMs: number | null;
}

/** Up for grabs once the defence deadline has passed. Never stored (ADR-0033). */
export function isUpForGrabs(state: Readonly<CrownState>, at: number): boolean {
  return state.holder !== null && state.defendBy !== null && at > state.defendBy;
}

/**
 * Decides what a finished crown match does to the crew's crown (ADR-0033, `crown@v1`).
 *
 * - Only members present from the first question are eligible; guests and late joiners can top the
 *   game but never take the crown.
 * - Void: fewer questions or eligible members than the rules ask, an unfinished game, or no
 *   eligible member scoring above zero. Nothing moves.
 * - No holder: the top eligible member claims it.
 * - Holder playing: anyone strictly ahead of them steals it; otherwise (a tie included) it's
 *   defended. This holds whether or not the crown was up for grabs.
 * - Holder absent: nothing moves before the deadline; once it's up for grabs, the top eligible
 *   member claims it. A match that starts by the deadline counts as before it.
 *
 * `deadlineDays` is the crew's current choice, used for a reign that starts now; a defence keeps
 * the reign's own deadline.
 */
export function settleCrown(
  rules: Readonly<CrownRuleset>,
  state: Readonly<CrownState>,
  match: Readonly<CrownMatch>,
  deadlineDays: number,
): CrownResult {
  if (!rules.deadlineDays.includes(deadlineDays)) {
    throw new RangeError(
      `${String(deadlineDays)} days is not a defence deadline in crown@v${String(rules.version)}`,
    );
  }
  if (match.finishedAt < match.startedAt) {
    throw new RangeError('A crown match cannot finish before it starts');
  }

  const eligible = match.players
    .filter(
      (p): p is CrownPlayer & { memberId: string } => p.memberId !== null && p.firstRound === 1,
    )
    .sort(
      (a, b) =>
        a.rank - b.rank || a.joinedCrewAt - b.joinedCrewAt || compareIds(a.memberId, b.memberId),
    );
  if (new Set(eligible.map((p) => p.memberId)).size !== eligible.length) {
    throw new RangeError('A member appears twice in one crown match');
  }

  const upForGrabs = isUpForGrabs(state, match.startedAt);
  const unchanged = (kind: 'absent' | 'void', voidReason: CrownVoidReason | null): CrownResult => ({
    kind,
    voidReason,
    state: { ...state },
    winner: null,
    previousHolder: null,
    upForGrabs,
    margin: null,
    endedReignMs: null,
  });

  const reason = voidReasonFor(rules, match, eligible);
  if (reason !== null) return unchanged('void', reason);

  const [top, second] = eligible as [CrownPlayer & { memberId: string }, CrownPlayer];
  const holding =
    state.holder === null ? undefined : eligible.find((p) => p.memberId === state.holder);
  const newReign = (kind: 'claimed' | 'stolen', margin: number): CrownResult => ({
    kind,
    voidReason: null,
    state: {
      holder: top.memberId,
      heldSince: match.finishedAt,
      defendBy: match.finishedAt + deadlineDays * DAY_MS,
      defences: 0,
      reignDays: deadlineDays,
    },
    winner: top.memberId,
    previousHolder: state.holder,
    upForGrabs,
    margin,
    endedReignMs: state.heldSince === null ? null : match.finishedAt - state.heldSince,
  });

  if (state.holder === null) return newReign('claimed', top.score - second.score);

  if (holding === undefined) {
    return upForGrabs ? newReign('claimed', top.score - second.score) : unchanged('absent', null);
  }

  if (top.rank < holding.rank) return newReign('stolen', top.score - holding.score);

  // Defended: nobody finished ahead of the holder. The margin is over the best challenger.
  const challenger = eligible.find((p) => p.memberId !== holding.memberId) as CrownPlayer;
  const reignDays = state.reignDays ?? deadlineDays;
  return {
    kind: 'defended',
    voidReason: null,
    state: {
      holder: holding.memberId,
      heldSince: state.heldSince ?? match.finishedAt,
      defendBy: match.finishedAt + reignDays * DAY_MS,
      defences: state.defences + 1,
      reignDays,
    },
    winner: holding.memberId,
    previousHolder: null,
    upForGrabs,
    margin: holding.score - challenger.score,
    endedReignMs: null,
  };
}

function voidReasonFor(
  rules: Readonly<CrownRuleset>,
  match: Readonly<CrownMatch>,
  eligible: readonly CrownPlayer[],
): CrownVoidReason | null {
  if (!match.finished) return 'unfinished';
  if (match.questionCount < rules.minQuestions) return 'questions';
  if (eligible.length < rules.minEligible) return 'members';
  if (Math.max(...eligible.map((p) => p.score)) <= 0) return 'noScore';
  return null;
}

/** The crown after a member leaves or is removed: vacant at once if they held it. */
export function crownAfterLeaving(state: Readonly<CrownState>, memberId: string): CrownState {
  return state.holder === memberId ? vacantCrown() : { ...state };
}

export type CrownMatchCheck = 'ok' | 'live' | 'daily';

/**
 * Whether a crew can start another crown match: one live at a time, and at most
 * `matchesPerDay` started in a day (ADR-0033). The server counts both.
 */
export function canStartCrownMatch(
  rules: Readonly<CrownRuleset>,
  hasLiveMatch: boolean,
  startedToday: number,
): CrownMatchCheck {
  if (hasLiveMatch) return 'live';
  if (startedToday >= rules.matchesPerDay) return 'daily';
  return 'ok';
}

export type CrownView =
  | { kind: 'none' }
  | { kind: 'held'; holder: string; reignMs: number; defences: number; msLeft: number }
  | { kind: 'upForGrabs'; holder: string; reignMs: number; defences: number };

/** The crown as the crew home and Home's banner show it at `now` (design guide §20). */
export function viewCrown(state: Readonly<CrownState>, now: number): CrownView {
  if (state.holder === null || state.heldSince === null || state.defendBy === null) {
    return { kind: 'none' };
  }
  const base = {
    holder: state.holder,
    reignMs: Math.max(0, now - state.heldSince),
    defences: state.defences,
  };
  return isUpForGrabs(state, now)
    ? { kind: 'upForGrabs', ...base }
    : { kind: 'held', ...base, msLeft: state.defendBy - now };
}
