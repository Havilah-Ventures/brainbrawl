import { expect, test } from '@playwright/test';
import { createRoom } from './phones';

// ADR-0034 and ADR-0043: the lobby's QR code fits under the code on every phone, down to 320 px,
// and a tap shows it full screen.

for (const width of [320, 375, 390]) {
  test(`the QR code fits a ${String(width)} px phone and opens full screen`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width, height: 700 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    const host = await context.newPage();
    const code = await createRoom(host, 'Ada');

    const open = host.getByRole('button', { name: 'Show the QR code full screen' });
    await expect(open).toBeVisible();
    const box = await open.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.width).toBeGreaterThanOrEqual(88); // still scannable
    }
    // The code is whole, not cut or wrapped.
    const value = host.getByText(code, { exact: true }).first();
    const codeBox = await value.boundingBox();
    expect(codeBox).not.toBeNull();
    if (codeBox && box) {
      expect(codeBox.x).toBeGreaterThanOrEqual(0);
      expect(codeBox.x + codeBox.width).toBeLessThanOrEqual(width);
      expect(codeBox.y + codeBox.height).toBeLessThanOrEqual(box.y);
    }
    await expect(host.locator('body')).toHaveJSProperty('scrollWidth', width);

    await open.click();
    const dialog = host.getByRole('dialog', { name: `QR code to join room ${code}` });
    await expect(dialog).toBeVisible();
    const big = await dialog
      .getByRole('img', { name: `QR code to join room ${code}` })
      .boundingBox();
    expect(big?.width ?? 0).toBeGreaterThan(width * 0.8);
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toBeHidden();
    await expect(open).toBeFocused();
    await context.close();
  });
}
