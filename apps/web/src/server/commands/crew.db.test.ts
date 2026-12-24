// The crew commands against the local database (pnpm db:start), as the server actions run them
// (ADR-0033, design guide §20). Run by `pnpm db:test`.

import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import type { Avatar } from '@quizcrown/contracts';
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Database } from '../database.types';
import { createAccount } from './account';
import { createRoom } from './create-room';
import { answerSteal, crownMoment, loadSteal, shareSteal, stealPreview } from './crown';
import { startGame, submitAnswer } from './game';
import { joinRoom } from './join-room';
import type { CommandContext } from './context';
import {
  canStartCrew,
  createCrew,
  crewBanner,
  firstCrew,
  crewHistory,
  deleteCrew,
  joinCrew,
  joinFromRoom,
  leaveCrew,
  listCrews,
  loadCrew,
  makeRejoinLink,
  previewCrew,
  redeemRejoin,
  removeMember,
  renameCrew,
  renameMember,
  resetCode,
  setDeadline,
} from './crew';

const status = Object.fromEntries(
  execSync('pnpm exec supabase status -o env', {
    cwd: '../..',
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  })
    .split('\n')
    .map((line) => /^(\w+)="(.*)"$/.exec(line.trim()))
    .filter((m) => m !== null)
    .map((m) => [m[1], m[2]]),
) as Record<string, string>;
const db = createClient<Database>(status.API_URL ?? '', status.SECRET_KEY ?? '', {
  auth: { persistSession: false, autoRefreshToken: false },
});

beforeAll(() => {
  // The server's settings, as on a deployment: the rejoin link's HMAC key is read with the rest.
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', status.API_URL ?? '');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', status.PUBLISHABLE_KEY ?? '');
  vi.stubEnv('SUPABASE_SECRET_KEY', status.SECRET_KEY ?? '');
  vi.stubEnv('RATE_LIMIT_SECRET', 'a-rate-limit-secret-of-thirty-two-characters');
  vi.stubEnv('MOVE_CODE_KEY', 'a-test-key-of-at-least-thirty-two-characters');
});

const users: string[] = [];
afterAll(async () => {
  await db.from('rooms').delete().in('created_by', users);
  await db.from('crews').delete().in('owner_id', users);
  await Promise.all(users.map((id) => db.auth.admin.deleteUser(id)));
  vi.unstubAllEnvs();
});

async function player(): Promise<CommandContext> {
  const { data, error } = await db.auth.admin.createUser({
    email: `${randomUUID()}@test.invalid`,
    email_confirm: true,
  });
  if (error) throw error;
  users.push(data.user.id);
  return { db, userId: data.user.id, ipHash: randomUUID(), hash: (value) => `test:${value}` };
}

const thisYear = new Date().getUTCFullYear();
async function owner(birthYear = 1990): Promise<CommandContext> {
  const ctx = await player();
  const made = await createAccount(
    ctx,
    { displayName: 'Ada' },
    { purpose: 'crew', country: 'GB', birthYear },
  );
  if (!made.ok) throw new Error(made.error);
  return ctx;
}

const avatar = (presetId: string) => ({ kind: 'preset', presetId }) as Avatar;

async function crewOf(ctx: CommandContext, name = 'Sunday Quiz Club') {
  const made = await createCrew(ctx, {
    name,
    deadlineDays: 7,
    nickname: 'Ada',
    avatar: avatar('bolt'),
  });
  if (!made.ok) throw new Error(made.error);
  const crew = await loadCrew(db, ctx.userId, made.value.crewId);
  if (!crew) throw new Error('no crew');
  return crew;
}

