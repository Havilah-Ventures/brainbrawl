// Two people take the 12th place at the same moment (docs/tech/07, "Joining"). join_room locks
// the room row, so the second join waits for the first to commit, then sees the room is full.
// Needs committed data and two connections, so it cleans up after itself instead of rolling back.

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import postgres from 'postgres';
import { afterAll, expect, it } from 'vitest';

const url = process.env['DB_URL'] ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const setup = postgres(url, { max: 1, onnotice: () => undefined });
const a = postgres(url, { max: 1, onnotice: () => undefined });
const b = postgres(url, { max: 1, onnotice: () => undefined });
afterAll(() => Promise.all([setup.end(), a.end(), b.end()]));

const fixtures = await readFile(
  join(import.meta.dirname, '..', 'tests', 'fixtures', 'game.psql'),
  'utf8',
);

function joinAs(tx: postgres.TransactionSql, user: string, name: string, preset: string) {
  return tx`select public.join_room(${user}, 'C7C7C7', ${name}, ${name.toLowerCase()},
              ${tx.json({ kind: 'preset', presetId: preset })})`;
}

it('the 30-player limit holds when two people join at once', async () => {
  await setup.unsafe(fixtures);
  const users = (await setup`select pg_temp.new_user() as id from generate_series(1, 31)`).map(
    (r) => String(r['id']),
  );
  const [host, last1, last2] = [users[0] ?? '', users[29] ?? '', users[30] ?? ''];
  try {
    const [room] = await setup`select pg_temp.new_room('C7C7C7', ${host}) as id`;
    for (const [i, user] of users.slice(1, 29).entries()) {
      await setup`select pg_temp.add_player(${String(room?.['id'])}, ${user}, ${'Player ' + String(i)}, ${'p' + String(i)})`;
    }

    let bSettled = false;
    let bJoin: Promise<unknown> = Promise.resolve();
    await a.begin(async (tx) => {
      await tx`set local role service_role`;
      await joinAs(tx, last1, 'First', 'first');
      // A holds the room lock until it commits; B must wait for it.
      bJoin = b
        .begin(async (t) => {
          await t`set local role service_role`;
          await joinAs(t, last2, 'Second', 'second');
        })
        .finally(() => (bSettled = true));
      bJoin.catch(() => undefined);
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(bSettled).toBe(false);
    });
    await expect(bJoin).rejects.toThrow('join.error.full');
    const [count] =
      await setup`select count(*)::int as n from public.room_players rp join public.rooms r on r.id = rp.room_id
                               where r.code = 'C7C7C7' and rp.status = 'active'`;
    expect(count?.['n']).toBe(30);
  } finally {
    await setup`delete from public.rooms where code = 'C7C7C7'`;
    await setup`delete from auth.users where id = any(${users}::uuid[])`;
  }
});
