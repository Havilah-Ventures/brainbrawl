import { expect, test } from '@playwright/test';
import { localDb } from './db';
import { createRoom, phone } from './phones';

// Scenes, PR 1 (ADR-0044): the host's Scene setting comes after Pace, starts on the Crown Room,
// and the room and its room_created event both carry it. Only the Crown Room is ready so far.

const sql = localDb();
test.afterAll(async () => {
  await sql.end();
});

test('the host picks the scene, and the room is set in it', async ({ browser }) => {
  const host = await phone(browser);
  const code = await createRoom(host, 'Ada', async (page) => {
    const scene = page.getByRole('group', { name: 'Scene', exact: true });
    await expect(scene.getByRole('radio', { name: 'The Crown Room' })).toBeChecked();
    // Scene comes straight after Pace.
    const legends = await page.locator('legend').allTextContents();
    expect(legends[legends.indexOf('Pace between questions') + 1]).toBe('Scene');
  });
  const [room] = await sql<{ scene: string | null; event: string | null }[]>`
    select m.settings ->> 'scene' as scene, e.payload ->> 'scene' as event
    from public.rooms m join public.game_events e on e.room_id = m.id and e.type = 'room_created'
    where m.code = ${code}`;
  expect(room).toEqual({ scene: 'crownRoom', event: 'crownRoom' });
});