describe('starting a crew', () => {
  it('needs an account, and an adult (ADR-0033, ADR-0036)', async () => {
    const guest = await player();
    expect(await canStartCrew(db, guest.userId, thisYear)).toBe('signIn');
    expect(
      await createCrew(guest, {
        name: 'Guests',
        deadlineDays: 7,
        nickname: 'Kit',
        avatar: avatar('pip'),
      }),
    ).toEqual({ ok: false, error: 'crew.error.account' });

    const teen = await player();
    const made = await createAccount(
      teen,
      { displayName: 'Kit' },
      { purpose: 'keep', country: 'GB', birthYear: thisYear - 15 },
    );
    expect(made.ok).toBe(true);
    expect(await canStartCrew(db, teen.userId, thisYear)).toBe('young');
    expect(
      await createCrew(teen, {
        name: 'Teen Crew',
        deadlineDays: 7,
        nickname: 'Kit',
        avatar: avatar('pip'),
      }),
    ).toEqual({ ok: false, error: 'crew.error.young' });
  });

  it("starts a crew with its owner's seat and an 8-character code, and no crown yet", async () => {
    const ada = await owner();
    expect(await canStartCrew(db, ada.userId, thisYear)).toBe('ok');
    const crew = await crewOf(ada, '  Sunday   Quiz Club ');
    expect(crew).toMatchObject({
      name: 'Sunday Quiz Club',
      isOwner: true,
      deadlineDays: 7,
      crown: { kind: 'none' },
    });
    expect(crew.inviteCode).toMatch(/^[2-9A-HJKMNPR-Z]{8}$/);
    expect(crew.members).toEqual([
      expect.objectContaining({ nickname: 'Ada', avatar: 'bolt', isMe: true, gamesPlayed: 0 }),
    ]);
    expect(await listCrews(db, ada.userId)).toEqual([
      { crewId: crew.crewId, name: 'Sunday Quiz Club', isOwner: true, crown: { kind: 'none' } },
    ]);
  });

  it('refuses a blocked or badly shaped crew name, and a blocked seat name', async () => {
    const ada = await owner();
    for (const name of ['Nazi Quiz Club', 'A', 'Crew <b>']) {
      expect(
        await createCrew(ada, { name, deadlineDays: 7, nickname: 'Ada', avatar: avatar('bolt') }),
      ).toEqual({ ok: false, error: 'name.rejected' });
    }
    expect(
      await createCrew(ada, {
        name: 'Fine Crew',
        deadlineDays: 7,
        nickname: 'Hitler',
        avatar: avatar('bolt'),
      }),
    ).toEqual({ ok: false, error: 'join.nickname.rejected' });
    expect(
      await createCrew(ada, {
        name: 'Fine Crew',
        deadlineDays: 30,
        nickname: 'Ada',
        avatar: avatar('bolt'),
      }),
    ).toEqual({ ok: false, error: 'state.error.title' });
  });
});

describe('joining a crew', () => {
  it('previews by code as typed, then joins as a guest with a unique name', async () => {
    const ada = await owner();
    const crew = await crewOf(ada);
    const ben = await player();
    const typed = `${crew.inviteCode.slice(0, 4).toLowerCase()}-${crew.inviteCode.slice(4)}`;
    expect(await previewCrew(ben, { code: typed })).toEqual({
      ok: true,
      value: {
        crewId: crew.crewId,
        name: crew.name,
        members: 1,
        holder: null,
        isMember: false,
      },
    });
    expect(await joinCrew(ben, { code: typed, nickname: 'ada', avatar: avatar('hoot') })).toEqual({
      ok: false,
      error: 'crew.join.nameTaken',
    });
    expect(await joinCrew(ben, { code: typed, nickname: 'Ben', avatar: avatar('hoot') })).toEqual({
      ok: true,
      value: { crewId: crew.crewId },
    });
    // Again: already a member, nothing changes.
    expect((await joinCrew(ben, { code: typed, nickname: 'Ben', avatar: avatar('hoot') })).ok).toBe(
      true,
    );
    expect((await previewCrew(ben, { code: crew.inviteCode })).ok && true).toBe(true);
    const seen = await loadCrew(db, ben.userId, crew.crewId);
    expect(seen?.isOwner).toBe(false);
    expect(seen?.members.map((m) => [m.nickname, m.isMe])).toEqual([
      ['Ada', false],
      ['Ben', true],
    ]);
  });

  it('says a wrong code plainly, and shows a crew only to its members', async () => {
    const ada = await owner();
    const crew = await crewOf(ada);
    const eve = await player();
    expect(await previewCrew(eve, { code: '23456789' })).toEqual({
      ok: false,
      error: 'crew.join.wrong',
    });
    expect(await previewCrew(eve, { code: 'nope' })).toEqual({
      ok: false,
      error: 'crew.join.wrong',
    });
    expect(await loadCrew(db, eve.userId, crew.crewId)).toBeNull();
    expect(await crewHistory(db, eve.userId, crew.crewId)).toBeNull();
    expect(await loadCrew(db, eve.userId, 'not-a-uuid')).toBeNull();
  });
});

