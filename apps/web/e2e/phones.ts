import { expect, type Browser, type Page } from '@playwright/test';
import { localDb } from './db';

// Each phone is its own browser context, so each is its own anonymous user.

export async function phone(browser: Browser): Promise<Page> {
  const context = await browser.newContext();
  return context.newPage();
}

/** Creates a room as `name`; `setup` can change the settings before the room opens. */
export async function createRoom(
  page: Page,
  name: string,
  setup?: (page: Page) => Promise<void>,
): Promise<string> {
  await clearRoomLimit();
  await page.goto('/host');
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  if (setup) await setup(page);
  await page.getByRole('button', { name: 'Open the room' }).click();
  await page.waitForURL(/\/r\/[2-9A-Z]{6}$/);
  return page.url().slice(-6);
}

/** Joins through the invite link, or by typing the code as a player reading it off the host. */
export async function joinRoom(
  page: Page,
  code: string,
  name: string,
  via: 'link' | 'qr' | 'code',
): Promise<void> {
  if (via === 'link') {
    await page.goto(`/join/${code}`);
  } else if (via === 'qr') {
    // What the lobby's QR code holds (ADR-0025 referral).
    await page.goto(`/join/${code}?via=qr`);
  } else {
    await page.goto('/join');
    await page.getByLabel('Room code').pressSequentially(code.toLowerCase());
  }
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: 'Join the room' }).click();
  await expect(page.getByRole('heading', { name: `You're in, ${name}.` })).toBeVisible();
}

/**
 * Every test runs from one address, and the suite opens more rooms than one address may in an hour
 * (20, rate-limit.ts). Clears that address window before each new room, in the local database only;
 * the per-user limit still counts, and production keeps both.
 */
async function clearRoomLimit(): Promise<void> {
  const sql = localDb();
  try {
    await sql`delete from public.rate_limits where key like 'create:ip:%'`;
  } finally {
    await sql.end();
  }
}
