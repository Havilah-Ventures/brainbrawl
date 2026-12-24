import { expect, test, type Page } from '@playwright/test';
import { localDb } from './db';
import { phone } from './phones';

// Moving to a new phone (ADR-0036, design guide §19): a streak follows its player with a code and
// no personal data; the old phone can take it back; a wrong code does nothing.

async function playTheDaily(page: Page) {
  await page.goto('/daily');
  await page.getByRole('button', { name: "Play today's Daily" }).click();
  for (let i = 1; i <= 7; i++) {
    if (i > 1) {
      await page.getByRole('button', { name: i === 7 ? 'Last question' : 'Next question' }).click();
    }
    // Only a question has the timer: the reveal before it also has Leave.
    await expect(page.getByRole('timer')).toBeVisible();
    await page.keyboard.press(String(((i + 1) % 4) + 1));
    await expect(
      page.getByRole('button', { name: /Next question|Last question|See my result/ }),
    ).toBeVisible();
  }
  await page.getByRole('button', { name: 'See my result' }).click();
  await expect(page.getByRole('heading', { level: 1, name: / of seven$/ })).toBeVisible();
}

/** Opens Your progress from Home and shows a move code; returns it. */
async function showMoveCode(page: Page): Promise<string> {
  await page.goto('/');
  // Home's top link reads as the streak once today's Daily is in (ADR-0043).
  await page.getByRole('link', { name: /^(Your progress|\d+ day streak)$/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Your progress' })).toBeVisible();
  await page.getByRole('button', { name: 'Move to a new phone' }).click();
  await expect(page.getByRole('dialog', { name: 'Move to a new phone?' })).toBeVisible();
  await page.getByRole('button', { name: 'Show my move code' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Your move code' })).toBeVisible();
  await expect(page.getByText('This phone has stepped aside')).toBeVisible();
  const shown =
    (await page.getByText(/^[2-9A-HJKMNPR-Z]{5} [2-9A-HJKMNPR-Z]{5}$/).textContent()) ?? '';
  return shown.replace(' ', '');
}

test('a streak moves to a new phone with a code, and the old phone learns it', async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const oldPhone = await phone(browser);
  await playTheDaily(oldPhone);
  await oldPhone.goto('/account');
  await expect(oldPhone.getByText('1-day streak')).toBeVisible();
  const code = await showMoveCode(oldPhone);

  const newPhone = await phone(browser);
  await newPhone.goto(`/move#${code}`);
  await expect(newPhone.getByLabel('Move code')).toHaveValue(code);
  await newPhone.getByRole('button', { name: 'Move here' }).click();
  await expect(newPhone.getByText('Welcome back. Your 1-day streak is here.')).toBeVisible();
  await newPhone.getByRole('button', { name: 'Go to Home' }).click();
  await newPhone.goto('/account');
  await expect(newPhone.getByText('1-day streak')).toBeVisible();

  // The old phone sees the move was used, and starts fresh.
  await expect(oldPhone.getByText("Done: you're now playing on your other phone.")).toBeVisible({
    timeout: 15_000,
  });
  const db = localDb();
  try {
    const [move] =
      await db`select used_at from public.identity_moves order by created_at desc limit 1`;
    expect(move?.used_at).not.toBeNull();
  } finally {
    await db.end();
  }
});

test('the old phone takes its move back, and a wrong code does nothing', async ({ browser }) => {
  const page = await phone(browser);
  await page.goto('/daily');
  await expect(page.getByRole('button', { name: "Play today's Daily" })).toBeVisible();
  await showMoveCode(page);
  await page.getByRole('button', { name: 'Keep it on this phone' }).click();
  await expect(page.getByRole('button', { name: 'Move to a new phone' })).toBeVisible();

  const other = await phone(browser);
  await other.goto('/move');
  await other.getByLabel('Move code').fill('ABCDE FGHJK');
  await expect(other.getByLabel('Move code')).toHaveValue('ABCDEFGHJK');
  await other.getByRole('button', { name: 'Move here' }).click();
  await expect(
    other.getByText("That code didn't work. Check it, or make a new one on your old phone."),
  ).toBeVisible();
});
