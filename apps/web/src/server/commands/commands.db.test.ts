// The room commands against the local database (pnpm db:start), as the server actions run
// them: service-role client, user id from the session, hashed IP. Run by `pnpm db:test`.

import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { AVATAR_IDS, type Avatar } from '@quizcrown/contracts';
import { createClient } from '@supabase/supabase-js';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { fetchWithAnalytics, withAnalytics } from '../analytics';
import type { Database } from '../database.types';
import type { CommandContext } from './context';
import { createAccount, deleteAccount, renameAccount } from './account';
import { createRoom } from './create-room';
import { submitFeedback } from './feedback';
import { joinNews } from './join-news';
import { advanceRound, closeRound, startGame, submitAnswer } from './game';
import { joinRoom } from './join-room';
import { checkHost, leaveRoom, removePlayer, updateSettings, voteRematch } from './lobby';
import { peekRoom } from './peek-room';
import { startSolo } from './solo';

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
  return { db, userId: data.user.id, ipHash: randomUUID(), hash: (value) => `test:${value}` };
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
const avatar = (presetId: string) => ({ kind: 'preset', presetId }) as Avatar;
const AVATARS = ['bolt', 'hoot', 'pip', 'ember'] as const;

async function hostRoom(nickname = 'Ada') {
  const host = await player();
  const created = await createRoom(host, { settings, nickname, avatar: avatar(AVATARS[0]) });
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
        avatar: avatar('bolt'),
      }),
    ).toEqual({
      ok: false,
      error: 'state.error.title',
    });
  });

  it('refuses a blocked name with one neutral message', async () => {
    expect(
      await createRoom(await player(), { settings, nickname: 'Admin', avatar: avatar('bolt') }),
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
        (await createRoom(host, { settings, nickname: 'Ada', avatar: avatar('bolt') })).ok,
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
      avatar: avatar('hoot'),
    });
    expect(joined).toMatchObject({ ok: true, value: { code, rejoined: false, late: null } });
    const again = await joinRoom(sam, { code, nickname: 'Sam', avatar: avatar('hoot') });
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
      await joinRoom(await player(), { code, nickname: 'Sam', avatar: avatar('hoot') }),
    ).toEqual({
      ok: false,
      error: 'join.error.notFound',
    });
  });

  it('refuses a name or avatar already in the room', async () => {
    const { code } = await hostRoom('Sam');
    expect(
      await joinRoom(await player(), { code, nickname: 'SAM', avatar: avatar('pip') }),
    ).toEqual({
      ok: false,
      error: 'setup.player.nameTaken',
    });
    expect(
      await joinRoom(await player(), { code, nickname: 'Kim', avatar: avatar('bolt') }),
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
      const r = await joinRoom(sam, { code, nickname: 'fuck', avatar: avatar('hoot') });
      named.push(r.ok ? 'ok' : r.error);
    }
    expect(named.slice(0, 10).every((e) => e === 'join.nickname.rejected')).toBe(true);
    expect(named[10]).toBe('join.error.rateLimited');
  });

  it('puts a late joiner into the running game from the next round', async () => {
    const { host, roomId, code } = await hostRoom();
    await joinRoom(await player(), { code, nickname: 'Sam', avatar: avatar('hoot') });

    expect(await startGame(host, { roomId })).toMatchObject({ ok: true });

    const late = await joinRoom(await player(), { code, nickname: 'Kim', avatar: avatar('pip') });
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
    const joined = await joinRoom(sam, { code, nickname: 'Sam', avatar: avatar('hoot') });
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
    expect(await joinRoom(sam, { code, nickname: 'Sam', avatar: avatar('hoot') })).toEqual({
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
  it('shows which avatars are taken, and no names', async () => {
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
    const joined = await joinRoom(kim, { code, nickname: 'Kim', avatar: avatar('pip') });
    await removePlayer(host, { roomId, playerId: joined.ok ? joined.value.playerId : '' });
    expect(await peekRoom(kim, { code })).toEqual({ ok: false, error: 'state.removed.title' });

    // Fill the room to 30 (ADR-0018): the host holds Bolt, so 29 others.
    const presets = AVATAR_IDS.filter((id) => id !== 'bolt').slice(0, 29);
    for (const [i, presetId] of presets.entries()) {
      await joinRoom(await player(), {
        code,
        nickname: `Player ${String(i)}`,
        avatar: avatar(presetId),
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

/** Moves a round in time, as if its question appeared `agoMs` ago. */
async function revealed(roundId: string, agoMs: number, timeLimitMs = 20_000) {
  const revealedAt = Date.now() - agoMs;
  const { error } = await db
    .from('rounds')
    .update({
      intro_at: new Date(revealedAt - 3000).toISOString(),
      revealed_at: new Date(revealedAt).toISOString(),
      ends_at: new Date(revealedAt + timeLimitMs).toISOString(),
    })
    .eq('id', roundId);
  if (error) throw error;
}

/** The current round and its correct slot, read with the server's key (never sent to phones). */
async function currentRound(gameId: string) {
  const { data, error } = await db
    .from('rounds')
    .select('id, round_no, status, option_order, questions(correct_index)')
    .eq('game_id', gameId)
    .eq('status', 'scheduled')
    .order('round_no')
    .limit(1)
    .single();
  if (error) throw error;
  if (data.questions.correct_index === null) throw new Error('Four-answer rounds only');
  const correct = data.option_order.indexOf(data.questions.correct_index);
  return { id: data.id, no: data.round_no, correct, wrong: (correct + 1) % 4 };
}

async function twoPlayerGame() {
  const room = await hostRoom();
  const sam = await player();
  await joinRoom(sam, { code: room.code, nickname: 'Sam', avatar: avatar('hoot') });
  const started = await startGame(room.host, { roomId: room.roomId });
  if (!started.ok) throw new Error(started.error);
  return { ...room, sam, gameId: started.value.gameId };
}

describe('game commands', () => {
  it('starts a game only for the host, with two connected players', async () => {
    const { host, roomId, code } = await hostRoom();
    expect(await startGame(host, { roomId })).toEqual({ ok: false, error: 'lobby.needPlayers' });

    const sam = await player();
    await joinRoom(sam, { code, nickname: 'Sam', avatar: avatar('hoot') });
    expect(await startGame(sam, { roomId })).toEqual({ ok: false, error: 'stale' });

    const started = await startGame(host, { roomId });
    expect(started.ok).toBe(true);
    const gameId = started.ok ? started.value.gameId : '';
    const { count } = await db
      .from('rounds')
      .select('id', { count: 'exact', head: true })
      .eq('game_id', gameId);
    expect(count).toBe(settings.questionCount);
    expect(await startGame(host, { roomId })).toEqual({ ok: false, error: 'stale' });
  });

  it('starts a default game: General Knowledge only, 10 questions', async () => {
    const host = await player();
    const created = await createRoom(host, {
      settings: { ...settings, categories: ['general'], questionCount: 10 },
      nickname: 'Ada',
      avatar: avatar('bolt'),
    });
    if (!created.ok) throw new Error(created.error);
    await joinRoom(await player(), {
      code: created.value.code,
      nickname: 'Sam',
      avatar: avatar('hoot'),
    });
    const started = await startGame(host, { roomId: created.value.roomId });
    if (!started.ok) throw new Error(started.error);
    const { count } = await db
      .from('rounds')
      .select('id', { count: 'exact', head: true })
      .eq('game_id', started.value.gameId);
    expect(count).toBe(10);
  });

  it('asks for more categories when they cannot fill the game', async () => {
    // Every category in the seed bank can fill a game, so shrink one to two questions for this
    // test and put it back afterwards.
    const { data: spare, error } = await db
      .from('questions')
      .select('id')
      .eq('category_id', 'sports')
      .eq('status', 'approved')
      .order('ref')
      .range(2, 1000);
    if (error) throw error;
    const ids = spare.map((q) => q.id);
    await db.from('questions').update({ status: 'retired' }).in('id', ids).throwOnError();
    try {
      const host = await player();
      const created = await createRoom(host, {
        settings: { ...settings, categories: ['sports'] },
        nickname: 'Ada',
        avatar: avatar('bolt'),
      });
      if (!created.ok) throw new Error(created.error);
      await joinRoom(await player(), {
        code: created.value.code,
        nickname: 'Sam',
        avatar: avatar('hoot'),
      });
      expect(await startGame(host, { roomId: created.value.roomId })).toEqual({
        ok: false,
        error: 'setup.host.notEnough',
      });
    } finally {
      await db.from('questions').update({ status: 'approved' }).in('id', ids).throwOnError();
    }
  });

  it('scores answers, and the last one closes the round', async () => {
    const { host, sam, gameId } = await twoPlayerGame();
    const round = await currentRound(gameId);
    expect(await submitAnswer(host, { roundId: round.id, choice: round.correct })).toEqual({
      ok: false,
      error: 'question.tooLate',
    });

    await revealed(round.id, 2000);
    expect(await submitAnswer(host, { roundId: round.id, choice: round.correct })).toEqual({
      ok: true,
      value: { answered: 1, eligible: 2, closed: false },
    });
    expect(await submitAnswer(host, { roundId: round.id, choice: round.wrong })).toEqual({
      ok: false,
      error: 'stale',
    });
    expect(await submitAnswer(sam, { roundId: round.id, choice: round.wrong })).toEqual({
      ok: true,
      value: { answered: 2, eligible: 2, closed: true },
    });

    const { data: scores } = await db
      .from('game_players')
      .select('score, streak, rank, room_players(nickname)')
      .eq('game_id', gameId)
      .order('rank');
    // Correct about 2 s into 20 s: 1000 + speed, no streak bonus on the first.
    expect(scores?.map((p) => [p.room_players.nickname, p.rank, p.streak])).toEqual([
      ['Ada', 1, 1],
      ['Sam', 2, 0],
    ]);
    expect(scores?.[0]?.score).toBeGreaterThan(1400);
    expect(scores?.[1]?.score).toBe(0);
    expect((await currentRound(gameId)).no).toBe(2);
  });

  it("plays classic@v2 at the host's pace, and the host's Next moves the room on (ADR-0034)", async () => {
    const { host, sam, roomId, gameId } = await twoPlayerGame();
    const { data: game } = await db
      .from('games')
      .select('ruleset_version, pacing')
      .eq('id', gameId)
      .single();
    expect(game?.ruleset_version).toBe(2);
    expect(game?.pacing).toMatchObject({ revealMs: 3500, boardMs: 2000, nextMinMs: 1000 });

    // Nothing to skip during the first question.
    expect(await advanceRound(host, { roomId })).toEqual({ ok: true, value: { status: 'none' } });

    const round = await currentRound(gameId);
    await revealed(round.id, 2000);
    await submitAnswer(host, { roundId: round.id, choice: round.correct });
    await submitAnswer(sam, { roundId: round.id, choice: round.wrong });
    const next = await currentRound(gameId);
    const introAt = async () => {
      const { data } = await db.from('rounds').select('intro_at').eq('id', next.id).single();
      return Date.parse(data?.intro_at ?? '');
    };
    // The quick pace: the next intro 5.5 s after the close.
    expect((await introAt()) - Date.now()).toBeGreaterThan(4_000);

    expect(await advanceRound(sam, { roomId })).toEqual({ ok: false, error: 'stale' });
    expect(await advanceRound(host, { roomId })).toEqual({
      ok: true,
      value: { status: 'too_early' },
    });

    // As if the reveal had shown for 1.5 s: Next brings the standings now, for their 2 s.
    const { error } = await db
      .from('rounds')
      .update({ closed_at: new Date(Date.now() - 1500).toISOString() })
      .eq('id', round.id);
    if (error) throw error;
    expect(await advanceRound(host, { roomId })).toEqual({
      ok: true,
      value: { status: 'advanced' },
    });
    const left = (await introAt()) - Date.now();
    expect(left).toBeGreaterThan(1_000);
    expect(left).toBeLessThanOrEqual(2_000);
  });

  it('closes at the deadline once, for anyone in the room, and refuses late answers', async () => {
    const { host, sam, gameId } = await twoPlayerGame();
    const round = await currentRound(gameId);
    await revealed(round.id, 2000);
    expect(await closeRound(sam, { roundId: round.id })).toEqual({
      ok: true,
      value: { status: 'too_early' },
    });

    // 20.6 s after it appeared: past the 20 s limit and the 500 ms grace.
    await revealed(round.id, 20_600);
    expect(await submitAnswer(host, { roundId: round.id, choice: round.correct })).toEqual({
      ok: false,
      error: 'question.tooLate',
    });
    expect(await closeRound(sam, { roundId: round.id })).toEqual({
      ok: true,
      value: { status: 'applied' },
    });
    expect(await closeRound(host, { roundId: round.id })).toEqual({
      ok: true,
      value: { status: 'closed' },
    });

    const outsider = await player();
    expect(await closeRound(outsider, { roundId: round.id })).toEqual({
      ok: false,
      error: 'stale',
    });
  });

  it('finishes, takes rematch votes once each, and starts the rematch with new questions', async () => {
    const { host, sam, roomId, gameId } = await twoPlayerGame();
    expect(await voteRematch(sam, { roomId })).toEqual({ ok: false, error: 'stale' });
    const rate = { gameId, fun: 4, playAgain: true };
    expect(await submitFeedback(sam, rate)).toEqual({ ok: false, error: 'stale' });

    for (let no = 1; no <= settings.questionCount; no++) {
      const round = await currentRound(gameId);
      await revealed(round.id, 2000);
      await submitAnswer(host, { roundId: round.id, choice: round.correct });
      // Sam misses the first question only, so the final card has something to count.
      await submitAnswer(sam, {
        roundId: round.id,
        choice: no === 1 ? round.wrong : round.correct,
      });
    }

    const { data: game } = await db
      .from('games')
      .select('status, awards')
      .eq('id', gameId)
      .single()
      .throwOnError();
    expect(game.status).toBe('finished');
    expect(game.awards).toContainEqual(expect.objectContaining({ kind: 'brainiac' }));
    const { data: stats } = await db
      .from('game_players')
      .select('correct_count, best_streak, room_players(nickname)')
      .eq('game_id', gameId)
      .order('rank')
      .throwOnError();
    expect(stats.map((p) => [p.room_players.nickname, p.correct_count, p.best_streak])).toEqual([
      ['Ada', 5, 5],
      ['Sam', 4, 4],
    ]);

    expect(await voteRematch(sam, { roomId })).toEqual({ ok: true, value: { votes: 1 } });
    expect(await voteRematch(sam, { roomId })).toEqual({ ok: true, value: { votes: 1 } });
    expect(await voteRematch(host, { roomId })).toEqual({ ok: true, value: { votes: 2 } });
    expect(await voteRematch(await player(), { roomId })).toEqual({ ok: false, error: 'stale' });

    // Each player rates the game once; sending again replaces it, and outsiders can't.
    expect(await submitFeedback(sam, { ...rate, moment: 'The tie!' })).toEqual({
      ok: true,
      value: null,
    });
    expect(await submitFeedback(sam, { ...rate, fun: 5, moment: '  ' })).toEqual({
      ok: true,
      value: null,
    });
    expect(await submitFeedback(await player(), rate)).toEqual({ ok: false, error: 'stale' });

    const rematch = await startGame(host, { roomId });
    if (!rematch.ok) throw new Error(rematch.error);

    // A rating still counts once the rematch has started.
    expect(await submitFeedback(host, { gameId, fun: 3, playAgain: false })).toEqual({
      ok: true,
      value: null,
    });
    const { data: ratings } = await db
      .from('game_feedback')
      .select('fun, play_again, moment, room_players(nickname)')
      .eq('game_id', gameId)
      .order('fun')
      .throwOnError();
    expect(ratings.map((r) => [r.room_players.nickname, r.fun, r.play_again, r.moment])).toEqual([
      ['Ada', 3, false, null],
      ['Sam', 5, true, null],
    ]);
    const questionIds = async (id: string) =>
      (await db.from('rounds').select('question_id').eq('game_id', id).throwOnError()).data.map(
        (r) => r.question_id,
      );
    const first = new Set(await questionIds(gameId));
    expect((await questionIds(rematch.value.gameId)).filter((q) => first.has(q))).toEqual([]);
  });

  it('hands the host to the next player when the host goes quiet mid-game, and play goes on', async () => {
    const room = await hostRoom();
    const sam = await player();
    const kim = await player();
    const samJoin = await joinRoom(sam, {
      code: room.code,
      nickname: 'Sam',
      avatar: avatar('hoot'),
    });
    await joinRoom(kim, { code: room.code, nickname: 'Kim', avatar: avatar('pip') });
    const started = await startGame(room.host, { roomId: room.roomId });
    if (!started.ok || !samJoin.ok) throw new Error('setup failed');
    const round = await currentRound(started.value.gameId);
    await revealed(round.id, 2000);

    // A fresh heartbeat keeps the host, whatever Presence says.
    expect(await checkHost(sam, { roomId: room.roomId })).toEqual({
      ok: true,
      value: { transferred: false },
    });

    // The host's phone dies: no heartbeat for 46 s.
    await db
      .from('room_players')
      .update({ last_seen_at: new Date(Date.now() - 46_000).toISOString() })
      .eq('id', room.playerId);
    expect(await checkHost(kim, { roomId: room.roomId })).toEqual({
      ok: true,
      value: { transferred: true },
    });
    const { data: after } = await db
      .from('rooms')
      .select('host_player_id')
      .eq('id', room.roomId)
      .single();
    expect(after?.host_player_id).toBe(samJoin.value.playerId);

    // The old host no longer counts as connected, so the two left close the round between them.
    expect(await submitAnswer(sam, { roundId: round.id, choice: round.correct })).toMatchObject({
      ok: true,
      value: { closed: false },
    });
    expect(await submitAnswer(kim, { roundId: round.id, choice: round.wrong })).toMatchObject({
      ok: true,
      value: { closed: true },
    });
    const next = await currentRound(started.value.gameId);
    expect(next.no).toBe(2);
  });

  it('refuses input the UI never sends', async () => {
    const { host, gameId } = await twoPlayerGame();
    const round = await currentRound(gameId);
    expect(await submitAnswer(host, { roundId: round.id, choice: 4 })).toEqual({
      ok: false,
      error: 'state.error.title',
    });
    expect(await closeRound(host, { roundId: 'nope' })).toEqual({
      ok: false,
      error: 'state.error.title',
    });
  });
});

describe('analytics events (ADR-0025)', () => {
  it('records each player’s language, country and referral, set by the server', async () => {
    // The server's own client: each command's context travels as request headers.
    const tracked = createClient<Database>(status.API_URL ?? '', status.SECRET_KEY ?? '', {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: fetchWithAnalytics },
    });
    const host = { ...(await player()), db: tracked };
    const created = await withAnalytics({ lang: 'pt-BR', country: 'BR' }, () =>
      createRoom(host, { settings, nickname: 'Ana', avatar: avatar(AVATARS[0]) }),
    );
    if (!created.ok) throw new Error(created.error);
    const sam = { ...(await player()), db: tracked };
    const joined = await withAnalytics({ lang: 'en', country: 'KE' }, () =>
      joinRoom(sam, {
        code: created.value.code,
        nickname: 'Sam',
        avatar: avatar(AVATARS[1]),
        via: 'qr',
      }),
    );
    expect(joined.ok).toBe(true);

    const { data } = await db
      .from('game_events')
      .select('type, user_id, lang, country, mode, referral')
      .eq('room_id', created.value.roomId)
      .in('type', ['room_created', 'room_joined'])
      .order('id');
    expect(data).toEqual([
      {
        type: 'room_created',
        user_id: host.userId,
        lang: 'pt-BR',
        country: 'BR',
        mode: 'room',
        referral: null,
      },
      {
        type: 'room_joined',
        user_id: sam.userId,
        lang: 'en',
        country: 'KE',
        mode: 'room',
        referral: 'qr',
      },
    ]);
  });

  it('records a room opened from a game’s end screen as recruited by a room', async () => {
    const tracked = createClient<Database>(status.API_URL ?? '', status.SECRET_KEY ?? '', {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: fetchWithAnalytics },
    });
    const guest = { ...(await player()), db: tracked };
    const created = await createRoom(guest, {
      settings,
      nickname: 'Sam',
      avatar: avatar(AVATARS[1]),
      via: 'room',
    });
    if (!created.ok) throw new Error(created.error);
    const { data } = await db
      .from('game_events')
      .select('referral')
      .eq('room_id', created.value.roomId)
      .eq('type', 'room_created');
    expect(data).toEqual([{ referral: 'room' }]);
  });

  it('refuses a referral the link never carries', async () => {
    const { code } = await hostRoom();
    expect(
      await joinRoom(await player(), {
        code,
        nickname: 'Kim',
        avatar: avatar(AVATARS[2]),
        via: 'ad',
      }),
    ).toEqual({ ok: false, error: 'state.error.title' });
  });
});

describe('mailing list (ADR-0019)', () => {
  const address = `news-${randomUUID()}@example.com`;
  const sign = { adult: true, consent: true, source: 'results' } as const;
  afterAll(async () => {
    await db.from('mailing_list').delete().like('email', 'news-%@example.com');
  });

  it('stores the address with no player attached, and answers the same the second time', async () => {
    const someone = await player();
    const first = await joinNews(someone, { ...sign, email: address.toUpperCase(), country: 'BR' });
    const again = await joinNews(someone, { ...sign, email: address, source: 'home' });
    expect([first, again]).toEqual([
      { ok: true, value: null },
      { ok: true, value: null },
    ]);
    const { data } = await db.from('mailing_list').select('*').eq('email', address);
    expect(data).toHaveLength(1);
    expect(data?.[0]).toMatchObject({ country: 'BR', consent_version: 'v1', source: 'results' });
    expect(JSON.stringify(data)).not.toContain(someone.userId);
  });

  it('tells a bot nothing and stores nothing', async () => {
    const bot = `news-${randomUUID()}@example.com`;
    expect(await joinNews(await player(), { ...sign, email: bot, website: 'spam' })).toEqual({
      ok: true,
      value: null,
    });
    const { count } = await db
      .from('mailing_list')
      .select('*', { count: 'exact', head: true })
      .eq('email', bot);
    expect(count).toBe(0);
  });

  it('refuses input the form never sends', async () => {
    const someone = await player();
    const refused = { ok: false, error: 'state.error.title' };
    expect(await joinNews(someone, { ...sign, email: address, adult: false })).toEqual(refused);
    expect(await joinNews(someone, { ...sign, email: address, country: 'XX' })).toEqual(refused);
  });

  it('limits sign-ups from one player', async () => {
    const someone = await player();
    const results = [];
    for (let i = 0; i < 6; i++) {
      results.push(await joinNews(someone, { ...sign, email: `news-${randomUUID()}@example.com` }));
    }
    expect(results.at(-1)).toEqual({ ok: false, error: 'join.error.rateLimited' });
  });
});

describe('startSolo (ADR-0031)', () => {
  it('opens a private room of one and starts its game in one call', async () => {
    const me = await player();
    const started = await startSolo(me, { settings, nickname: 'You', avatar: avatar('bolt') });
    if (!started.ok) throw new Error(started.error);
    const { data: room } = await db
      .from('rooms')
      .select('id, solo, status, current_game_id')
      .eq('code', started.value.code)
      .single();
    expect(room).toMatchObject({ solo: true, status: 'playing' });
    expect(room?.current_game_id).not.toBeNull();

    // Nobody else can find it, let alone join it.
    const other = await player();
    expect(await peekRoom(other, { code: started.value.code })).toEqual({
      ok: false,
      error: 'join.error.notFound',
    });
    expect(
      await joinRoom(other, { code: started.value.code, nickname: 'Sam', avatar: avatar('hoot') }),
    ).toEqual({ ok: false, error: 'join.error.notFound' });
  });

  it('plays again in the same room once a game is over, with the new settings', async () => {
    const me = await player();
    const first = await startSolo(me, { settings, nickname: 'You', avatar: avatar('bolt') });
    if (!first.ok) throw new Error(first.error);
    const { data: room } = await db
      .from('rooms')
      .select('id, current_game_id')
      .eq('code', first.value.code)
      .single();
    if (!room?.current_game_id) throw new Error('no game');
    await db
      .from('games')
      .update({ status: 'finished', finished_at: new Date().toISOString(), awards: [] })
      .eq('id', room.current_game_id);
    await db.from('rooms').update({ status: 'results' }).eq('id', room.id);

    const again = await startSolo(me, {
      settings: { ...settings, questionCount: 10 },
      nickname: 'You',
      avatar: avatar('bolt'),
    });
    expect(again).toEqual({ ok: true, value: { code: first.value.code } });
    const { data: after } = await db
      .from('rooms')
      .select('status, settings, current_game_id')
      .eq('id', room.id)
      .single();
    expect(after?.status).toBe('playing');
    expect(after?.current_game_id).not.toBe(room.current_game_id);
    expect(after?.settings).toMatchObject({ questionCount: 10 });
  });

  it('refuses settings Host setup never offers', async () => {
    expect(
      await startSolo(await player(), {
        settings: { ...settings, questionCount: 7 },
        nickname: 'You',
        avatar: avatar('bolt'),
      }),
    ).toEqual({ ok: false, error: 'state.error.title' });
  });
});

describe('accounts (ADR-0036)', () => {
  const thisYear = new Date().getUTCFullYear();
  const pass = (birthYear: number) => ({ purpose: 'keep' as const, country: 'GB', birthYear });

  it('makes an account from the age step and a checked name, then renames and deletes it', async () => {
    const someone = await player();
    expect(await createAccount(someone, { displayName: 'Ada' }, null)).toEqual({
      ok: false,
      error: 'signin.again',
    });
    expect(await createAccount(someone, { displayName: 'x' }, pass(1990))).toEqual({
      ok: false,
      error: 'name.rejected',
    });
    expect(await createAccount(someone, { displayName: ' Ada ' }, pass(1990))).toEqual({
      ok: true,
      value: { next: '/account' },
    });
    // Again (a reload, a second tab): carries on, makes nothing new.
    expect((await createAccount(someone, { displayName: 'Ada' }, pass(1990))).ok).toBe(true);
    expect(await renameAccount(someone, { displayName: 'Bea' })).toEqual({
      ok: true,
      value: { displayName: 'Bea' },
    });
    expect(await deleteAccount(someone)).toEqual({ ok: true, value: null });
    const { data } = await db.auth.admin.getUserById(someone.userId);
    expect(data.user).toBeNull();
  });

  it('keeps rooms family-friendly for account holders under 18 (ADR-0015)', async () => {
    const teen = await player();
    expect((await createAccount(teen, { displayName: 'Kit' }, pass(thisYear - 15))).ok).toBe(true);
    const created = await createRoom(teen, {
      settings: { ...settings, familyFriendly: false },
      nickname: 'Kit',
      avatar: avatar('bolt'),
    });
    if (!created.ok) throw new Error(created.error);
    const { data } = await db
      .from('rooms')
      .select('settings')
      .eq('id', created.value.roomId)
      .single();
    expect(data?.settings).toMatchObject({ familyFriendly: true });

    // An adult's choice stands.
    const adult = await player();
    expect((await createAccount(adult, { displayName: 'Lee' }, pass(1990))).ok).toBe(true);
    const theirs = await createRoom(adult, {
      settings: { ...settings, familyFriendly: false },
      nickname: 'Lee',
      avatar: avatar('hoot'),
    });
    if (!theirs.ok) throw new Error(theirs.error);
    const { data: room } = await db
      .from('rooms')
      .select('settings')
      .eq('id', theirs.value.roomId)
      .single();
    expect(room?.settings).toMatchObject({ familyFriendly: false });
  });
});

describe('scenes (ADR-0044)', () => {
  async function sceneGame(scene: 'library' | undefined) {
    const host = await player();
    const created = await createRoom(host, {
      settings: scene ? { ...settings, scene } : settings,
      nickname: 'Ada',
      avatar: avatar(AVATARS[0]),
    });
    if (!created.ok) throw new Error(created.error);
    const { roomId, code } = created.value;
    await joinRoom(await player(), { code, nickname: 'Sam', avatar: avatar('hoot') });
    return { host, roomId };
  }

  async function payload(roomId: string, type: string) {
    const { data } = await db
      .from('game_events')
      .select('payload')
      .eq('room_id', roomId)
      .eq('type', type)
      .single()
      .throwOnError();
    return data.payload as Record<string, unknown>;
  }

  it('records the scene a room was set in, and the Crown Room when none is chosen', async () => {
    vi.stubEnv('SCENES', 'on');
    const chosen = await sceneGame('library');
    expect((await payload(chosen.roomId, 'room_created')).scene).toBe('library');
    const plain = await sceneGame(undefined);
    expect((await payload(plain.roomId, 'room_created')).scene).toBe('crownRoom');
    vi.unstubAllEnvs();
  });

  it('keeps a scene in the room only while the switch is on', async () => {
    vi.stubEnv('SCENES', 'on');
    const on = await sceneGame('library');
    expect(await startGame(on.host, { roomId: on.roomId })).toMatchObject({ ok: true });
    expect((await payload(on.roomId, 'game_started')).scene).toBe('library');

    vi.stubEnv('SCENES', 'off');
    const off = await sceneGame('library');
    const { data: room } = await db
      .from('rooms')
      .select('settings')
      .eq('id', off.roomId)
      .single()
      .throwOnError();
    expect(room.settings).not.toHaveProperty('scene');
    expect(await startGame(off.host, { roomId: off.roomId })).toMatchObject({ ok: true });
    expect((await payload(off.roomId, 'game_started')).scene).toBe('crownRoom');
    vi.unstubAllEnvs();
  });
});
