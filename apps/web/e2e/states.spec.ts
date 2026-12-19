import { expect, test } from '@playwright/test';
import { localDb } from './db';
import { createRoom, joinRoom, phone } from './phones';

// The system states a room can end in (design guide §14): a room that closes after two idle
// hours, and a phone that has no network when it loads the room.

const sql = localDb();
test.afterAll(async () => {
  await sql.end();
});

test('a room closed for idling says so on every phone, and after a reload', async ({ browser }) => {
  const host = await phone(browser);
  const code = await createRoom(host, 'Ada');
  const sam = await phone(browser);
  await joinRoom(sam, code, 'Sam', 'link');

  // Two idle hours pass, and the scheduled job runs.
  await sql`update public.rooms set last_activity_at = now() - interval '3 hours'
            where code = ${code} and status <> 'closed'`;
  await sql`select internal.close_idle_rooms()`;

  for (const page of [host, sam]) {
    await expect(page.getByRole('heading', { name: 'This room has closed' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Create game' })).toBeVisible();
  }
  await sam.reload();
  await expect(sam.getByRole('heading', { name: 'This room has closed' })).toBeVisible();
});

test('a phone with no network waits, and comes back by itself', async ({ browser }) => {
  const first = await phone(browser);
  await createRoom(first, 'Ada');
  const url = first.url();
  const network = first.context();
  await first.close();

  // The phone opens the room again, and the network drops just as the room loads.
  let dropped = false;
  await network.route('**/rest/v1/rpc/get_room_snapshot', async (route) => {
    if (dropped) return route.fallback();
    dropped = true;
    await network.setOffline(true);
    await route.abort('internetdisconnected');
  });
  const host = await network.newPage();
  await host.goto(url, { waitUntil: 'commit' });
  await expect(host.getByRole('heading', { name: "You're offline" })).toBeVisible();

  // Back online: the room loads without a tap.
  await network.unrouteAll();
  await network.setOffline(false);
  await expect(host.getByRole('heading', { name: "You're offline" })).toBeHidden();
  await expect(host.getByRole('heading', { name: "You're hosting, Ada" })).toBeVisible();
});
