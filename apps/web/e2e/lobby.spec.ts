import { expect, test, type Browser, type Page } from '@playwright/test';

// The lobby with a host and two players (CLAUDE.md: multiplayer flows are covered by a
// Playwright test with a host and at least two players). Each phone is its own browser
// context, so each is its own anonymous user.

async function phone(browser: Browser): Promise<Page> {
  const context = await browser.newContext();
  return context.newPage();
}

async function createRoom(page: Page, name: string): Promise<string> {
  await page.goto('/host');
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Open the room' }).click();
  await page.waitForURL(/\/r\/[2-9A-Z]{6}$/);
  return page.url().slice(-6);
}

/** Joins through the invite link, or by typing the code as a player reading it off the host. */
async function joinRoom(
  page: Page,
  code: string,
  name: string,
  via: 'link' | 'code',
): Promise<void> {
  if (via === 'link') {
    await page.goto(`/join/${code}`);
  } else {
    await page.goto('/join');
    await page.getByLabel('Room code').pressSequentially(code.toLowerCase());
  }
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: 'Join the room' }).click();
  await expect(page.getByRole('heading', { name: `You're in, ${name}!` })).toBeVisible();
}

const players = (page: Page) => page.getByRole('heading', { name: /^Players \d+ \/ 12$/ });

test('a host and two players gather; the host removes one, the other leaves', async ({
  browser,
}) => {
  const host = await phone(browser);
  const code = await createRoom(host, 'Ada');
  await expect(host.getByRole('heading', { name: "You're hosting, Ada" })).toBeVisible();
  await expect(host.getByRole('img', { name: `QR code to join room ${code}` })).toBeVisible();
  await expect(host.getByRole('button', { name: 'Need 2 players' })).toBeVisible();

  const sam = await phone(browser);
  await joinRoom(sam, code, 'Sam', 'link');
  await expect(sam.getByText('Waiting for Ada to start')).toBeVisible();
  await expect(host.getByText('Sam joined')).toBeVisible();

  const kim = await phone(browser);
  await joinRoom(kim, code, 'Kim', 'code');

  // Everyone sees everyone, live.
  for (const page of [host, sam, kim]) {
    await expect(players(page)).toHaveText('Players 3 / 12');
    await expect(page.getByRole('listitem').filter({ hasText: 'Kim' })).toBeVisible();
  }
  await expect(host.getByRole('button', { name: 'Start brawl' })).toBeVisible();

  // The host removes Kim, behind a confirm.
  await host.getByRole('button', { name: 'Remove Kim' }).click();
  const dialog = host.getByRole('dialog', { name: 'Remove Kim?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Remove' }).click();
  await expect(
    kim.getByRole('heading', { name: "You've been removed from this room" }),
  ).toBeVisible();
  await expect(players(host)).toHaveText('Players 2 / 12');
  await expect(players(sam)).toHaveText('Players 2 / 12');
  await expect(sam.getByRole('listitem').filter({ hasText: 'Kim' })).toHaveCount(0);

  // Sam leaves, behind a confirm; the host hears about it.
  await sam.getByRole('button', { name: 'Leave room' }).click();
  await sam
    .getByRole('dialog', { name: 'Leave this room?' })
    .getByRole('button', { name: 'Leave' })
    .click();
  await sam.waitForURL(/\/$/);
  await expect(host.getByText('Sam left')).toBeVisible();
  await expect(players(host)).toHaveText('Players 1 / 12');
  await expect(host.getByRole('button', { name: 'Need 2 players' })).toBeVisible();
});
