// The Daily's commands against the local database (pnpm db:start), as the server actions run them:
// service-role client, user id from the session. Run by `pnpm db:test`.

import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { afterAll, describe, expect, it } from 'vitest';
import type { Database } from '../database.types';
import type { CommandContext } from './context';
import {
  answerDaily,
  closeDailyQuestion,
  finishDaily,
  loadDaily,
  noteDaily,
  openDailyQuestion,
  startDaily,
} from './daily';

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

const zone = { timeZone: 'UTC' };

function value<T>(result: { ok: true; value: T } | { ok: false; error: string }): T {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

/** Plays every question of an attempt by answering slot 0. */
async function playAll(ctx: CommandContext, attemptId: string) {
  const reveals = [];
  for (let position = 1; position <= 7; position++) {
    value(await openDailyQuestion(ctx, { attemptId, position }));
    reveals.push(value(await answerDaily(ctx, { attemptId, position, choice: 0 })));
  }
  return reveals;
}

describe('the Daily', () => {
  it('shows today with no attempt, then starts one, building a classic mix if needed', async () => {
    const me = await player();
    const home = value(await loadDaily(me, zone));
    expect(home.attempt).toBeNull();
    expect(home.streak.current).toBe(0);
    expect(home.resetsInMs).toBeGreaterThan(0);

    const attempt = value(await startDaily(me, { ...zone, kind: 'today' }));
    expect(attempt).toMatchObject({ kind: 'today', finished: false, next: 1, points: 0 });
    expect(attempt.squares).toEqual([null, null, null, null, null, null, null]);

    // A second start resumes the first attempt.
    const again = value(await startDaily(me, { ...zone, kind: 'today' }));
    expect(again.attemptId).toBe(attempt.attemptId);
  });

  it('never sends the answer with the question', async () => {
    const me = await player();
    const { attemptId } = value(await startDaily(me, { ...zone, kind: 'today' }));
    const question = value(await openDailyQuestion(me, { attemptId, position: 1 }));
    expect(question.options).toHaveLength(4);
    expect(question.timeLimitMs).toBe(20_000);
    expect(Object.keys(question).sort()).toEqual(
      [
        'answered',
        'categoryId',
        'difficulty',
        'endsAt',
        'options',
        'position',
        'serverNow',
        'text',
        'timeLimitMs',
      ].sort(),
    );
    // Before its time is up, a question can't be closed.
    const early = value(await closeDailyQuestion(me, { attemptId, position: 1 }));
    expect(early.done).toBe(false);
    // Questions open in order.
    expect(await openDailyQuestion(me, { attemptId, position: 3 })).toEqual({
      ok: false,
      error: 'stale',
    });
  });

  it('scores each answer with the engine and reveals the answer only then', async () => {
    const me = await player();
    const { attemptId } = value(await startDaily(me, { ...zone, kind: 'today' }));
    value(await openDailyQuestion(me, { attemptId, position: 1 }));
    const reveal = value(await answerDaily(me, { attemptId, position: 1, choice: 0 }));
    expect(reveal.correctChoice).toBeGreaterThanOrEqual(0);
    expect(reveal.outcome).toBe(reveal.correctChoice === 0 ? 'correct' : 'wrong');
    if (reveal.outcome === 'correct') {
      expect(reveal.points).toBe(1000 + reveal.speedPoints + reveal.streakPoints);
      expect(['right', 'fast']).toContain(reveal.square);
    } else {
      expect(reveal).toMatchObject({ points: 0, square: 'wrong' });
    }
    expect(reveal.world).toEqual({ kind: 'first' });
    // One answer per question; the reveal stays the same.
    expect(await answerDaily(me, { attemptId, position: 1, choice: 1 })).toEqual({
      ok: false,
      error: 'stale',
    });
    const closed = value(await closeDailyQuestion(me, { attemptId, position: 1 }));
    expect(closed).toEqual({ done: true, reveal });
  });

  it('finishes with the grid, the streak, a standing and three facts, once', async () => {
    const me = await player();
    const { attemptId } = value(await startDaily(me, { ...zone, kind: 'today' }));
    const reveals = await playAll(me, attemptId);
    const result = value(await finishDaily(me, { attemptId }));
    expect(result.kind).toBe('today');
    expect(result.squares).toEqual(reveals.map((r) => r.square));
    expect(result.correctCount).toBe(reveals.filter((r) => r.outcome === 'correct').length);
    expect(result.points).toBe(reveals.reduce((sum, r) => sum + r.points, 0));
    expect(result.streak).toEqual({ current: 1, best: 1, newBest: true });
    expect(result.standing).toEqual({ kind: 'first' });
    expect(result.learned).toHaveLength(3);

    // Opening it again shows the same result: never a second scored attempt.
    const again = value(await finishDaily(me, { attemptId }));
    expect(again.streak?.current).toBe(1);
    expect(again.points).toBe(result.points);

    const home = value(await loadDaily(me, zone));
    expect(home.attempt).toMatchObject({ attemptId, finished: true, next: null });
    expect(home.streak).toMatchObject({ current: 1, playedToday: true });
    // Yesterday was missed, so it can be caught up, without touching the streak.
    expect(home.catchUp).not.toBeNull();
    const catchUp = value(await startDaily(me, { ...zone, kind: 'catchup' }));
    expect(catchUp.kind).toBe('catchup');
    await playAll(me, catchUp.attemptId);
    const caught = value(await finishDaily(me, { attemptId: catchUp.attemptId }));
    expect(caught).toMatchObject({ kind: 'catchup', streak: null, standing: null });
    expect(value(await loadDaily(me, zone)).catchUp).toBeNull();
  });

  it('notes Go deeper and saved facts only on scored questions of your own', async () => {
    const me = await player();
    const other = await player();
    const { attemptId } = value(await startDaily(me, { ...zone, kind: 'today' }));
    value(await openDailyQuestion(me, { attemptId, position: 1 }));
    const note = { attemptId, position: 1, type: 'go_deeper_opened' } as const;
    expect(await noteDaily(me, note)).toEqual({ ok: false, error: 'stale' });
    value(await answerDaily(me, { attemptId, position: 1, choice: 2 }));
    expect(await noteDaily(me, note)).toEqual({ ok: true, value: null });
    expect(await noteDaily(other, note)).toEqual({ ok: false, error: 'stale' });
  });

  it('refuses input the phone would never send', async () => {
    const me = await player();
    expect(await loadDaily(me, { timeZone: 'Mars/Olympus' })).toEqual({
      ok: false,
      error: 'state.error.title',
    });
    expect(await startDaily(me, { ...zone, kind: 'tomorrow' })).toEqual({
      ok: false,
      error: 'state.error.title',
    });
  });
});
