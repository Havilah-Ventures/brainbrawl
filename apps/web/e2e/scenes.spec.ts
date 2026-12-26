import { expect, test } from '@playwright/test';
import { localDb } from './db';
import { createRoom, joinRoom, phone } from './phones';

// Scenes (ADR-0044): the host's Scene setting comes after Pace and starts on the Crown Room; the
// room and its room_created event carry the pick, and every phone in the lobby shows that scene.
// Its music plays on the host's phone; players' phones stay silent unless they turn it on.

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

test('every scene can be picked, and the lobby shows it to each phone', async ({ browser }) => {
  const host = await phone(browser);
  const code = await createRoom(host, 'Ada', async (page) => {
    const scene = page.getByRole('group', { name: 'Scene', exact: true });
    for (const name of ['The Crown Room', 'The Library', 'The Observatory', 'The Night Garden']) {
      await expect(scene.getByRole('radio', { name })).toBeAttached();
    }
    await scene.getByText('The Library', { exact: true }).click();
    await expect(scene.getByRole('radio', { name: 'The Library' })).toBeChecked();
  });
  const player = await phone(browser);
  await joinRoom(player, code, 'Grace', 'link');

  for (const page of [host, player]) {
    const backdrop = page.locator('[data-scene]');
    await expect(backdrop).toHaveAttribute('data-scene', 'library');
    // Decorative: hidden from screen readers.
    await expect(backdrop).toHaveAttribute('aria-hidden', 'true');
    await expect(backdrop.locator('img')).toHaveAttribute(
      'src',
      /\/brand\/scenes\/library\/room-phone\.webp$/,
    );
  }
  const [room] = await sql<{ scene: string | null }[]>`
    select settings ->> 'scene' as scene from public.rooms where code = ${code}`;
  expect(room).toEqual({ scene: 'library' });
});

test("music plays on the host's phone, and players' phones stay silent until they choose it", async ({
  browser,
}) => {
  const host = await phone(browser);
  const code = await createRoom(host, 'Ada');
  const player = await phone(browser);
  await joinRoom(player, code, 'Grace', 'link');

  const music = (page: typeof host) => page.locator('html').getAttribute('data-music');
  await expect.poll(() => music(host)).toBe('on');
  await expect.poll(() => music(player)).toBe('off');
  await expect(host.getByRole('button', { name: 'Music', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const toggle = player.getByRole('button', { name: 'Music', exact: true });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');

  // Grace turns it on for herself: remembered on her phone, and recorded.
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => music(player)).toBe('on');
  expect(await player.evaluate(() => localStorage.getItem('qc.music'))).toBe('on');
  await expect
    .poll(async () => {
      const rows = await sql<{ payload: { on: boolean; role: string; screen: boolean } }[]>`
        select e.payload from public.game_events e join public.rooms m on m.id = e.room_id
        where m.code = ${code} and e.type = 'music_toggled'`;
      return rows.map((r) => r.payload);
    })
    .toEqual([{ on: true, role: 'player', screen: false }]);
});
