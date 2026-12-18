// The room commands against the local database (pnpm db:start), as the server actions run
// them: service-role client, user id from the session, hashed IP. Run by `pnpm db:test`.

import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { GameSettings, type Avatar } from '@brainbrawl/contracts';
import { getRuleset, planGame, type CandidateQuestion } from '@brainbrawl/game-engine';
import { createClient } from '@supabase/supabase-js';
import { afterAll, describe, expect, it } from 'vitest';
import type { Database, Json } from '../database.types';
import type { CommandContext } from './context';
import { createRoom } from './create-room';
import { joinRoom } from './join-room';
import { checkHost, leaveRoom, removePlayer, updateSettings } from './lobby';
import { peekRoom } from './peek-room';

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

const users: string[] = [];
afterAll(async () => {
  await db.from('rooms').delete().in('created_by', users);
  await Promise.all(users.map((id) => db.auth.admin.deleteUser(id)));
});

/** A signed-in player, as the server action would see them. */
async function player(): Promise<CommandContext> {
  const { data, error } = await db.auth.admin.createUser({
    email: `${randomUUID()}@test.invalid`,
    email_confirm: true,
  });
  if (error) throw error;
  users.push(data.user.id);
  return { db, userId: data.user.id, ipHash: randomUUID() };
}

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
const brawler = (presetId: string) => ({ kind: 'preset', presetId }) as Avatar;
const BRAWLERS = ['bolt', 'hoot', 'pip', 'ember'] as const;

async function hostRoom(nickname = 'Ada') {
  const host = await player();
  const created = await createRoom(host, { settings, nickname, avatar: brawler(BRAWLERS[0]) });
  if (!created.ok) throw new Error(created.error);
  return { host, ...created.value };
}

describe('createRoom', () => {
  it('opens a room with its creator as host', async () => {
    const { code, roomId, playerId } = await hostRoom();
    expect(code).toMatch(/^[2-9A-HJKMNPR-Z]{6}$/);
    const { data } = await db
      .from('rooms')
      .select('host_player_id, status')
      .eq('id', roomId)
      .single();
    expect(data).toEqual({ host_player_id: playerId, status: 'lobby' });
  });

  it('refuses settings the ruleset does not offer', async () => {
    expect(
      await createRoom(await player(), {
        settings: { ...settings, questionCount: 7 },
        nickname: 'Ada',
        avatar: brawler('bolt'),
      }),
    ).toEqual({
      ok: false,
      error: 'state.error.title',
    });
  });

  it('refuses a blocked name with one neutral message', async () => {
    expect(
      await createRoom(await player(), { settings, nickname: 'Admin', avatar: brawler('bolt') }),
    ).toEqual({
      ok: false,
      error: 'join.nickname.rejected',
    });
  });

  it('limits rooms per user to 5 an hour', async () => {
    const host = await player();
    const results = [];
    for (let i = 0; i < 6; i++)
      results.push(
        (await createRoom(host, { settings, nickname: 'Ada', avatar: brawler('bolt') })).ok,
      );
    expect(results).toEqual([true, true, true, true, true, false]);
  });
});

describe('joinRoom', () => {
  it('joins with the code as typed, and rejoins as the same player', async () => {
    const { code } = await hostRoom();
    const sam = await player();
    const typed = `${code.slice(0, 3).toLowerCase()} ${code.slice(3)}`;
    const joined = await joinRoom(sam, {
      code: typed,
      nickname: '  Sam ',
      avatar: brawler('hoot'),
    });
    expect(joined).toMatchObject({ ok: true, value: { code, rejoined: false, late: null } });
    const again = await joinRoom(sam, { code, nickname: 'Sam', avatar: brawler('hoot') });
    expect(
      again.ok &&
        joined.ok &&
        again.value.playerId === joined.value.playerId &&
        again.value.rejoined,
    ).toBe(true);
  });

  it.each([
    ['a code with look-alikes', 'OOOOOO'],
    ['a code with no room', '222222'],
  ])('says "not found" for %s', async (_, code) => {
    expect(
      await joinRoom(await player(), { code, nickname: 'Sam', avatar: brawler('hoot') }),
    ).toEqual({
      ok: false,
      error: 'join.error.notFound',
    });
  });

  it('refuses a name or Brawler already in the room', async () => {
    const { code } = await hostRoom('Sam');
    expect(
      await joinRoom(await player(), { code, nickname: 'SAM', avatar: brawler('pip') }),
    ).toEqual({
      ok: false,
      error: 'setup.player.nameTaken',
    });
    expect(
      await joinRoom(await player(), { code, nickname: 'Kim', avatar: brawler('bolt') }),
    ).toEqual({
      ok: false,
      error: 'setup.player.taken',
    });
  });

  it('turns repeated rejected names into a wait', async () => {
    const sam = await player();
    const { code } = await hostRoom();
    const named = [];
    for (let i = 0; i < 11; i++) {
      const r = await joinRoom(sam, { code, nickname: 'fuck', avatar: brawler('hoot') });
      named.push(r.ok ? 'ok' : r.error);
    }
    expect(named.slice(0, 10).every((e) => e === 'join.nickname.rejected')).toBe(true);
    expect(named[10]).toBe('join.error.rateLimited');
  });

  it('puts a late joiner into the running game from the next round', async () => {
    const { host, roomId, code } = await hostRoom();
    await joinRoom(await player(), { code, nickname: 'Sam', avatar: brawler('hoot') });

    // Start a game as startGame (milestone 1.4) will
    const start = await db.rpc('load_game_start', { p_user_id: host.userId, p_room_id: roomId });
    const loaded = start.data as unknown as {
      settings: unknown;
      players: string[];
      candidates: CandidateQuestion[];
    };
    const ruleset = getRuleset({ id: 'classic', version: 1 });
    const plan = planGame({
      ruleset,
      settings: GameSettings.parse(loaded.settings),
      seed: 1,
      candidates: loaded.candidates,
      players: loaded.players,
    });
    const started = await db.rpc('start_game', {
      p_user_id: host.userId,
      p_room_id: roomId,
      p_plan: {
        rulesetId: ruleset.id,
        rulesetVersion: ruleset.version,
        pacing: ruleset.pacing,
        answerGraceMs: ruleset.scoring.acceptanceGraceMs,
        seed: 1,
        introMs: ruleset.pacing.introMs,
        rounds: plan.rounds,
        players: loaded.players,
      } satisfies Record<string, unknown> as unknown as Json,
    });
    expect(started.error).toBeNull();

    const late = await joinRoom(await player(), { code, nickname: 'Kim', avatar: brawler('pip') });
    expect(late).toMatchObject({ ok: true, value: { late: { firstRoundNo: 2 } } });
    const playerId = late.ok ? late.value.playerId : '';
    const { data } = await db
      .from('game_players')
      .select('first_round_no, rank')
      .eq('player_id', playerId)
      .single();
    expect(data).toEqual({ first_round_no: 2, rank: 1 });
  });
});

