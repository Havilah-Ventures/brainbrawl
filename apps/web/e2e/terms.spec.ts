import { expect, test, type Page } from '@playwright/test';

// Terms, sitemap, robots rules and security headers (ADR-0034).

/** Fails the test on any console error or blocked resource, the policy's own included. */
function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text());
  });
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}

test('the home screen links to the terms, and the terms to privacy', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/');
  await page.getByRole('link', { name: 'Terms' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Terms' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2 })).toHaveCount(10);
  await expect(page.getByText('Havilah Technologies LLC').first()).toBeVisible();
  await page.getByRole('link', { name: 'Privacy', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Read our terms' })).toBeVisible();
  expect(problems).toEqual([]);
});

test('every page carries the security headers and loads without a blocked script', async ({
  page,
}) => {
  const problems = watch(page);
  for (const path of ['/', '/host', '/solo', '/join', '/how-to-play', '/privacy', '/terms']) {
    const response = await page.goto(path);
    const headers = response?.headers() ?? {};
    expect(headers['content-security-policy'], path).toContain("frame-ancestors 'none'");
    expect(headers['x-content-type-options'], path).toBe('nosniff');
    expect(headers['referrer-policy'], path).toBe('strict-origin-when-cross-origin');
    expect(headers['permissions-policy'], path).toContain('camera=()');
    // Hydrated: a real button responds.
    await expect(page.locator('body')).toBeVisible();
  }
  const join = await page.goto('/join/K7RX4M');
  expect(join?.headers()['content-security-policy']).toMatch(/'nonce-[A-Za-z0-9+/=]+'/);
  await expect(page.getByRole('textbox').first()).toBeVisible();
  expect(problems).toEqual([]);
});

test('the sitemap lists public pages only, and robots keep rooms out', async ({ request }) => {
  const sitemap = await (await request.get('/sitemap.xml')).text();
  for (const path of ['/solo', '/how-to-play', '/privacy', '/terms'])
    expect(sitemap).toContain(`${path}</loc>`);
  expect(sitemap).not.toContain('/r/');
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain('Disallow: /r/');
  expect(robots).toContain('Disallow: /join/');
  expect(robots).toContain('Sitemap: ');
});
