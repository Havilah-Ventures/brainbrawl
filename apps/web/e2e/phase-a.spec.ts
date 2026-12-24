import { expect, test, type Browser, type Page } from '@playwright/test';
import { localDb } from './db';
import { createRoom, joinRoom } from './phones';
import { answer, correctSlot } from './rounds';

// Phase A playtest fixes on a 390 × 700 phone, with two players and 16-character nicknames
// (docs/product/phase-a.md): no rank movement on the first standings (B3), award cards that
// show the whole avatar and name (B2), a centred two-player podium (B5), Rematch visible
// without scrolling (B6), and Host your own game for guests (ADR-0028). Set E2E_SHOTS to a
// folder to keep screenshots for a visual check (B4).

const QUESTIONS = 5;
const PHONE = { width: 390, height: 700 };
const HOST = 'Wonderful Wizard';
const GUEST = 'Marvellous Magic';

const sql = localDb();
test.afterAll(async () => {
  await sql.end();
});

async function smallPhone(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 2 });
  return context.newPage();
}

async function shot(page: Page, name: string) {
  const dir = process.env.E2E_SHOTS;
  if (dir) await page.screenshot({ path: `${dir}/${name}.png` });
}

test('Phase A fixes on a small phone with long names', async ({ browser }) => {
  test.setTimeout(180_000);

  const host = await smallPhone(browser);
  const code = await createRoom(host, HOST, async (page) => {
    await page.getByText('5', { exact: true }).click();
    await page.getByText('10 s', { exact: true }).click();
  });
  const guest = await smallPhone(browser);
  await joinRoom(guest, code, GUEST, 'link');
  await host.getByRole('button', { name: 'Start game' }).click();

  for (let no = 1; no <= QUESTIONS; no++) {
    for (const page of [host, guest]) {
      await expect(page.getByText(`Question ${String(no)}`, { exact: true })).toBeVisible({
        timeout: 15_000,
      });
    }
    const right = await correctSlot(sql, code, no);
    await answer(host, right).click();
    await expect(host.getByText('Locked', { exact: true })).toBeVisible();
    // The guest misses question 1, so the first standings are not a tie.
    await answer(guest, no === 1 ? (right + 1) % 4 : right).click();
    if (no === QUESTIONS) break; // no standings after the last question (ADR-0034)

    await expect(host.getByRole('heading', { name: 'Standings' })).toBeVisible({
      timeout: 10_000,
    });
    if (no === 1) {
      // B3: nobody had a rank before question 1, so nobody moved.
      const board = host.getByRole('list', { name: 'Standings' });
      await expect(board.getByLabel(/^(up|down) \d+$/)).toHaveCount(0);
      await host.waitForTimeout(800); // let the rows settle before the screenshot
      await shot(host, 'b4-standings-q1');
    }
    if (no === 2) {
      await host.waitForTimeout(800);
      await shot(host, 'b4-standings-q2');
    }
  }

  // B5: with two players the podium is centred on the screen.
  await expect(host.getByText('Crown winner')).toBeVisible({ timeout: 15_000 });
  const podium = host.getByRole('listitem', { name: /^1st:/ }).locator('xpath=..');
  await host.waitForTimeout(3_400); // every pedestal has risen
  const box = await podium.boundingBox();
  expect(box).not.toBeNull();
  if (box) expect(Math.abs(box.x + box.width / 2 - PHONE.width / 2)).toBeLessThan(4);
  await shot(host, 'b5-podium-two-players');

  // B2: each award card shows the whole avatar and the winner's name, inside the card.
  await expect(host.getByRole('heading', { name: 'Awards' })).toBeVisible({ timeout: 15_000 });
  const brainiac = host.getByRole('listitem').filter({ hasText: 'Brainiac' });
  await expect(brainiac).toContainText(`You (${HOST})`);
  await expect(brainiac).toHaveCSS('opacity', '1');
  const cardBox = await brainiac.boundingBox();
  const avatarBox = await brainiac
    .getByRole('img')
    .or(brainiac.locator('svg'))
    .last()
    .boundingBox();
  const nameBox = await brainiac.getByText(`You (${HOST})`).boundingBox();
  expect(cardBox && avatarBox && nameBox).toBeTruthy();
  if (cardBox && avatarBox && nameBox) {
    for (const inner of [avatarBox, nameBox]) {
      expect(inner.y).toBeGreaterThanOrEqual(cardBox.y);
      expect(inner.y + inner.height).toBeLessThanOrEqual(cardBox.y + cardBox.height);
      expect(inner.x + inner.width).toBeLessThanOrEqual(cardBox.x + cardBox.width);
    }
  }
  await shot(host, 'b2-awards');

  // B6: Rematch comes first and is on screen without scrolling, for the host and the guest.
  for (const [page, name] of [
    [host, /^Start rematch/],
    [guest, 'I want a rematch!'],
  ] as const) {
    await expect(page.getByRole('list', { name: 'Final standings' })).toBeVisible({
      timeout: 20_000,
    });
    await page.evaluate(() => {
      window.scrollTo(0, 0);
    });
    await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
  }
  // Every room recruits (ADR-0028): a guest, never the host, can host their own game, in view.
  await expect(guest.getByRole('link', { name: 'Host your own game' })).toBeInViewport({
    ratio: 1,
  });
  await expect(host.getByRole('link', { name: 'Host your own game' })).toHaveCount(0);
  // The mailing list (ADR-0019) is a quiet link for everyone, after Rematch and Host your own.
  for (const page of [host, guest]) {
    await expect(page.getByRole('link', { name: 'Get Quiz Crown news by email' })).toHaveAttribute(
      'href',
      '/news?from=results',
    );
  }
  await shot(host, 'b6-results-host');
  await shot(guest, 'b6-results-guest');

  // B6: the rating sends on two taps, with no comment.
  await guest
    .getByRole('group', { name: 'How fun was that?' })
    .getByText('4', { exact: true })
    .click();
  await guest
    .getByRole('group', { name: 'Would you play again with this group?' })
    .getByText('Yes', { exact: true })
    .click();
  await expect(guest.getByText('Thanks! That helps us make Quiz Crown better.')).toBeVisible();

  // The guest hosts their own game: their name is remembered, and the room is recorded as
  // recruited by a room (ADR-0025).
  await guest.getByRole('link', { name: 'Host your own game' }).click();
  await guest.waitForURL(/\/host\?via=room$/);
  await expect(guest.getByLabel('Your name')).toHaveValue(GUEST);
  await guest.getByRole('button', { name: 'Next', exact: true }).click();
  await guest.getByRole('button', { name: 'Open the room' }).click();
  await guest.waitForURL(/\/r\/[2-9A-Z]{6}$/);
  const [created] = await sql<{ referral: string | null }[]>`
    select e.referral from public.game_events e join public.rooms m on m.id = e.room_id
    where m.code = ${guest.url().slice(-6)} and e.type = 'room_created'`;
  expect(created?.referral).toBe('room');
});

// B1: an invite link previews as "Join my game" with its room code, and only a well-formed code
// is ever drawn.
test('an invite link has its own preview, with the code and nothing else', async ({ request }) => {
  const page = await (await request.get('/join/K7RX4M')).text();
  expect(page).toContain('<meta property="og:title" content="Join my Quiz Crown game"/>');
  expect(page).toContain('Room code K7RX4M. Play on your phone: no app, no sign-up.');
  const image = /<meta property="og:image" content="([^"]+)"/.exec(page)?.[1];
  expect(image).toBeTruthy();
  const png = await request.get(new URL(image ?? '').pathname + new URL(image ?? '').search);
  expect(png.status()).toBe(200);
  expect(png.headers()['content-type']).toBe('image/png');

  // A malformed code draws nothing, so a link can't put its own text in the image.
  expect((await request.get('/og/invite/HELLO0')).status()).toBe(404);
  expect((await request.get('/og/invite/%3Cb%3EHI%3C%2Fb%3E')).status()).toBe(404);
});