describe('owner tools and leaving', () => {
  it('lets only the owner rename, set the deadline, reset the code and manage members', async () => {
    const ada = await owner();
    const crew = await crewOf(ada);
    const ben = await player();
    await joinCrew(ben, { code: crew.inviteCode, nickname: 'Ben', avatar: avatar('hoot') });
    const benSeat = (await loadCrew(db, ada.userId, crew.crewId))?.members.find(
      (m) => m.nickname === 'Ben',
    );
    if (!benSeat) throw new Error('no seat');

    // Not the owner: the screen is a step behind, and reloads.
    expect(await renameCrew(ben, { crewId: crew.crewId, name: 'Mine Now' })).toEqual({
      ok: false,
      error: 'stale',
    });
    expect(await renameCrew(ada, { crewId: crew.crewId, name: 'Friday Club' })).toEqual({
      ok: true,
      value: { name: 'Friday Club' },
    });
    expect(await setDeadline(ada, { crewId: crew.crewId, deadlineDays: 14 })).toEqual({
      ok: true,
      value: null,
    });
    const reset = await resetCode(ada, { crewId: crew.crewId });
    if (!reset.ok) throw new Error(reset.error);
    expect(reset.value.inviteCode).not.toBe(crew.inviteCode);
    expect((await previewCrew(ben, { code: crew.inviteCode })).ok).toBe(false);

    expect(
      await renameMember(ada, {
        crewId: crew.crewId,
        memberId: benSeat.memberId,
        nickname: 'Benji',
      }),
    ).toEqual({ ok: true, value: { nickname: 'Benji' } });
    const after = await loadCrew(db, ada.userId, crew.crewId);
    expect(after).toMatchObject({ name: 'Friday Club', deadlineDays: 14 });
    expect(after?.members.map((m) => m.nickname)).toEqual(['Ada', 'Benji']);

    expect(await removeMember(ada, { crewId: crew.crewId, memberId: benSeat.memberId })).toEqual({
      ok: true,
      value: null,
    });
    expect(await loadCrew(db, ben.userId, crew.crewId)).toBeNull();
  });

  it('lets members leave, never the owner; deleting takes the crew away', async () => {
    const ada = await owner();
    const crew = await crewOf(ada);
    const ben = await player();
    await joinCrew(ben, { code: crew.inviteCode, nickname: 'Ben', avatar: avatar('hoot') });
    expect(await leaveCrew(ada, { crewId: crew.crewId })).toEqual({ ok: false, error: 'stale' });
    expect(await leaveCrew(ben, { crewId: crew.crewId })).toEqual({ ok: true, value: null });
    expect(await listCrews(db, ben.userId)).toEqual([]);
    expect(await deleteCrew(ben, { crewId: crew.crewId })).toEqual({ ok: false, error: 'stale' });
    expect(await deleteCrew(ada, { crewId: crew.crewId })).toEqual({ ok: true, value: null });
    expect(await loadCrew(db, ada.userId, crew.crewId)).toBeNull();
  });

  it('moves a seat to a new phone with a one-time rejoin link', async () => {
    const ada = await owner();
    const crew = await crewOf(ada);
    const ben = await player();
    await joinCrew(ben, { code: crew.inviteCode, nickname: 'Ben', avatar: avatar('hoot') });
    const seat = (await loadCrew(db, ada.userId, crew.crewId))?.members.find(
      (m) => m.nickname === 'Ben',
    );
    if (!seat) throw new Error('no seat');

    expect((await makeRejoinLink(ben, { crewId: crew.crewId, memberId: seat.memberId })).ok).toBe(
      false,
    );
    const link = await makeRejoinLink(ada, { crewId: crew.crewId, memberId: seat.memberId });
    if (!link.ok) throw new Error(link.error);
    expect(link.value.token).toMatch(/^[A-Za-z0-9_-]{32}$/);

    const newPhone = await player();
    expect(await redeemRejoin(newPhone, { token: 'x'.repeat(32) })).toEqual({
      ok: false,
      error: 'crew.rejoin.gone',
    });
    expect(await redeemRejoin(newPhone, { token: link.value.token })).toEqual({
      ok: true,
      value: { crewId: crew.crewId },
    });
    const mine = await loadCrew(db, newPhone.userId, crew.crewId);
    expect(mine?.members.find((m) => m.isMe)).toMatchObject({
      memberId: seat.memberId,
      nickname: 'Ben',
    });
    expect(await loadCrew(db, ben.userId, crew.crewId)).toBeNull();
    // Once only.
    const another = await player();
    expect(await redeemRejoin(another, { token: link.value.token })).toEqual({
      ok: false,
      error: 'crew.rejoin.gone',
    });
  });
});

