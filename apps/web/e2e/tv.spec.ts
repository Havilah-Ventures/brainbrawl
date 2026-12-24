import { expect, test, type Page } from '@playwright/test';
import { localDb } from './db';
import { createRoom, joinRoom, phone } from './phones';
import { answer, correctSlot } from './rounds';

// TV and big screen (ADR-0035, design guide §21): a TV shows a pairing code and the host types it;
// a second screen pairs from its QR code (the host's phone opens it) and the host disconnects it;
// the first TV follows the whole game from the same snapshot as the phones, without a seat.

const QUESTIONS = 5;

const sql = localDb();
test.afterAll(async () => {
  await sql.end();
});

/** The 4 digits a TV shows, as its accessible name spells them out. */
async function pairingCode(tv: Page): Promise<string> {
  const code = tv.getByLabel(/^Pairing code/);
  await expect(code).toBeVisible({ timeout: 15_000 });
  return ((await code.getAttribute('aria-label')) ?? '').replace(/\D/g, '');
}

test('a TV pairs with the host and shows a whole game', async ({ browser }) => {
  test.setTimeout(300_000);

  const tv = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tv.goto('/tv');
  await expect(tv.getByRole('heading', { name: 'Show a game on this screen' })).toBeVisible();
  const first = await pairingCode(tv);
  expect(first).toMatch(/^[0-9]{4}$/);

  const host = await phone(browser);
  const code = await createRoom(host, 'Ada', async (page) => {
    await page.getByRole('button', { name: 'Select all' }).click();
    await page.getByText('5', { exact: true }).click();
    await page.getByText('10 s', { exact: true }).click();
  });

  // A wrong code says so, and pairs nothing.
  await host.getByRole('button', { name: 'Show on a big screen' }).click();
  const digits = host.getByLabel('Enter the code on the screen');
  await digits.fill(first === '0000' ? '0001' : '0000');
  await host.getByRole('button', { name: 'Connect the screen' }).click();
  await expect(host.getByRole('alert')).toBeVisible();

  await digits.fill(first);
  await host.getByRole('button', { name: 'Connect the screen' }).click();
  await expect(host.getByRole('button', { name: 'Screen connected' })).toBeVisible();

  // T2: the TV shows how to join, and the players arriving.
  await expect(tv.getByText(code, { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(tv.getByText(/^Join at /)).toBeVisible();
  const sam = await phone(browser);
  await joinRoom(sam, code, 'Sam', 'qr');
  const kim = await phone(browser);
  await joinRoom(kim, code, 'Kim', 'code');
  await expect(tv.getByText('3 players')).toBeVisible();
  await expect(tv.getByText('Kim', { exact: true })).toBeVisible();
  // The screen is not a player: the phones still count three.
  const seated = await sql<{ n: number }[]>`
    select count(*)::int as n from public.room_players p
    join public.rooms r on r.id = p.room_id where r.code = ${code} and p.status = 'active'`;
  expect(seated[0]?.n).toBe(3);

  // A second screen pairs from its QR code: the host's phone opens it and lands in the room.
  const second = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await second.goto('/tv');
  const other = await pairingCode(second);
  await host.goto(`/tv/pair/${other}`);
  await host.waitForURL(new RegExp(`/r/${code}\\?screen=${other}$`));
  await expect(host.getByLabel('Add another screen')).toHaveValue(other, {
    timeout: 15_000,
  });
  await host.getByRole('button', { name: 'Connect the screen' }).click();
  await expect(host.getByRole('button', { name: '2 screens connected' })).toBeVisible();
  await expect(second.getByText(code, { exact: true })).toBeVisible({ timeout: 15_000 });

  // The host disconnects it: that screen goes back to pairing; the first keeps the room.
  await host.getByRole('button', { name: '2 screens connected' }).click();
  await host.getByRole('button', { name: 'Disconnect screen 2' }).click();
  await expect(host.getByRole('button', { name: 'Screen connected' })).toBeVisible();
  await expect(second.getByRole('heading', { name: 'Show a game on this screen' })).toBeVisible({
    timeout: 20_000,
  });
  await expect(tv.getByText(code, { exact: true })).toBeVisible();
  await host.keyboard.press('Escape');

  // P2: pairing quiets every phone of the room (design guide §21), and the host turns on Buttons
  // only, so the question shows on the TV alone.
  await expect(kim.getByRole('button', { name: 'Sound' })).toHaveAttribute('aria-pressed', 'false');
  await host.getByRole('button', { name: 'Screen connected' }).click();
  await host.getByRole('switch', { name: 'Show the question only on the big screen' }).click();
  await expect(
    host.getByRole('switch', { name: 'Show the question only on the big screen' }),
  ).toHaveAttribute('aria-checked', 'true');
  await host.keyboard.press('Escape');

  await host.getByRole('button', { name: 'Start game' }).click();
  const phones = [host, sam, kim];

  for (let no = 1; no <= QUESTIONS; no++) {
    // T3: the TV shows the same question as the phones, with the answered count.
    await expect(
      tv.getByText(`Question ${String(no)} of ${String(QUESTIONS)}`).first(),
    ).toBeVisible({ timeout: 20_000 });
    await expect(tv.getByRole('timer')).toBeVisible({ timeout: 15_000 });
    await expect(tv.getByText('0 of 3 answered')).toBeVisible();
    const right = await correctSlot(sql, code, no);
    if (no === 1) {
      // P1: the phones show big buttons and "Look at the screen"; the TV has the question.
      await expect(kim.getByRole('heading', { name: 'Look at the screen' })).toBeVisible();
    }
    for (const page of phones) {
      await expect(answer(page, right)).toBeVisible({ timeout: 15_000 });
      await answer(page, right).click();
    }
    // T4: the reveal, on the TV too.
    await expect(tv.getByText('3 of 3 got it right')).toBeVisible({ timeout: 15_000 });
    await expect(tv.getByText('Correct', { exact: true })).toBeVisible();
    if (no < QUESTIONS) {
      // T5: the standings, with every player.
      await expect(
        tv.getByText(`After question ${String(no)} of ${String(QUESTIONS)}`),
      ).toBeVisible({ timeout: 20_000 });
    }
  }

  // T6, T7: the podium, then the results with the rematch meter.
  await expect(tv.getByText('Rematch?')).toBeVisible({ timeout: 60_000 });
  await sam.getByRole('button', { name: 'I want a rematch!' }).click();
  await expect(tv.getByText('1 player wants a rematch')).toBeVisible({ timeout: 15_000 });
});
