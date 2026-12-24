// The new rounds (ADR-0037, PRs B1 and B2) through the server's own commands and the real engine,
// against the local database (pnpm db:start): the ROUNDS switch, a classic@v3 game with true or
// false, a closest number and surprises, played to the finish, and team games. Run by
// `pnpm db:test`.

import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { TeamName, type Avatar, type GameSettings } from '@quizcrown/contracts';
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Database } from '../database.types';
import type { CommandContext } from './context';
import { createRoom } from './create-room';
import { startGame, submitAnswer } from './game';
import { joinRoom } from './join-room';
import { newTeamNames, pickTeam } from './lobby';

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

// Questions of the new types for this file alone, in a category of their own reach: only rooms
// that turn the types on draw them.
const REFS = [
  ...Array.from({ length: 4 }, (_, i) => `gen-93${String(i).padStart(2, '0')}`),
  ...Array.from({ length: 2 }, (_, i) => `gen-94${String(i).padStart(2, '0')}`),
];
const shared = {
  category_id: 'general',
  explanation: 'From the source.',
  source_url: 'https://example.org',
  source_quote: 'Quote.',
  difficulty_declared: 'medium',
  age_rating: 'all',
  status: 'approved',
  approved_at: new Date().toISOString(),
};

const users: string[] = [];
beforeAll(async () => {
  await db
    .from('questions')
    .insert([
      ...REFS.slice(0, 4).map((ref, i) => ({
        ...shared,
        ref,
        text: `True or false, number ${String(i + 1)}: the sample statement holds.`,
        options: ['True', 'False'],
        correct_index: i % 2,
        type: 'trueFalse',
      })),
      ...REFS.slice(4).map((ref, i) => ({
        ...shared,
        ref,
        text: `How many metres, sample number ${String(i + 1)}?`,
        options: [],
        correct_index: null,
        type: 'closest',
        answer_value: 5895 + i,
        unit: 'm',
        decimals: 0,
      })),
    ])
    .throwOnError();
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await db.from('rooms').delete().in('created_by', users);
  await db.from('questions').delete().in('ref', REFS);
  await Promise.all(users.map((id) => db.auth.admin.deleteUser(id)));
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

const avatar = (presetId: string) => ({ kind: 'preset', presetId }) as Avatar;
const base: GameSettings = {
  categories: ['general'],
  difficulty: 'mixed',
  questionCount: 10,
  timeLimitMs: 20_000,
  familyFriendly: true,
};
const mixed: GameSettings = {
  ...base,
  roundTypes: ['choice', 'trueFalse', 'closest'],
  surprises: true,
};

async function roomOf(settings: GameSettings, more: string[] = []) {
  const host = await player();
  const created = await createRoom(host, { settings, nickname: 'Ada', avatar: avatar('bolt') });
  if (!created.ok) throw new Error(created.error);
  const sam = await player();
  await joinRoom(sam, { code: created.value.code, nickname: 'Sam', avatar: avatar('hoot') });
  const others: CommandContext[] = [];
  for (const [i, nickname] of more.entries()) {
    const other = await player();
    const joined = await joinRoom(other, {
      code: created.value.code,
      nickname,
      avatar: avatar(PRESETS[i] ?? 'nova'),
    });
    if (!joined.ok) throw new Error(joined.error);
    others.push(other);
  }
  return { host, sam, others, roomId: created.value.roomId, code: created.value.code };
}
const PRESETS = ['ember', 'mochi', 'pip', 'fizz'];

/** Each game player's team, by user. */
async function teamsOf(gameId: string) {
  const { data } = await db
    .from('game_players')
    .select('team_slot, room_players!inner(user_id)')
    .eq('game_id', gameId)
    .throwOnError();
  return new Map(data.map((r) => [r.room_players.user_id, r.team_slot]));
}

/** The current round with its key, read as the server does (never sent to phones). */
async function current(gameId: string) {
  const { data } = await db
    .from('rounds')
    .select('id, round_no, type, multiplier, option_order, questions(correct_index, answer_value)')
    .eq('game_id', gameId)
    .eq('status', 'scheduled')
    .order('round_no')
    .limit(1)
    .single()
    .throwOnError();
  // Its question appeared 2 s ago.
  const revealedAt = Date.now() - 2000;
  await db
    .from('rounds')
    .update({
      intro_at: new Date(revealedAt - 3000).toISOString(),
      revealed_at: new Date(revealedAt).toISOString(),
      ends_at: new Date(revealedAt + 20_000).toISOString(),
    })
    .eq('id', data.id)
    .throwOnError();
  return data;
}

describe('the ROUNDS switch (ADR-0037)', () => {
  it('offers the new round types and surprises only when on', async () => {
    vi.stubEnv('ROUNDS', 'off');
    const off = await createRoom(await player(), {
      settings: mixed,
      nickname: 'Ada',
      avatar: avatar('bolt'),
    });
    expect(off).toEqual({ ok: false, error: 'state.error.title' });
    vi.stubEnv('ROUNDS', 'on');
    const on = await createRoom(await player(), {
      settings: mixed,
      nickname: 'Ada',
      avatar: avatar('bolt'),
    });
    expect(on.ok).toBe(true);
  });

  it('offers teams only when on', async () => {
    vi.stubEnv('ROUNDS', 'off');
    expect(
      await createRoom(await player(), {
        settings: { ...base, teams: { count: 2, mode: 'balance' } },
        nickname: 'Ada',
        avatar: avatar('bolt'),
      }),
    ).toEqual({ ok: false, error: 'state.error.title' });
  });

  it('starts classic@v2 with four answers when turned off after a room was set up', async () => {
    vi.stubEnv('ROUNDS', 'on');
    const { host, roomId } = await roomOf(mixed);
    vi.stubEnv('ROUNDS', 'off');
    const started = await startGame(host, { roomId });
    if (!started.ok) throw new Error(started.error);
    const { data: game } = await db
      .from('games')
      .select('ruleset_version')
      .eq('id', started.value.gameId)
      .single()
      .throwOnError();
    expect(game.ruleset_version).toBe(2);
    const { data: rounds } = await db
      .from('rounds')
      .select('type, multiplier')
      .eq('game_id', started.value.gameId)
      .throwOnError();
    expect(rounds.every((r) => r.type === 'choice' && r.multiplier === 1)).toBe(true);
  });
});

describe('a classic@v3 game (ADR-0037)', () => {
  it('plays true or false, a closest number and surprises to the finish', async () => {
    vi.stubEnv('ROUNDS', 'on');
    const { host, sam, roomId } = await roomOf(mixed);
    const started = await startGame(host, { roomId });
    if (!started.ok) throw new Error(started.error);
    const gameId = started.value.gameId;

    const { data: planned } = await db
      .from('rounds')
      .select('round_no, type, multiplier, time_limit_ms')
      .eq('game_id', gameId)
      .order('round_no')
      .throwOnError();
    const count = (type: string) => planned.filter((r) => r.type === type).length;
    // Each type fills its share while the bank has them: 2 true or false and 1 closest in 10.
    expect([count('trueFalse'), count('closest'), count('choice')]).toEqual([2, 1, 7]);
    // One double in rounds 2–9 and the Crown Round last.
    const doubled = planned.filter((r) => r.multiplier === 2).map((r) => r.round_no);
    expect(doubled).toHaveLength(2);
    expect(doubled.at(-1)).toBe(10);
    expect(doubled[0]).toBeGreaterThanOrEqual(2);
    expect(planned.every((r) => r.time_limit_ms === 20_000)).toBe(true);

    // Ada always right (exact on the number); Sam always off: the wrong slot, 100 m out.
    for (let no = 1; no <= 10; no++) {
      const round = await current(gameId);
      expect(round.round_no).toBe(no);
      if (round.type === 'closest') {
        const answer = Number(round.questions.answer_value);
        expect(await submitAnswer(sam, { roundId: round.id, value: answer + 100 })).toMatchObject({
          ok: true,
        });
        await submitAnswer(host, { roundId: round.id, value: answer });
      } else {
        const options = round.type === 'trueFalse' ? 2 : 4;
        const right = round.option_order.indexOf(Number(round.questions.correct_index));
        await submitAnswer(sam, { roundId: round.id, choice: (right + 1) % options });
        await submitAnswer(host, { roundId: round.id, choice: right });
      }
    }

    const { data: game } = await db
      .from('games')
      .select('status, ruleset_version, awards')
      .eq('id', gameId)
      .single()
      .throwOnError();
    expect(game.status).toBe('finished');
    expect(game.ruleset_version).toBe(3);
    // classic@v3: at least 3 awards in a game of two, at most 5.
    const awards = game.awards as { kind: string }[];
    expect(awards.length).toBeGreaterThanOrEqual(3);
    expect(awards.length).toBeLessThanOrEqual(5);

    // The closest number: Ada exact, Sam 100 m out still scores, both at the round's multiplier.
    const closest = planned.find((r) => r.type === 'closest');
    const { data: guesses } = await db
      .from('answers')
      .select('distance, exact_points, points, correct, rounds!inner(round_no, game_id)')
      .eq('rounds.game_id', gameId)
      .eq('rounds.round_no', closest?.round_no ?? 0)
      .order('distance')
      .throwOnError();
    const m = closest?.multiplier ?? 1;
    expect(guesses.map((g) => [Number(g.distance), g.exact_points, g.correct])).toEqual([
      [0, 500 * m, true],
      [100, 0, false],
    ]);
    // 1,000 × (1 − 100/5,895 ÷ 50%), rounded, then multiplied.
    expect(guesses[1]?.points).toBe(Math.round(1000 * (1 - 100 / 5895 / 0.5)) * m);

    const { data: totals } = await db
      .from('game_players')
      .select('rank, answered_count, halftime_score, fastest_t_ms, fastest_round_no')
      .eq('game_id', gameId)
      .order('rank')
      .throwOnError();
    expect(totals[0]).toMatchObject({ rank: 1, answered_count: 10 });
    expect(totals[0]?.halftime_score).toBeGreaterThan(0);
    expect(totals[0]?.fastest_t_ms).toBeGreaterThan(0);
  });
});

describe('team games (ADR-0037, design guide §22 R7, R8)', () => {
  const teams = (count: number, mode: 'pick' | 'balance'): GameSettings => ({
    ...base,
    questionCount: 5,
    teams: { count, mode },
  });
  const names = async (roomId: string) => {
    const { data } = await db
      .from('rooms')
      .select('team_names')
      .eq('id', roomId)
      .single()
      .throwOnError();
    return data.team_names ?? [];
  };

  it('names a room opened with Teams on from our own list, and draws again on New names', async () => {
    vi.stubEnv('ROUNDS', 'on');
    const { host, sam, roomId } = await roomOf(teams(3, 'pick'));
    const first = await names(roomId);
    expect(first).toHaveLength(3);
    expect(new Set(first).size).toBe(3);
    expect(first.every((n) => TeamName.safeParse(n).success)).toBe(true);

    expect(await pickTeam(sam, { roomId, slot: 2 })).toEqual({ ok: true, value: null });
    expect(await newTeamNames(sam, { roomId })).toEqual({ ok: false, error: 'stale' });
    expect(await newTeamNames(host, { roomId })).toEqual({ ok: true, value: null });
    expect(await names(roomId)).toHaveLength(3);
    const { data } = await db
      .from('room_players')
      .select('team_slot')
      .eq('user_id', sam.userId)
      .single()
      .throwOnError();
    expect(data.team_slot).toBe(2);
  });

  it('has no team to pick in a room without teams', async () => {
    vi.stubEnv('ROUNDS', 'on');
    const { sam, roomId } = await roomOf({ ...base, questionCount: 5 });
    expect(await pickTeam(sam, { roomId, slot: 0 })).toEqual({ ok: false, error: 'stale' });
  });

  it('needs a player on every team', async () => {
    vi.stubEnv('ROUNDS', 'on');
    const { host, sam, roomId } = await roomOf(teams(2, 'pick'));
    await pickTeam(host, { roomId, slot: 0 });
    await pickTeam(sam, { roomId, slot: 0 });
    expect(await startGame(host, { roomId })).toEqual({
      ok: false,
      error: 'lobby.teamNeedsPlayer',
    });
  });

  it('keeps the picks, fills the smallest teams and scores each team the average', async () => {
    vi.stubEnv('ROUNDS', 'on');
    const { host, sam, others, roomId } = await roomOf(teams(2, 'pick'), ['Bo', 'Cy']);
    const [bo, cy] = others as [CommandContext, CommandContext];
    await pickTeam(sam, { roomId, slot: 1 });
    const started = await startGame(host, { roomId });
    if (!started.ok) throw new Error(started.error);
    const gameId = started.value.gameId;

    // Sam's pick kept; then in join order to the smallest team, the first on a tie.
    const teamOf = await teamsOf(gameId);
    expect([host, sam, bo, cy].map((p) => teamOf.get(p.userId))).toEqual([0, 1, 0, 1]);

    // Ada and Bo always right, Sam and Cy always wrong.
    for (let no = 1; no <= 5; no++) {
      const round = await current(gameId);
      const right = round.option_order.indexOf(Number(round.questions.correct_index));
      for (const p of [sam, cy])
        await submitAnswer(p, { roundId: round.id, choice: (right + 1) % 4 });
      for (const p of [bo, host]) await submitAnswer(p, { roundId: round.id, choice: right });
    }

    const { data: answers } = await db
      .from('answers')
      .select('points, room_players!inner(user_id), rounds!inner(round_no, game_id)')
      .eq('rounds.game_id', gameId)
      .throwOnError();
    const expected = [1, 2, 3, 4, 5].reduce((sum, no) => {
      const points = answers
        .filter((a) => a.rounds.round_no === no && teamOf.get(a.room_players.user_id) === 0)
        .map((a) => a.points ?? 0);
      return sum + Math.round(points.reduce((a, b) => a + b, 0) / points.length);
    }, 0);
    const { data: totals } = await db
      .from('game_teams')
      .select('slot, score, rank')
      .eq('game_id', gameId)
      .order('slot')
      .throwOnError();
    expect(totals).toEqual([
      { slot: 0, score: expected, rank: 1 },
      { slot: 1, score: 0, rank: 2 },
    ]);
    expect(expected).toBeGreaterThan(5000);
  });

  it('balances by number when the server makes the teams, and a late joiner joins the smallest', async () => {
    vi.stubEnv('ROUNDS', 'on');
    const { host, sam, others, roomId, code } = await roomOf(teams(2, 'balance'), [
      'Bo',
      'Cy',
      'Di',
    ]);
    const started = await startGame(host, { roomId });
    if (!started.ok) throw new Error(started.error);
    const gameId = started.value.gameId;
    const sizes = (map: Map<string, number | null>) =>
      [0, 1].map((slot) => [...map.values()].filter((t) => t === slot).length);
    expect(sizes(await teamsOf(gameId)).sort()).toEqual([2, 3]);

    // Round 1 is under way: Eve plays from round 2, on the smaller team.
    const before = await teamsOf(gameId);
    const smaller = sizes(before).indexOf(Math.min(...sizes(before)));
    const eve = await player();
    const joined = await joinRoom(eve, { code, nickname: 'Eve', avatar: avatar('gizmo') });
    expect(joined.ok).toBe(true);
    expect((await teamsOf(gameId)).get(eve.userId)).toBe(smaller);
    expect([host, sam, ...others].every((p) => before.get(p.userId) !== null)).toBe(true);
  });
});