describe('crown history', () => {
  it('starts empty for a new crew', async () => {
    const ada = await owner();
    const crew = await crewOf(ada);
    expect(await crewHistory(db, ada.userId, crew.crewId)).toEqual([]);
  });
});

const settings = {
  categories: [
    'general',
    'science',
    'geography',
    'history',
    'music',
    'sports',
    'movies-tv',
    'fun-weird',
  ],
  difficulty: 'mixed',
  questionCount: 5,
  timeLimitMs: 20_000,
  familyFriendly: true,
} as const;

/** Moves a round in time, as if its question appeared `agoMs` ago. */
async function revealed(roundId: string, agoMs: number) {
  const at = Date.now() - agoMs;
  await db
    .from('rounds')
    .update({
      intro_at: new Date(at - 3000).toISOString(),
      revealed_at: new Date(at).toISOString(),
      ends_at: new Date(at + 20_000).toISOString(),
    })
    .eq('id', roundId)
    .throwOnError();
}

async function currentRound(gameId: string) {
  const { data } = await db
    .from('rounds')
    .select('id, option_order, questions(correct_index)')
    .eq('game_id', gameId)
    .eq('status', 'scheduled')
    .order('round_no')
    .limit(1)
    .single()
    .throwOnError();
  if (data.questions.correct_index === null) throw new Error('Four-answer rounds only');
  const correct = data.option_order.indexOf(data.questions.correct_index);
  return { id: data.id, correct, wrong: (correct + 1) % 4 };
}

