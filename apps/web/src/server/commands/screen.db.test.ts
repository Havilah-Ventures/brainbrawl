// The screen commands against the local database (pnpm db:start), as the server actions run them
// (ADR-0035, design guide §21). Run by `pnpm db:test`.

import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import type { Avatar } from '@quizcrown/contracts';
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Database } from '../database.types';
import type { CommandContext } from './context';
import { createRoom } from './create-room';
import { joinRoom } from './join-room';
import {
  createScreenLink,
  leaveScreen,
  pairScreen,
  redeemScreenLink,
  screenCode,
  screenCrownMoment,
  screenStatus,
  setButtonsOnly,
  unpairScreen,
} from './screen';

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

const avatar = (presetId: string) => ({ kind: 'preset', presetId }) as Avatar;
const settings = {
  categories: ['general'],
  difficulty: 'mixed',
  questionCount: 5,
  timeLimitMs: 20_000,
  familyFriendly: true,
} as const;

describe('pairing a big screen (ADR-0035)', () => {
  it('pairs by code or one-time link, only by the host, and unpairs', async () => {
    const host = await player();
    const opened = await createRoom(host, { settings, nickname: 'Ada', avatar: avatar('bolt') });
    if (!opened.ok) throw new Error(opened.error);
    const { roomId, code: roomCode } = opened.value;
    const ben = await player();
    await joinRoom(ben, { code: roomCode, nickname: 'Ben', avatar: avatar('hoot') });

    // T1: the TV's code, the same while fresh.
    const tv = await player();
    const shown = await screenCode(tv);
    if (!shown.ok) throw new Error(shown.error);
    expect(shown.value.code).toMatch(/^[0-9]{4}$/);
    expect(await screenCode(tv)).toEqual(shown);
    expect(await screenStatus(tv)).toEqual({ ok: true, value: null });

    // Only the host pairs it; a wrong code says so.
    expect(await pairScreen(ben, { roomId, code: shown.value.code })).toEqual({
      ok: false,
      error: 'stale',
    });
    const wrong = String((Number(shown.value.code) + 1) % 10000).padStart(4, '0');
    expect(await pairScreen(host, { roomId, code: wrong })).toEqual({
      ok: false,
      error: 'screen.error.wrong',
    });
    expect(await pairScreen(host, { roomId, code: '12' })).toEqual({
      ok: false,
      error: 'state.error.title',
    });
    const paired = await pairScreen(host, { roomId, code: shown.value.code });
    if (!paired.ok) throw new Error(paired.error);
    expect(await screenStatus(tv)).toEqual({ ok: true, value: roomCode });

    // A one-time link for a laptop: it works once.
    const laptop = await player();
    expect(await createScreenLink(ben, { roomId })).toEqual({ ok: false, error: 'stale' });
    const link = await createScreenLink(host, { roomId });
    if (!link.ok) throw new Error(link.error);
    expect(link.value.token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(await redeemScreenLink(laptop, { token: link.value.token })).toEqual({
      ok: true,
      value: { code: roomCode },
    });
    expect(await redeemScreenLink(await player(), { token: link.value.token })).toEqual({
      ok: false,
      error: 'screen.error.gone',
    });

    // A third screen is one too many.
    const third = await player();
    const thirdCode = await screenCode(third);
    if (!thirdCode.ok) throw new Error(thirdCode.error);
    expect(await pairScreen(host, { roomId, code: thirdCode.value.code })).toEqual({
      ok: false,
      error: 'screen.error.full',
    });

    // Buttons only is the host's.
    expect(await setButtonsOnly(ben, { roomId, on: true })).toEqual({ ok: false, error: 'stale' });
    expect(await setButtonsOnly(host, { roomId, on: true })).toEqual({ ok: true, value: null });
    const { data: room } = await db
      .from('rooms')
      .select('buttons_only')
      .eq('id', roomId)
      .single()
      .throwOnError();
    expect(room.buttons_only).toBe(true);

    // No crown moment for a game this screen doesn't watch.
    expect(await screenCrownMoment(third, { gameId: randomUUID() })).toEqual({
      ok: false,
      error: 'stale',
    });

    // Disconnect, and leave: back to pairing.
    expect(await unpairScreen(host, { roomId, screenId: paired.value.screenId })).toEqual({
      ok: true,
      value: null,
    });
    expect(await screenStatus(tv)).toEqual({ ok: true, value: null });
    expect(await leaveScreen(laptop)).toEqual({ ok: true, value: null });
    expect(await screenStatus(laptop)).toEqual({ ok: true, value: null });
  });
});
