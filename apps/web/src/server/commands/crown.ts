import 'server-only';
import { AvatarId, type CommandResult, CrownMomentInput } from '@quizcrown/contracts';
import { canStartCrownMatch, crownV1, settleCrown, type CrownResult } from '@quizcrown/game-engine';
import { z } from 'zod';
import type { Json } from '../database.types';
import { log } from '../log';
import type { Db } from '../supabase';
import { badInput, badReply, dbFailure, ok, type CommandContext } from './context';

// The crown in the game (ADR-0033, design guide §20, C7 to C9). The rules are the engine's
// (crown@v1); the database stores the result under the crown's lock and refuses a stale one.

/** The crown ruleset new matches settle under. Published rulesets are never edited. */
export const CURRENT_CROWN = crownV1;

// ── Starting a crown match (C7) ───────────────────────────────────────────────

const Counts = z.object({
  crownsOn: z.boolean(),
  liveRoomCode: z.string().nullable(),
  startedToday: z.number(),
});

/**
 * Whether a member may open a crown room for a crew now: crowns on for the crew (the pilot), no
 * crown room already open, and fewer than crown@v1's matches today.
 */
export async function crownRoomCheck(
  db: Db,
  userId: string,
  crewId: string,
): Promise<'ok' | 'off' | 'live' | 'daily' | 'notMember'> {
  const { data, error } = await db.rpc('crown_match_counts', {
    p_user_id: userId,
    p_crew_id: crewId,
  });
  if (error) return 'notMember';
  const counts = Counts.safeParse(data);
  if (!counts.success) return 'notMember';
  if (!counts.data.crownsOn) return 'off';
  const check = canStartCrownMatch(
    CURRENT_CROWN,
    counts.data.liveRoomCode !== null,
    counts.data.startedToday,
  );
  return check;
}

/**
 * Whether the game about to start in a crown room plays for the crown. The room itself is the live
 * one, so only the day's limit matters: past it, a rematch plays as an ordinary game.
 */
export async function crownMatchStarts(db: Db, roomId: string): Promise<boolean> {
  const { data: room } = await db
    .from('rooms')
    .select('crew_id, crown_match')
    .eq('id', roomId)
    .maybeSingle();
  if (!room?.crown_match || !room.crew_id) return false;
  const { data: crew } = await db
    .from('crews')
    .select('crowns_on')
    .eq('id', room.crew_id)
    .maybeSingle();
  if (!crew?.crowns_on) return false;
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const { count } = await db
    .from('games')
    .select('id', { count: 'exact', head: true })
    .eq('crew_id', room.crew_id)
    .gte('started_at', dayStart.toISOString());
  return canStartCrownMatch(CURRENT_CROWN, false, count ?? 0) === 'ok';
}

// ── Settling (when the game ends, and the sweep) ──────────────────────────────

const MatchInput = z.object({
  gameId: z.uuid(),
  crewId: z.uuid(),
  settled: z.boolean(),
  crown: z.object({
    holder: z.uuid().nullable(),
    heldSince: z.number().nullable(),
    defendBy: z.number().nullable(),
    defences: z.number(),
    reignDays: z.number().nullable(),
  }),
  crownVersion: z.number(),
  deadlineDays: z.number(),
  match: z.object({
    questionCount: z.number(),
    finished: z.boolean(),
    startedAt: z.number(),
    finishedAt: z.number(),
    players: z.array(
      z.object({
        memberId: z.uuid().nullable(),
        firstRound: z.number(),
        rank: z.number().nullable(),
        score: z.number().nullable(),
        joinedCrewAt: z.number(),
      }),
    ),
  }),
});

/** A crown changed between reading it and writing the result: read again and rerun the engine. */
const ATTEMPTS = 3;

/**
 * Settles one finished (or abandoned) crown match with the engine: once only, whoever calls first.
 * Never throws: a failure is logged, and the sweep tries again later.
 */
