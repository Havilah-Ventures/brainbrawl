import 'server-only';
import { randomBytes } from 'node:crypto';
import {
  AvatarId,
  type CommandResult,
  CreateCrewInput,
  CrewCode,
  CrewInput,
  JoinCrewInput,
  JoinFromRoomInput,
  MemberInput,
  normaliseCrewCodeInput,
  oldEnough,
  PreviewCrewInput,
  RejoinInput,
  RenameCrewInput,
  RenameMemberInput,
  SetDeadlineInput,
} from '@quizcrown/contracts';
import { viewCrown } from '@quizcrown/game-engine';
import { z } from 'zod';
import { tc } from '@/copy/crew';
import { serverEnv } from '@/env';
import { clockText } from '@/features/crew/time';
import { log } from '../log';
import { hashForDb, moveKeys } from '../move-crypto';
import { checkCrewName } from '../nickname/filter';
import type { Db } from '../supabase';
import { loadAccount } from './account';
import { badInput, badReply, checkName, type CommandContext, dbFailure, fail, ok } from './context';

// Crews (ADR-0033, design guide §20): starting and joining one, its home, its history, the owner's
// tools and the one-time rejoin link. The database checks membership and ownership again; the
// crown's rules are the engine's (crown@v1).

// ── What the screens get ──────────────────────────────────────────────────────

const DbAvatar = z.object({ kind: z.literal('preset'), presetId: AvatarId });
const avatarOf = (value: z.infer<typeof DbAvatar>) => value.presetId;

const DbMember = z.object({
  memberId: z.uuid(),
  nickname: z.string(),
  avatar: DbAvatar,
  former: z.boolean(),
  joinedAt: z.number(),
  gamesPlayed: z.number(),
  wins: z.number(),
  totalPoints: z.number(),
  crownsWon: z.number(),
  steals: z.number(),
  defences: z.number(),
  longestReignMs: z.number(),
});

const DbCrown = z.object({
  holder: z.uuid().nullable(),
  heldSince: z.number().nullable(),
  defendBy: z.number().nullable(),
  defences: z.number(),
  reignDays: z.number().nullable(),
});

export interface CrewPerson {
  /** The seat, where the screen needs it (the crew home); null in the list of crews. */
  memberId: string | null;
  nickname: string;
  avatar: AvatarId;
  isMe: boolean;
}

/** The crown as the crew screens show it (engine viewCrown, with the holder's name). */
export type CrownShown =
  | { kind: 'none' }
  | { kind: 'held'; holder: CrewPerson; reignMs: number; defences: number; msLeft: number }
  | { kind: 'upForGrabs'; holder: CrewPerson; reignMs: number; defences: number };

function shownCrown(
  crown: z.infer<typeof DbCrown>,
  now: number,
  holder: CrewPerson | null,
): CrownShown {
  const view = viewCrown(crown, now);
  if (view.kind === 'none' || holder === null) return { kind: 'none' };
  return view.kind === 'held'
    ? {
        kind: 'held',
        holder,
        reignMs: view.reignMs,
        defences: view.defences,
        msLeft: view.msLeft,
      }
    : { kind: 'upForGrabs', holder, reignMs: view.reignMs, defences: view.defences };
}

// ── Starting a crew (C2) ──────────────────────────────────────────────────────

export type StartCheck = 'ok' | 'signIn' | 'young';

/** Who may start a crew: a signed-in adult (ADR-0033, ADR-0036). */
export async function canStartCrew(db: Db, userId: string, thisYear: number): Promise<StartCheck> {
  const account = await loadAccount(db, userId);
  if (!account) return 'signIn';
  return oldEnough('crew', account.country, account.birthYear, thisYear) ? 'ok' : 'young';
}

