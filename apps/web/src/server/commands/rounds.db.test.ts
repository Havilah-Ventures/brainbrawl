// The new rounds (ADR-0037, PR B1) through the server's own commands and the real engine, against
// the local database (pnpm db:start): the ROUNDS switch, a classic@v3 game with true or false, a
// closest number and surprises, played to the finish. Run by `pnpm db:test`.

import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import type { Avatar, GameSettings } from '@quizcrown/contracts';
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Database } from '../database.types';
import type { CommandContext } from './context';
import { createRoom } from './create-room';
import { startGame, submitAnswer } from './game';
import { joinRoom } from './join-room';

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

async function roomOf(settings: GameSettings) {
  const host = await player();
  const created = await createRoom(host, { settings, nickname: 'Ada', avatar: avatar('bolt') });
  if (!created.ok) throw new Error(created.error);
  const sam = await player();
  await joinRoom(sam, { code: created.value.code, nickname: 'Sam', avatar: avatar('hoot') });
  return { host, sam, roomId: created.value.roomId };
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

  it('keeps teams off until their lobby lands', async () => {
    vi.stubEnv('ROUNDS', 'on');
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
