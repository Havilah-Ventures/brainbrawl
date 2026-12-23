import { expect, test, type Page } from '@playwright/test';
import { createRoom, joinRoom, phone } from './phones';

// The lobby with a host and two players (CLAUDE.md: multiplayer flows are covered by a
// Playwright test with a host and at least two players).

const players = (page: Page) => page.getByRole('heading', { name: /^Players \d+ \/ 30$/ });

test('a host and two players gather; the host removes one, the other leaves', async ({
  browser,
}) => {
  const host = await phone(browser);
  const code = await createRoom(host, 'Ada');
  await expect(host.getByRole('heading', { name: "You're hosting, Ada" })).toBeVisible();
  await expect(host.getByRole('button', { name: 'Show the QR code full screen' })).toBeVisible();
  await expect(host.getByRole('button', { name: 'Need 2 players' })).toBeVisible();

  // Sound is on until the player turns it off, and the phone remembers.
  const sound = host.getByRole('button', { name: 'Sound' });
  await expect(sound).toHaveAttribute('aria-pressed', 'true');
  await sound.click();
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  await host.reload();
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  await sound.click();

  // Each phone picks its own sound style; Classic until changed, and remembered.
  const style = host.getByRole('group', { name: 'Sound style' });
  await expect(style.getByRole('radio', { name: 'Classic' })).toBeChecked();
  await style.getByText('Arcade').click();
  await expect(style.getByRole('radio', { name: 'Arcade' })).toBeChecked();
  await host.reload();
  await expect(style.getByRole('radio', { name: 'Arcade' })).toBeChecked();

  const sam = await phone(browser);
  await joinRoom(sam, code, 'Sam', 'link');
  await expect(sam.getByText('Waiting for Ada to start')).toBeVisible();
  await expect(host.getByText('Sam joined')).toBeVisible();

  const kim = await phone(browser);
  await joinRoom(kim, code, 'Kim', 'code');

  // Everyone sees everyone, live.
  for (const page of [host, sam, kim]) {
    await expect(players(page)).toHaveText('Players 3 / 30');
    await expect(page.getByRole('listitem').filter({ hasText: 'Kim' })).toBeVisible();
  }
  await expect(host.getByRole('button', { name: 'Start game' })).toBeVisible();

  // The host removes Kim, behind a confirm.
  await host.getByRole('button', { name: 'Remove Kim' }).click();
  const dialog = host.getByRole('dialog', { name: 'Remove Kim?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Remove' }).click();
  await expect(
    kim.getByRole('heading', { name: "You've been removed from this room" }),
  ).toBeVisible();
  await expect(players(host)).toHaveText('Players 2 / 30');
  await expect(players(sam)).toHaveText('Players 2 / 30');
  await expect(sam.getByRole('listitem').filter({ hasText: 'Kim' })).toHaveCount(0);

  // Sam leaves, behind a confirm; the host hears about it.
  await sam.getByRole('button', { name: 'Leave room' }).click();
  await sam
    .getByRole('dialog', { name: 'Leave this room?' })
    .getByRole('button', { name: 'Leave' })
    .click();
  await sam.waitForURL(/\/$/);
  await expect(host.getByText('Sam left')).toBeVisible();
  await expect(players(host)).toHaveText('Players 1 / 30');
  await expect(host.getByRole('button', { name: 'Need 2 players' })).toBeVisible();
});

// "Back to your game" (design guide §13.1): the home page offers a way back to a live room. Its
// snapshot code loads only on phones that remember a room, so this checks that lazy path.
test('a player who goes home is offered their game back, and it is gone once they leave', async ({
  browser,
}) => {
  const host = await phone(browser);
  const code = await createRoom(host, 'Ada');
  const sam = await phone(browser);
  await joinRoom(sam, code, 'Sam', 'code');

  await sam.goto('/');
  const back = sam.getByRole('link', { name: `Back to your game in ${code}` });
  await expect(back).toBeVisible();
  await back.click();
  await expect(sam).toHaveURL(new RegExp(`/r/${code}$`));

  await sam.getByRole('button', { name: 'Leave room' }).click();
  await sam
    .getByRole('dialog', { name: 'Leave this room?' })
    .getByRole('button', { name: 'Leave' })
    .click();
  await sam.waitForURL(/\/$/);
  await expect(sam.getByRole('link', { name: /Back to your game/ })).toHaveCount(0);
});