describe('crown matches (ADR-0033, design guide §20 C7 to C9)', () => {
  it('opens one crown room per crew, plays for the crown, and settles it when the game ends', async () => {
    const ada = await owner();
    const crew = await crewOf(ada);
    const ben = await player();
    await joinCrew(ben, { code: crew.inviteCode, nickname: 'Ben', avatar: avatar('hoot') });
    const room = (ctx: CommandContext, nickname: string) =>
      createRoom(ctx, { settings, nickname, avatar: avatar('bolt'), crewId: crew.crewId });

    // Every crew has the crown (ADR-0042); turned off for one crew, it has no crown rooms.
    await db.from('crews').update({ crowns_on: false }).eq('id', crew.crewId).throwOnError();
    expect(await room(ada, 'Ada')).toEqual({ ok: false, error: 'crew.error.crownsOff' });
    await db.from('crews').update({ crowns_on: true }).eq('id', crew.crewId).throwOnError();
    expect(await room(await player(), 'Eve')).toEqual({ ok: false, error: 'stale' });

    const opened = await room(ada, 'Ada');
    if (!opened.ok) throw new Error(opened.error);
    expect(await room(ben, 'Ben')).toEqual({ ok: false, error: 'setup.crown.open' });

    await joinRoom(ben, { code: opened.value.code, nickname: 'Ben', avatar: avatar('hoot') });
    // A guest who isn't in the crew: may win the game, never the crown.
    const eve = await player();
    await joinRoom(eve, { code: opened.value.code, nickname: 'Eve', avatar: avatar('pip') });
    const started = await startGame(ada, { roomId: opened.value.roomId });
    if (!started.ok) throw new Error(started.error);
    const gameId = started.value.gameId;
    const { data: game } = await db
      .from('games')
      .select('crew_id')
      .eq('id', gameId)
      .single()
      .throwOnError();
    expect(game.crew_id).toBe(crew.crewId);

    // Not settled before the end.
    expect(await crownMoment(ben, { gameId })).toEqual({ ok: true, value: null });

    for (let no = 1; no <= settings.questionCount; no++) {
      const round = await currentRound(gameId);
      await revealed(round.id, 2000);
      await submitAnswer(eve, { roundId: round.id, choice: round.correct });
      await submitAnswer(ben, { roundId: round.id, choice: round.correct });
      await submitAnswer(ada, { roundId: round.id, choice: round.wrong });
    }

    // Eve won the game; Ben, the best crew member, claims the first crown.
    const moment = await crownMoment(ada, { gameId });
    expect(moment).toMatchObject({
      ok: true,
      value: {
        kind: 'claimed',
        upForGrabs: false,
        winner: { nickname: 'Ben', avatar: 'hoot' },
        previous: null,
      },
    });
    const home = await loadCrew(db, ada.userId, crew.crewId);
    expect(home?.crown).toMatchObject({ kind: 'held', holder: { nickname: 'Ben' }, defences: 0 });
    expect(home?.members.find((m) => m.nickname === 'Ben')).toMatchObject({
      crownsWon: 1,
      gamesPlayed: 1,
      wins: 1,
    });
    expect(await crewHistory(db, ben.userId, crew.crewId)).toEqual([
      expect.objectContaining({ began: 'first', holding: true }),
    ]);
    // Only the game's players see its moment.
    expect(await crownMoment(await player(), { gameId })).toEqual({ ok: false, error: 'stale' });

    // Home's plaque (ADR-0043): Ben's crew, Ben's name. Outside the crew, nothing.
    expect(await crewBanner(ben, null)).toEqual({
      ok: true,
      value: { crewId: crew.crewId, plaque: 'Ben' },
    });
    expect(await crewBanner(await player(), null)).toEqual({ ok: true, value: null });
    expect(await firstCrew(ben, null)).toEqual({ ok: true, value: crew.crewId });
    expect(await firstCrew(await player(), null)).toEqual({ ok: true, value: null });

    // Share it (C9): without names, then with them. Only the game's players can.
    expect(await shareSteal(await player(), { gameId, showNames: true })).toEqual({
      ok: false,
      error: 'stale',
    });
    const anon = await shareSteal(eve, { gameId, showNames: false });
    const named = await shareSteal(ada, { gameId, showNames: true });
    if (!anon.ok || !named.ok) throw new Error('No share');
    const shown = await loadSteal(db, anon.value.token);
    expect(shown).toMatchObject({ kind: 'claimed', winnerName: null, holderName: null });
    expect(shown?.question.options).toHaveLength(4);
    expect(shown?.question).not.toHaveProperty('correct_index');
    expect(await loadSteal(db, named.value.token)).toMatchObject({ winnerName: 'Ben' });
    expect(await stealPreview(db, named.value.token)).toEqual({ kind: 'claimed', winner: 'Ben' });
    expect(await loadSteal(db, 'A'.repeat(32))).toBeNull();
    expect(await loadSteal(db, 'not a token')).toBeNull();

    // The reader answers with no session; the answer key comes only then.
    const answered = await answerSteal(db, { token: anon.value.token, choice: 0 });
    if (!answered.ok) throw new Error(answered.error);
    expect(answered.value.right).toBe(answered.value.correctIndex === 0);
    expect(answered.value.explanation.length).toBeGreaterThan(0);
    expect(await answerSteal(db, { token: 'A'.repeat(32), choice: 0 })).toEqual({
      ok: false,
      error: 'stale',
    });
    // An expired share is old news.
    await db
      .from('crown_shares')
      .update({ expires_at: new Date(Date.now() - 1000).toISOString() })
      .eq('game_id', gameId)
      .throwOnError();
    expect(await loadSteal(db, anon.value.token)).toBeNull();

    // The rematch: Ada steals the crown from Ben, whose rematch then reads "Take it back".
    const rematch = await startGame(ada, { roomId: opened.value.roomId });
    if (!rematch.ok) throw new Error(rematch.error);
    for (let no = 1; no <= settings.questionCount; no++) {
      const round = await currentRound(rematch.value.gameId);
      await revealed(round.id, 2000);
      await submitAnswer(ada, { roundId: round.id, choice: round.correct });
      await submitAnswer(ben, { roundId: round.id, choice: round.wrong });
      await submitAnswer(eve, { roundId: round.id, choice: round.wrong });
    }
    const stolen = { gameId: rematch.value.gameId };
    expect(await crownMoment(eve, stolen)).toMatchObject({
      ok: true,
      value: {
        kind: 'stolen',
        winner: { nickname: 'Ada' },
        previous: { nickname: 'Ben' },
        previousIsMe: false,
      },
    });
    expect(await crownMoment(ben, stolen)).toMatchObject({
      ok: true,
      value: { kind: 'stolen', previousIsMe: true },
    });
  });
});