describe('lobby commands', () => {
  it('lets only the host change settings and remove players; anyone may leave', async () => {
    const { host, roomId, code } = await hostRoom();
    const sam = await player();
    const joined = await joinRoom(sam, { code, nickname: 'Sam', avatar: brawler('hoot') });
    const samId = joined.ok ? joined.value.playerId : '';

    const harder = { roomId, settings: { ...settings, difficulty: 'hard' } };
    expect(await updateSettings(sam, harder)).toEqual({ ok: false, error: 'stale' });
    expect(await updateSettings(host, harder)).toEqual({ ok: true, value: null });

    expect(await checkHost(sam, { roomId })).toEqual({ ok: true, value: { transferred: false } });
    expect(await removePlayer(sam, { roomId, playerId: samId })).toEqual({
      ok: false,
      error: 'stale',
    });
    expect(await removePlayer(host, { roomId, playerId: samId })).toEqual({
      ok: true,
      value: null,
    });
    expect(await joinRoom(sam, { code, nickname: 'Sam', avatar: brawler('hoot') })).toEqual({
      ok: false,
      error: 'state.removed.title',
    });
    expect(await leaveRoom(host, { roomId })).toEqual({ ok: true, value: null });
    expect(await leaveRoom(host, { roomId })).toEqual({ ok: false, error: 'stale' });
  });

  it('refuses input that does not match the contract', async () => {
    const host = await player();
    expect(await leaveRoom(host, { roomId: 'not-a-uuid' })).toEqual({
      ok: false,
      error: 'state.error.title',
    });
    expect(
      await updateSettings(host, { roomId: randomUUID(), settings: { ...settings, extra: 1 } }),
    ).toEqual({
      ok: false,
      error: 'state.error.title',
    });
  });
});

describe('peekRoom', () => {
  it('shows which Brawlers are taken, and no names', async () => {
    const { code } = await hostRoom();
    const peek = await peekRoom(await player(), { code: code.toLowerCase() });
    expect(peek).toEqual({ ok: true, value: { code, taken: ['bolt'], you: null } });
  });

  it('recognises a player coming back', async () => {
    const { host, code } = await hostRoom();
    expect(await peekRoom(host, { code })).toEqual({
      ok: true,
      value: { code, taken: [], you: { nickname: 'Ada', avatar: 'bolt' } },
    });
  });

  it('reports missing, closed, full and removed rooms as the Join screen shows them', async () => {
    expect(await peekRoom(await player(), { code: '222222' })).toEqual({
      ok: false,
      error: 'join.error.notFound',
    });

    const { host, roomId, code } = await hostRoom();
    const kim = await player();
    const joined = await joinRoom(kim, { code, nickname: 'Kim', avatar: brawler('pip') });
    await removePlayer(host, { roomId, playerId: joined.ok ? joined.value.playerId : '' });
    expect(await peekRoom(kim, { code })).toEqual({ ok: false, error: 'state.removed.title' });

    const presets = [
      'ember',
      'mochi',
      'fizz',
      'spark',
      'taro',
      'mango',
      'chip',
      'nova',
      'chomp',
      'brick',
      'gizmo',
    ];
    for (const [i, presetId] of presets.entries()) {
      await joinRoom(await player(), {
        code,
        nickname: `Player ${String(i)}`,
        avatar: brawler(presetId),
      });
    }
    expect(await peekRoom(await player(), { code })).toEqual({
      ok: false,
      error: 'join.error.full',
    });
    expect((await peekRoom(host, { code })).ok).toBe(true);

    await db
      .from('rooms')
      .update({ status: 'closed', closed_at: new Date().toISOString() })
      .eq('id', roomId);
    expect(await peekRoom(await player(), { code })).toEqual({
      ok: false,
      error: 'join.error.ended',
    });
  });
});
