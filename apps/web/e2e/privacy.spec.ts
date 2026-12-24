import { expect, test } from '@playwright/test';

// Privacy (design guide §13.1c): reached from the home screen, it states the 30-day deletion.

test('the home screen links to the privacy page', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Privacy' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2 })).toHaveCount(13);
  await expect(page.getByText('deleted 30 days after the room was last used')).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Crews' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Big screens' })).toBeVisible();
});
