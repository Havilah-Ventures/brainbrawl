import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { localDb } from './db';

// Get news (ADR-0019): adults join the mailing list from the home screen, apart from play. The
// address is stored with where it came from and nothing that points to a player.

const sql = localDb();

/** Set E2E_SHOTS to a folder to keep screenshots for a visual check. */
async function shot(page: Page, name: string) {
  const dir = process.env.E2E_SHOTS;
  if (dir) await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
}
test.afterAll(async () => {
  await sql`delete from public.mailing_list where email like 'e2e-news-%@example.com'`;
  await sql.end();
});

test('an adult joins the mailing list from the home screen', async ({ page }) => {
  const email = `e2e-news-${randomUUID()}@example.com`;
  await page.goto('/');
  await page.getByRole('link', { name: 'Get news' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Get news' })).toBeVisible();

  const submit = page.getByRole('button', { name: 'Sign me up' });
  await page.getByLabel('Email').fill('not an email');
  await expect(submit).toBeDisabled();
  await page.getByLabel("I'm 18 or over").check();
  await page.getByLabel(/Send me news about Quiz Crown/).check();
  await submit.click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Check your email address.' }),
  ).toBeVisible();
  await expect(page.getByLabel('Email')).toHaveAttribute('aria-invalid', 'true');

  await page.getByLabel('Email').fill(email.toUpperCase());
  await page.getByLabel('Country (optional)').selectOption({ label: 'Ghana' });
  await shot(page, 'news-form');
  await submit.click();
  await expect(page.getByRole('heading', { name: "You're on the list" })).toBeVisible();
  await shot(page, 'news-done');

  const rows = await sql`select country, consent_version, source, confirmed_at
    from public.mailing_list where email = ${email}`;
  expect(rows).toEqual([
    { country: 'GH', consent_version: 'v1', source: 'home', confirmed_at: null },
  ]);
});

test('the privacy page explains the list and links to it', async ({ page }) => {
  await page.goto('/privacy');
  await expect(page.getByRole('link', { name: 'info@havilahtec.com' })).toHaveAttribute(
    'href',
    'mailto:info@havilahtec.com',
  );
  await expect(page.getByRole('heading', { level: 2, name: 'News by email' })).toBeVisible();
  await page.getByRole('link', { name: 'Get news' }).click();
  await expect(page).toHaveURL(/\/news\?from=privacy$/);
});