describe('Keep this group? (design guide §20, C3)', () => {
  it("offers a quick game's players the crew its host started, and adds only who taps", async () => {
    const ada = await owner();
    const opened = await createRoom(ada, { settings, nickname: 'Ada', avatar: avatar('bolt') });
    if (!opened.ok) throw new Error(opened.error);
    const ben = await player();
    await joinRoom(ben, { code: opened.value.code, nickname: 'Ben', avatar: avatar('hoot') });
    const outsider = await player();

    // Only the room's host can tie a crew to it.
    const stranger = await owner();
    expect(
      await createCrew(stranger, {
        name: 'Not yours',
        deadlineDays: 7,
        nickname: 'Sam',
        avatar: avatar('pip'),
        roomId: opened.value.roomId,
      }),
    ).toEqual({ ok: false, error: 'stale' });

    const made = await createCrew(ada, {
      name: 'Friday Club',
      deadlineDays: 7,
      nickname: 'Ada',
      avatar: avatar('bolt'),
      roomId: opened.value.roomId,
    });
    if (!made.ok) throw new Error(made.error);
    expect(
      await joinFromRoom(outsider, {
        roomId: opened.value.roomId,
        nickname: 'Out',
        avatar: avatar('pip'),
      }),
    ).toEqual({ ok: false, error: 'crew.join.wrong' });
    expect(
      await joinFromRoom(ben, {
        roomId: opened.value.roomId,
        nickname: 'Ben',
        avatar: avatar('hoot'),
      }),
    ).toEqual({ ok: true, value: { crewId: made.value.crewId } });
    const home = await loadCrew(db, ben.userId, made.value.crewId);
    expect(home?.members.map((m) => m.nickname).sort()).toEqual(['Ada', 'Ben']);
  });
});
