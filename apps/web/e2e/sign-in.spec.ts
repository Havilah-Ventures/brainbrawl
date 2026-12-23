import { expect, test, type Page } from '@playwright/test';
import { localDb } from './db';
import { phone } from './phones';

// Signing in with Google (ADR-0036, design guide §19). Nothing signs in with Google on this
// machine: the test follows the app to Google's door, then stands in for Google by marking the
// guest as signed in, as a successful link would, and carries on from the way back.

const thisYear = new Date().getUTCFullYear();

/** This phone's user id, from its session cookie (base64 JSON, possibly in chunks). */
async function userIdOf(page: Page): Promise<string> {
  const cookies = await page.context().cookies();
  const parts = cookies
    .filter((c) => /^sb-.*-auth-token(\.\d+)?$/.test(c.name))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((c) => c.value)
    .join('');
  const json = Buffer.from(parts.replace(/^base64-/, ''), 'base64url').toString('utf8');
  return (JSON.parse(json) as { user: { id: string } }).user.id;
}

async function answerAge(page: Page, country: string, year: number) {
  await expect(page.getByRole('heading', { level: 1, name: 'Before you sign in' })).toBeVisible();
  // Choices made before the page has hydrated are reset by it: choose again until they hold.
  const go = page.getByRole('button', { name: 'Continue' });
  await expect(async () => {
    await page.getByLabel('Your country').selectOption(country);
    await page.getByLabel('The year you were born').selectOption(String(year));
    await expect(go).toBeEnabled({ timeout: 1000 });
  }).toPass();
  await go.click();
}

test('a guest signs in with Google, names the account, renames it and deletes it', async ({
  browser,
}) => {
  const page = await phone(browser);
  // A guest first: the Daily signs a new phone in.
  await page.goto('/daily');
  await expect(page.getByRole('button', { name: "Play today's Daily" })).toBeVisible();
  const userId = await userIdOf(page);

  await page.goto('/account');
  await expect(page.getByRole('heading', { name: 'Keep it with an account' })).toBeVisible();
  // Google's door: stop there and check the app linked this guest with Quiz Crown's client.
  let google: URL | null = null;
  await page.route('https://accounts.google.com/**', async (route) => {
    google = new URL(route.request().url());
    await route.fulfill({ status: 200, contentType: 'text/html', body: '<p>Google</p>' });
  });
  await page.getByRole('link', { name: 'Sign in with Google' }).click();
  await answerAge(page, 'GB', 1990);
  await expect(page.getByText('Google', { exact: true })).toBeVisible();
  expect((google as URL | null)?.searchParams.get('client_id')).toBe(
    'quiz-crown-local.apps.googleusercontent.com',
  );

  // Google said yes: the same user, no longer a guest.
  const db = localDb();
  try {
    await db`update auth.users set is_anonymous = false, email = ${`${userId}@test.invalid`}
             where id = ${userId}`;
    await page.goto('/account/name');
    await expect(page.getByRole('heading', { level: 1, name: 'Your display name' })).toBeVisible();
    await page.getByLabel('Display name').fill('Ada');
    await page.getByRole('button', { name: 'Done' }).click();

    await expect(page.getByRole('heading', { level: 2, name: 'Ada' })).toBeVisible();
    await expect(page.getByText(`Signed in with Google · ${userId}@test.invalid`)).toBeVisible();
    const [account] = await db`select country, birth_year from public.accounts
                               where user_id = ${userId}`;
    expect(account).toEqual({ country: 'GB', birth_year: 1990 });

    await page.getByRole('button', { name: 'Change display name' }).click();
    await page.getByLabel('Display name').fill('Bea');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Bea' })).toBeVisible();

    await page.getByRole('button', { name: 'Delete my account' }).click();
    const dialog = page.getByRole('dialog', { name: 'Delete your account?' });
    await expect(dialog.getByRole('button', { name: 'Keep it' })).toBeFocused();
    await dialog.getByRole('button', { name: 'Delete' }).click();
    await expect(page).toHaveURL(/\/$/);
    const left = await db`select 1 from auth.users where id = ${userId}`;
    expect(left).toHaveLength(0);
  } finally {
    await db.end();
  }
});

test('too young: a calm message, remembered on this phone', async ({ browser }) => {
  const page = await phone(browser);
  await page.goto('/account/sign-in');
  await answerAge(page, 'DE', thisYear - 15);
  const message =
    'You can keep playing as a guest, and move your progress to a new phone with a move code.';
  await expect(page.getByText(message)).toBeVisible();
  await page.reload();
  await expect(page.getByText(message)).toBeVisible();
  await expect(page.getByLabel('Your country')).toHaveCount(0);
});

test('a Google account that already has a Quiz Crown account offers to sign in to it', async ({
  browser,
}) => {
  const page = await phone(browser);
  await page.goto('/auth/callback?error=server_error&error_code=identity_already_exists');
  await expect(
    page.getByRole('heading', {
      name: 'This Google account belongs to another Quiz Crown account.',
    }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in to it' })).toBeVisible();
  await page.getByRole('link', { name: 'Cancel' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Your progress' })).toBeVisible();
});
