import { expect, test, type Page } from '@playwright/test';
import { phone } from './phones';

// The Daily (ADR-0024, design guide §16): Home → seven questions → result, on one phone. The
// pace is the player's: each reveal waits for Next. Leaving keeps the attempt for later today.

async function answerNext(page: Page, key: string) {
  await expect(page.getByRole('button', { name: 'Leave the Daily' })).toBeVisible();
  await page.keyboard.press(key);
  await expect(page.getByRole('button', { name: /Next question|See my result/ })).toBeVisible();
}

test('a player plays the Daily, leaves halfway, carries on and sees one result', async ({
  browser,
}) => {
  const page = await phone(browser);
  await page.goto('/daily');
  await expect(page.getByRole('heading', { level: 1, name: "Today's Daily" })).toBeVisible();
  await page.getByRole('button', { name: "Play today's Daily" }).click();

  // Question 1: keys answer, the reveal shows the right answer and the world card, and waits.
  await expect(page.getByText(/Question 1 of 7/)).toBeVisible();
  await answerNext(page, '1');
  await expect(page.getByRole('button', { name: /correct answer/ })).toBeVisible();
  await expect(page.getByText('The world so far today')).toBeVisible();
  await expect(page.getByText('The timer waits while you read')).toBeVisible();

  await page.getByRole('button', { name: 'Next question' }).click();
  await answerNext(page, '2');

  // Leave from question 3, then come back to it from Home.
  await page.getByRole('button', { name: 'Next question' }).click();
  await page.getByRole('button', { name: 'Leave the Daily' }).click();
  await expect(page.getByRole('dialog', { name: 'Leave the Daily?' })).toBeVisible();
  await page.getByRole('button', { name: 'Leave', exact: true }).click();
  await expect(page.getByText('Question 3 of 7 next')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Carry on' }).click();
  await expect(page.getByText(/Question 3 of 7/)).toBeVisible();
  await expect(page.getByRole('list', { name: /^Question 3 of 7\. So far: / })).toBeVisible();

  await answerNext(page, '3');
  for (const key of ['4', '1', '2', '3']) {
    await page.getByRole('button', { name: 'Next question' }).click();
    if (key === '3') await expect(page.getByText(/Question 7 of 7 · World stumper/i)).toBeVisible();
    await answerNext(page, key);
  }
  await page.getByRole('button', { name: 'See my result' }).click();

  // The result: the score, the grid read as a sentence, the streak and three facts.
  await expect(page.getByRole('heading', { level: 1, name: /^[0-7]\/7$/ })).toBeVisible();
  await expect(page.getByRole('list', { name: /^Your Daily: / })).toBeVisible();
  await expect(page.getByText('1 day streak', { exact: true }).first()).toBeAttached();
  await expect(page.getByText('3 things you learned today')).toBeVisible();
  const save = page.getByRole('button', { name: 'Save to your facts' }).first();
  await save.click();
  await expect(page.getByRole('button', { name: 'Saved to your facts' })).toHaveCount(1);

  // Home shows the played grid; opening it again shows the same result, not a new attempt.
  await page.getByRole('button', { name: 'Back to the Daily' }).click();
  await expect(page.getByRole('button', { name: 'See your result' })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'See your result' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^[0-7]\/7$/ })).toBeVisible();
});
