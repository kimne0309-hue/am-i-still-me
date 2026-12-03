/** Regression: a tall (phone) photo must cover the whole portrait square, with no background bars at the sides. */
import { test, expect } from './fixtures/guards';
import { openApp, waitIdle } from './fixtures/app';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

/** Share of rows in the middle band whose pixel in column `x` is bright (red channel > 120). */
async function brightShare(page: import('@playwright/test').Page, x: number): Promise<number> {
  return page.evaluate((col) => {
    const src = document.querySelector<HTMLCanvasElement>('[data-portrait="A"] canvas.portrait__canvas');
    if (!src) return -1;
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    const g = c.getContext('2d', { willReadFrequently: true });
    if (!g) return -1;
    g.drawImage(src, 0, 0);
    const y0 = Math.round(src.height * 0.1);
    const y1 = Math.round(src.height * 0.9);
    const d = g.getImageData(col < 0 ? src.width + col : col, y0, 1, y1 - y0).data;
    let bright = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 120) bright++;
    return bright / (d.length / 4);
  }, x);
}

test('a tall photo covers the full portrait square in the ritual', async ({ page }) => {
  test.setTimeout(180_000);
  await openApp(page);
  await page.locator('.landing__begin').click();
  await waitIdle(page, 'offering');
  await page.locator('input[type="file"]').first().setInputFiles('tests/e2e/fixtures/portrait-tall.png');
  await waitIdle(page, 'framing');
  await page.locator('.framing__begin').click();
  await waitIdle(page, 'ritual');

  // The shatter kick moves tiles for a moment; once they rest the edge columns must be image.
  await expect.poll(() => brightShare(page, 2), { timeout: 15_000 }).toBeGreaterThan(0.95);
  await expect.poll(() => brightShare(page, -3), { timeout: 15_000 }).toBeGreaterThan(0.95);

  // REPLACE A PIECE uses the shared primary pill style (not a default browser button).
  const radius = await page.locator('.ritual__replace').evaluate((el) => parseFloat(getComputedStyle(el).borderTopLeftRadius));
  expect(radius).toBeGreaterThanOrEqual(24);
});
