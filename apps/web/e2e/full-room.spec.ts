import { expect, test } from '@playwright/test';
import { BRAWLER_IDS } from '@brainbrawl/contracts';
import { localDb } from './db';
import { createRoom, phone } from './phones';

// A full room (ADR-0018): 30 players fit, the lobby stays readable, and the 31st is turned away.
// Thirty browsers would exhaust a laptop, so 29 guests are added straight to the database and
// only the host and the 31st phone use the screens.

const sql = localDb();
test.afterAll(async () => {
  await sql.end();
});

test('a room holds 30 players and turns the 31st away', async ({ browser }) => {
  const host = await phone(browser);
  const code = await createRoom(host, 'Ada');

  await sql.begin(async (tx) => {
    const [room] = await tx<{ id: string; preset: string }[]>`
      select r.id, p.avatar ->> 'presetId' as preset
      from public.rooms r join public.room_players p on p.id = r.host_player_id
      where r.code = ${code}`;
    const guests = BRAWLER_IDS.filter((id) => id !== room?.preset).slice(0, 29);
    for (const [i, presetId] of guests.entries()) {
      const [user] = await tx<{ id: string }[]>`
        insert into auth.users (id, instance_id, aud, role, is_anonymous, created_at, updated_at)
        values (gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated',
                'authenticated', true, now(), now())
        returning id`;
      await tx`
        insert into public.room_players (room_id, user_id, nickname, nickname_key, avatar)
        values (${room?.id ?? ''}, ${user?.id ?? ''}, ${'Guest ' + String(i + 1)},
                ${'guest ' + String(i + 1)}, ${tx.json({ kind: 'preset', presetId })})`;
    }
  });

  await host.reload();
  await expect(host.getByRole('heading', { name: 'Players 30 / 30' })).toBeVisible();
  const last = host.getByText('Guest 29', { exact: true });
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeVisible();

  const late = await phone(browser);
  await late.goto(`/join/${code}`);
  await expect(late.getByText('This room is full (30 of 30)', { exact: false })).toBeVisible();
});