export async function settleCrownMatch(db: Db, gameId: string): Promise<void> {
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    const { data, error } = await db.rpc('crown_match_input', { p_game_id: gameId });
    if (error) {
      log.error('crown.inputFailed', { message: error.message });
      return;
    }
    // Not a crown match, or not over yet.
    if (data === null) return;
    const input = MatchInput.safeParse(data);
    if (!input.success) {
      log.error('db.badReply', { fn: 'crown_match_input' });
      return;
    }
    if (input.data.settled) return;
    const { crown, match } = input.data;
    let result: CrownResult;
    try {
      result = settleCrown(
        CURRENT_CROWN,
        crown,
        {
          ...match,
          players: match.players.map((p) => ({
            memberId: p.memberId,
            firstRound: p.firstRound,
            rank: p.rank ?? Number.MAX_SAFE_INTEGER,
            score: p.score ?? 0,
            joinedCrewAt: p.joinedCrewAt,
          })),
        },
        input.data.deadlineDays,
      );
    } catch (thrown) {
      log.error('crown.settleFailed', {
        message: thrown instanceof Error ? thrown.message : 'unknown',
      });
      return;
    }
    const settled = await db.rpc('crown_settle', {
      p_game_id: gameId,
      p_crown_version: input.data.crownVersion,
      p_ruleset_version: CURRENT_CROWN.version,
      p_result: result as unknown as Json,
    });
    if (!settled.error) return;
    if (settled.error.message !== 'crown.stale') {
      log.error('crown.settleFailed', { message: settled.error.message });
      return;
    }
  }
  log.error('crown.settleFailed', { message: 'stale after retries' });
}

/**
 * Settles crown matches that ended without being settled: abandoned ones, and any whose settling
 * failed. Run when crew pages and crown moments load, so no scheduled job is needed.
 */
export async function settlePendingCrowns(db: Db): Promise<void> {
  const { data, error } = await db.rpc('crown_unsettled', { p_limit: 20 });
  if (error) {
    log.error('crown.sweepFailed', { message: error.message });
    return;
  }
  for (const gameId of z.array(z.uuid()).catch([]).parse(data)) {
    await settleCrownMatch(db, gameId);
  }
}

// ── The crown moment (C9) ─────────────────────────────────────────────────────

const MomentMember = z.object({
  memberId: z.uuid(),
  nickname: z.string(),
  avatar: z.object({ kind: z.literal('preset'), presetId: AvatarId }),
});
const Moment = z
  .object({
    kind: z.enum(['claimed', 'stolen', 'defended', 'absent', 'void']),
    voidReason: z.string().nullable(),
    upForGrabs: z.boolean(),
    margin: z.number().nullable(),
    endedReignMs: z.number().nullable(),
    defences: z.number().nullable(),
    winner: MomentMember.nullable(),
    previous: MomentMember.nullable(),
  })
  .nullable();

export interface CrownPerson {
  nickname: string;
  avatar: AvatarId;
}
export interface CrownMoment {
  kind: 'claimed' | 'stolen' | 'defended' | 'absent' | 'void';
  /** Why a void match didn't count: `members` is the one worth saying (C9). */
  voidReason: string | null;
  upForGrabs: boolean;
  margin: number | null;
  endedReignMs: number | null;
  defences: number;
  winner: CrownPerson | null;
  previous: CrownPerson | null;
}

/** Did the crown move? For every phone of the game, after the podium. Null until settled. */
export async function crownMoment(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<CrownMoment | null>> {
  const input = CrownMomentInput.safeParse(raw);
  if (!input.success) return badInput('crownMoment');
  // Settled when the last round closed; if that failed, settle it now.
  await settleCrownMatch(ctx.db, input.data.gameId);
  const { data, error } = await ctx.db.rpc('crown_moment', {
    p_user_id: ctx.userId,
    p_game_id: input.data.gameId,
  });
  if (error) return dbFailure('crown_moment', error);
  const moment = Moment.safeParse(data);
  if (!moment.success) return badReply('crown_moment');
  if (moment.data === null) return ok(null);
  const person = (m: z.infer<typeof MomentMember> | null) =>
    m ? { nickname: m.nickname, avatar: m.avatar.presetId } : null;
  return ok({
    kind: moment.data.kind,
    voidReason: moment.data.voidReason,
    upForGrabs: moment.data.upForGrabs,
    margin: moment.data.margin,
    endedReignMs: moment.data.endedReignMs,
    defences: moment.data.defences ?? 0,
    winner: person(moment.data.winner),
    previous: person(moment.data.previous),
  });
}