export async function createCrew(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<{ crewId: string }>> {
  const input = CreateCrewInput.safeParse(raw);
  if (!input.success) return badInput('createCrew');
  const check = await canStartCrew(ctx.db, ctx.userId, new Date().getUTCFullYear());
  if (check === 'signIn') return fail('crew.error.account');
  if (check === 'young') return fail('crew.error.young');
  const name = checkCrewName(input.data.name);
  if (!name) return fail('name.rejected');
  const nickname = await checkName(ctx, input.data.nickname);
  if (!nickname.ok) return nickname;

  const { data, error } = await ctx.db.rpc('crew_create', {
    p_user_id: ctx.userId,
    p_name: name,
    p_deadline_days: input.data.deadlineDays,
    p_nickname: nickname.nickname,
    p_nickname_key: nickname.key,
    p_avatar: input.data.avatar,
    // Keep this group? (C3): the room's players are offered to join. Only its host may.
    ...(input.data.roomId ? { p_room_id: input.data.roomId } : {}),
  });
  if (error) return dbFailure('crew_create', error);
  const reply = z.object({ crewId: z.uuid() }).safeParse(data);
  return reply.success ? ok({ crewId: reply.data.crewId }) : badReply('crew_create');
}

// ── Joining (C4) ──────────────────────────────────────────────────────────────

export interface CrewPreview {
  crewId: string;
  name: string;
  members: number;
  holder: { nickname: string; avatar: AvatarId } | null;
  isMember: boolean;
}

const Preview = z
  .object({
    crewId: z.uuid(),
    name: z.string(),
    members: z.number(),
    holder: z.object({ nickname: z.string(), avatar: DbAvatar }).nullable(),
    isMember: z.boolean(),
  })
  .nullable();

/** What the Join screen shows before joining; a wrong code says so. */
export async function previewCrew(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<CrewPreview>> {
  const input = PreviewCrewInput.safeParse(raw);
  if (!input.success) return badInput('previewCrew');
  const code = CrewCode.safeParse(normaliseCrewCodeInput(input.data.code));
  if (!code.success) return fail('crew.join.wrong');
  const { data, error } = await ctx.db.rpc('crew_preview', {
    p_user_id: ctx.userId,
    p_code: code.data,
  });
  if (error) return dbFailure('crew_preview', error);
  const reply = Preview.safeParse(data);
  if (!reply.success) return badReply('crew_preview');
  if (reply.data === null) return fail('crew.join.wrong');
  const { holder, ...rest } = reply.data;
  return ok({
    ...rest,
    holder: holder ? { nickname: holder.nickname, avatar: avatarOf(holder.avatar) } : null,
  });
}

export async function joinCrew(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<{ crewId: string }>> {
  const input = JoinCrewInput.safeParse(raw);
  if (!input.success) return badInput('joinCrew');
  const code = CrewCode.safeParse(normaliseCrewCodeInput(input.data.code));
  if (!code.success) return fail('crew.join.wrong');
  const nickname = await checkName(ctx, input.data.nickname);
  if (!nickname.ok) return nickname;
  const { data, error } = await ctx.db.rpc('crew_join', {
    p_user_id: ctx.userId,
    p_code: code.data,
    // Joining by code: no room. The generated types can't say a SQL argument may be null.
    p_room_id: null as unknown as string,
    p_nickname: nickname.nickname,
    p_nickname_key: nickname.key,
    p_avatar: input.data.avatar,
  });
  if (error) return dbFailure('crew_join', error);
  const reply = z.object({ crewId: z.uuid() }).safeParse(data);
  return reply.success ? ok({ crewId: reply.data.crewId }) : badReply('crew_join');
}

/**
 * Join the crew made from a quick game's room (C3), from its results: under the name and avatar
 * played with. Only the room's players can; nobody is added without tapping on their own phone.
 */
export async function joinFromRoom(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<{ crewId: string }>> {
  const input = JoinFromRoomInput.safeParse(raw);
  if (!input.success) return badInput('joinFromRoom');
  const nickname = await checkName(ctx, input.data.nickname);
  if (!nickname.ok) return nickname;
  const { data, error } = await ctx.db.rpc('crew_join', {
    p_user_id: ctx.userId,
    // From the room: no code. The generated types can't say a SQL argument may be null.
    p_code: null as unknown as string,
    p_room_id: input.data.roomId,
    p_nickname: nickname.nickname,
    p_nickname_key: nickname.key,
    p_avatar: input.data.avatar,
  });
  if (error) return dbFailure('crew_join', error);
  const reply = z.object({ crewId: z.uuid() }).safeParse(data);
  return reply.success ? ok({ crewId: reply.data.crewId }) : badReply('crew_join');
}

// ── Your crews (Your progress, C1) ────────────────────────────────────────────

export interface CrewSummary {
  crewId: string;
  name: string;
  isOwner: boolean;
  crown: CrownShown;
}

const Listed = z.array(
  z.object({
    crewId: z.uuid(),
    name: z.string(),
    isOwner: z.boolean(),
    crown: DbCrown,
    holder: z.object({ nickname: z.string(), avatar: DbAvatar, isMe: z.boolean() }).nullable(),
    now: z.number(),
  }),
);

/** The caller's crews, most urgent crown first. Empty for anyone in none. */
/**
 * C1 · Home, for crew members: the most urgent crew (crew_list orders them: up for grabs first,
 * then the shortest clock), or null for a phone in no crew. Seeing the crown up for grabs is
 * recorded (ADR-0025).
 */
export async function crewBanner(
  ctx: CommandContext,
  _raw: unknown,
): Promise<CommandResult<CrewBanner | null>> {
  const [first] = await listCrews(ctx.db, ctx.userId);
  if (!first) return ok(null);
  if (first.crown.kind === 'upForGrabs') {
    await ctx.db.rpc('crew_track', { p_user_id: ctx.userId, p_type: 'crown_up_for_grabs_seen' });
  }
  return ok(bannerFor(first));
}

/**
 * C1's words, written here so Home carries no crew copy (its budget is 15 KB): who holds the
 * crown, and the clock in words, never a ring alone.
 */
export interface CrewBanner {
  crewId: string;
  title: string;
  sub: string | null;
  /** The holder's avatar, crowned while they hold it; none before the first crown. */
  avatar: AvatarId | null;
  crowned: boolean;
}

export function bannerFor(crew: CrewSummary): CrewBanner {
  const { crown, name, crewId } = crew;
  switch (crown.kind) {
    case 'held':
      return {
        crewId,
        avatar: crown.holder.avatar,
        crowned: true,
        ...(crown.holder.isMe
          ? { title: tc('crew.banner.you', { time: clockText(crown.msLeft) }), sub: name }
          : {
              title: tc('crew.banner.holds', { holder: crown.holder.nickname }),
              sub: tc('crew.banner.left', { time: clockText(crown.msLeft), crew: name }),
            }),
      };
    case 'upForGrabs':
      return {
        crewId,
        avatar: crown.holder.avatar,
        crowned: false,
        title: tc('crew.banner.grabs', { crew: name }),
        sub: null,
      };
    case 'none':
      return {
        crewId,
        avatar: null,
        crowned: false,
        title: tc('crew.banner.none', { crew: name }),
        sub: null,
      };
  }
}

export async function listCrews(db: Db, userId: string): Promise<CrewSummary[]> {
  const { data, error } = await db.rpc('crew_list', { p_user_id: userId });
  if (error) {
    log.error('crew.listFailed', { message: error.message });
    return [];
  }
  const parsed = Listed.safeParse(data);
  if (!parsed.success) {
    log.error('db.badReply', { fn: 'crew_list' });
    return [];
  }
  return parsed.data.map((crew) => ({
    crewId: crew.crewId,
    name: crew.name,
    isOwner: crew.isOwner,
    crown: shownCrown(
      crew.crown,
      crew.now,
      crew.holder
        ? {
            memberId: null,
            nickname: crew.holder.nickname,
            avatar: avatarOf(crew.holder.avatar),
            isMe: crew.holder.isMe,
          }
        : null,
    ),
  }));
}

// ── The crew home (C5) ────────────────────────────────────────────────────────

export interface CrewMemberShown extends CrewPerson {
  memberId: string;
  gamesPlayed: number;
  wins: number;
  totalPoints: number;
  crownsWon: number;
  steals: number;
  defences: number;
  longestReignMs: number;
}

export interface CrewHome {
  crewId: string;
  name: string;
  isOwner: boolean;
  inviteCode: string;
  deadlineDays: number;
  /** The database's clock when the crew was read: the only clock (ADR-0004). */
  now: number;
  /** Crown matches are on for this crew (the pilot, ADR-0033). */
  crownsOn: boolean;
  /** The crew's open crown room, to join rather than open another. */
  liveRoomCode: string | null;
  crown: CrownShown;
  members: CrewMemberShown[];
}

const Loaded = z.object({
  crewId: z.uuid(),
  name: z.string(),
  isOwner: z.boolean(),
  inviteCode: CrewCode,
  deadlineDays: z.number(),
  crownsOn: z.boolean(),
  liveRoomCode: z.string().nullable(),
  meId: z.uuid(),
  now: z.number(),
  crown: DbCrown,
  members: z.array(DbMember),
});

/** A crew as its members see it; null for anyone else, or a crew that is gone. */
export async function loadCrew(db: Db, userId: string, crewId: string): Promise<CrewHome | null> {
  if (!CrewInput.safeParse({ crewId }).success) return null;
  const { data, error } = await db.rpc('crew_load', { p_user_id: userId, p_crew_id: crewId });
  if (error) {
    if (error.message !== 'not_a_member') log.error('crew.loadFailed', { message: error.message });
    return null;
  }
  const parsed = Loaded.safeParse(data);
  if (!parsed.success) {
    log.error('db.badReply', { fn: 'crew_load' });
    return null;
  }
  const crew = parsed.data;
  const members = crew.members.map((m) => ({
    memberId: m.memberId,
    nickname: m.nickname,
    avatar: avatarOf(m.avatar),
    isMe: m.memberId === crew.meId,
    gamesPlayed: m.gamesPlayed,
    wins: m.wins,
    totalPoints: m.totalPoints,
    crownsWon: m.crownsWon,
    steals: m.steals,
    defences: m.defences,
    longestReignMs: m.longestReignMs,
  }));
  const holder = members.find((m) => m.memberId === crew.crown.holder) ?? null;
  return {
    crewId: crew.crewId,
    name: crew.name,
    isOwner: crew.isOwner,
    inviteCode: crew.inviteCode,
    deadlineDays: crew.deadlineDays,
    now: crew.now,
    crownsOn: crew.crownsOn,
    liveRoomCode: crew.liveRoomCode,
    crown: shownCrown(crew.crown, crew.now, holder),
    members,
  };
}

// ── Crown history (C10) ───────────────────────────────────────────────────────

const HistoryEntry = z.object({
  kind: z.enum(['claimed', 'stolen', 'defended']),
  upForGrabs: z.boolean(),
  settledAt: z.number(),
  winner: DbMember,
  previous: DbMember.nullable(),
});
export type HistoryEntry = z.infer<typeof HistoryEntry>;

export interface Reign {
  holder: { nickname: string; avatar: AvatarId; former: boolean };
  began: 'first' | 'stole' | 'grabs' | 'claimed';
  /** Whom it was stolen from, for "Stole it from Dad". */
  from: string | null;
  startedAt: number;
  /** When the next reign began; null while it lasts or when it ended without one. */
  endedAt: number | null;
  holding: boolean;
  defences: number;
  longest: boolean;
}

/**
 * Reigns from the settled matches, newest first: each claim or steal starts one; defences add to
 * it. The reign still running is the current holder's. A reign that ended when its holder left
 * runs to the next claim, the only end the history records. Pure, so it is tested on its own.
 */
export function reignsFrom(
  entries: readonly HistoryEntry[],
  holderId: string | null,
  now: number,
): Reign[] {
  const oldestFirst = [...entries].sort((a, b) => a.settledAt - b.settledAt);
  const reigns: (Reign & { memberId: string })[] = [];
  let firstSeen = false;
  for (const entry of oldestFirst) {
    if (entry.kind === 'defended') {
      const current = reigns.at(-1);
      if (current?.memberId === entry.winner.memberId) current.defences += 1;
      continue;
    }
    const previous = reigns.at(-1);
    if (previous?.endedAt === null) previous.endedAt = entry.settledAt;
    const began: Reign['began'] =
      entry.kind === 'stolen'
        ? 'stole'
        : entry.upForGrabs
          ? 'grabs'
          : firstSeen
            ? 'claimed'
            : 'first';
    firstSeen = true;
    reigns.push({
      memberId: entry.winner.memberId,
      holder: {
        nickname: entry.winner.nickname,
        avatar: avatarOf(entry.winner.avatar),
        former: entry.winner.former,
      },
      began,
      from: entry.kind === 'stolen' ? (entry.previous?.nickname ?? null) : null,
      startedAt: entry.settledAt,
      endedAt: null,
      holding: false,
      defences: 0,
      longest: false,
    });
  }
  const last = reigns.at(-1);
  if (last?.memberId === holderId) last.holding = true;
  const length = (r: Reign) => (r.endedAt ?? (r.holding ? now : r.startedAt)) - r.startedAt;
  const longest = reigns.reduce<Reign | null>(
    (best, r) => (best === null || length(r) > length(best) ? r : best),
    null,
  );
  if (longest && length(longest) > 0) longest.longest = true;
  return reigns.reverse().map(({ memberId: _memberId, ...reign }) => reign);
}

export async function crewHistory(db: Db, userId: string, crewId: string): Promise<Reign[] | null> {
  const crew = await loadCrewCrownHolder(db, userId, crewId);
  if (crew === null) return null;
  const { data, error } = await db.rpc('crew_history', { p_user_id: userId, p_crew_id: crewId });
  if (error) {
    log.error('crew.historyFailed', { message: error.message });
    return null;
  }
  const parsed = z.array(HistoryEntry).safeParse(data);
  if (!parsed.success) {
    log.error('db.badReply', { fn: 'crew_history' });
    return null;
  }
  return reignsFrom(parsed.data, crew.holder, crew.now);
}

async function loadCrewCrownHolder(
  db: Db,
  userId: string,
  crewId: string,
): Promise<{ holder: string | null; now: number } | null> {
  if (!CrewInput.safeParse({ crewId }).success) return null;
  const { data, error } = await db.rpc('crew_load', { p_user_id: userId, p_crew_id: crewId });
  if (error) return null;
  const parsed = Loaded.safeParse(data);
  return parsed.success ? { holder: parsed.data.crown.holder, now: parsed.data.now } : null;
}

// ── Leaving and the owner's tools (C6) ────────────────────────────────────────

async function run(
  fn: string,
  call: PromiseLike<{ error: Parameters<typeof dbFailure>[1] | null }>,
): Promise<CommandResult<null>> {
  const { error } = await call;
  return error ? dbFailure(fn, error) : ok(null);
}

export async function leaveCrew(ctx: CommandContext, raw: unknown): Promise<CommandResult<null>> {
  const input = CrewInput.safeParse(raw);
  if (!input.success) return badInput('leaveCrew');
  return run(
    'crew_leave',
    ctx.db.rpc('crew_leave', { p_user_id: ctx.userId, p_crew_id: input.data.crewId }),
  );
}

export async function renameCrew(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<{ name: string }>> {
  const input = RenameCrewInput.safeParse(raw);
  if (!input.success) return badInput('renameCrew');
  const name = checkCrewName(input.data.name);
  if (!name) return fail('name.rejected');
  const done = await run(
    'crew_rename',
    ctx.db.rpc('crew_rename', {
      p_user_id: ctx.userId,
      p_crew_id: input.data.crewId,
      p_name: name,
    }),
  );
  return done.ok ? ok({ name }) : done;
}

export async function setDeadline(ctx: CommandContext, raw: unknown): Promise<CommandResult<null>> {
  const input = SetDeadlineInput.safeParse(raw);
  if (!input.success) return badInput('setDeadline');
  return run(
    'crew_set_deadline',
    ctx.db.rpc('crew_set_deadline', {
      p_user_id: ctx.userId,
      p_crew_id: input.data.crewId,
      p_days: input.data.deadlineDays,
    }),
  );
}

export async function resetCode(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<{ inviteCode: string }>> {
  const input = CrewInput.safeParse(raw);
  if (!input.success) return badInput('resetCode');
  const { data, error } = await ctx.db.rpc('crew_reset_code', {
    p_user_id: ctx.userId,
    p_crew_id: input.data.crewId,
  });
  if (error) return dbFailure('crew_reset_code', error);
  const code = CrewCode.safeParse(data);
  return code.success ? ok({ inviteCode: code.data }) : badReply('crew_reset_code');
}

export async function deleteCrew(ctx: CommandContext, raw: unknown): Promise<CommandResult<null>> {
  const input = CrewInput.safeParse(raw);
  if (!input.success) return badInput('deleteCrew');
  return run(
    'crew_delete',
    ctx.db.rpc('crew_delete', { p_user_id: ctx.userId, p_crew_id: input.data.crewId }),
  );
}

export async function renameMember(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<{ nickname: string }>> {
  const input = RenameMemberInput.safeParse(raw);
  if (!input.success) return badInput('renameMember');
  const nickname = await checkName(ctx, input.data.nickname);
  if (!nickname.ok) return nickname;
  const done = await run(
    'crew_member_rename',
    ctx.db.rpc('crew_member_rename', {
      p_user_id: ctx.userId,
      p_crew_id: input.data.crewId,
      p_member_id: input.data.memberId,
      p_nickname: nickname.nickname,
      p_nickname_key: nickname.key,
    }),
  );
  return done.ok ? ok({ nickname: nickname.nickname }) : done;
}

export async function removeMember(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<null>> {
  const input = MemberInput.safeParse(raw);
  if (!input.success) return badInput('removeMember');
  return run(
    'crew_member_remove',
    ctx.db.rpc('crew_member_remove', {
      p_user_id: ctx.userId,
      p_crew_id: input.data.crewId,
      p_member_id: input.data.memberId,
    }),
  );
}

// ── The rejoin link ───────────────────────────────────────────────────────────

function rejoinHash(token: string): string | null {
  const key = serverEnv().MOVE_CODE_KEY;
  return key ? hashForDb(moveKeys(key), `crew-rejoin|${token}`) : null;
}

/**
 * A one-time link that puts a member back in their seat on a new phone, for 24 hours. The secret
 * travels after the # of the link, so it never reaches a server log; the database keeps its HMAC.
 */
export async function makeRejoinLink(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<{ token: string }>> {
  const input = MemberInput.safeParse(raw);
  if (!input.success) return badInput('makeRejoinLink');
  const token = randomBytes(24).toString('base64url');
  const hash = rejoinHash(token);
  if (!hash) {
    log.error('crew.rejoinKeyMissing', {});
    return fail('state.error.title');
  }
  const done = await run(
    'crew_rejoin_create',
    ctx.db.rpc('crew_rejoin_create', {
      p_user_id: ctx.userId,
      p_crew_id: input.data.crewId,
      p_member_id: input.data.memberId,
      p_token_hash: hash,
    }),
  );
  return done.ok ? ok({ token }) : done;
}

export async function redeemRejoin(
  ctx: CommandContext,
  raw: unknown,
): Promise<CommandResult<{ crewId: string }>> {
  const input = RejoinInput.safeParse(raw);
  if (!input.success) return fail('crew.rejoin.gone');
  const hash = rejoinHash(input.data.token);
  if (!hash) return fail('state.error.title');
  const { data, error } = await ctx.db.rpc('crew_rejoin_redeem', {
    p_user_id: ctx.userId,
    p_token_hash: hash,
  });
  if (error) return dbFailure('crew_rejoin_redeem', error);
  const reply = z.object({ crewId: z.uuid() }).safeParse(data);
  return reply.success ? ok({ crewId: reply.data.crewId }) : badReply('crew_rejoin_redeem');
}
