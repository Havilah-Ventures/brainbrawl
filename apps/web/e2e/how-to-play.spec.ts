import { expect, test } from '@playwright/test';

// How to play (design guide §13.1b): reached from the home screen, six steps, and a way into a game.

test('the home screen explains the game in six steps', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'How to play' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'How to play' })).toBeVisible();

  const steps = page.getByRole('list').first().getByRole('listitem');
  await expect(steps).toHaveCount(6);
  await expect(steps.nth(3)).toContainText('1,000 points, plus up to 500 more');
  await expect(page.getByText('Joining late?')).toBeVisible();

  await page.getByRole('link', { name: 'Join game' }).click();
  await expect(page).toHaveURL(/\/join$/);
});
