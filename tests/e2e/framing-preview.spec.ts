/** Regression: on a phone, the framing screen shows the portrait preview (wrapper A over its slot, canvas drawn). */
import { test, expect } from './fixtures/guards';
import { drift, openApp, waitIdle } from './fixtures/app';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test('framing BEGIN button is styled as a primary pill', async ({ page }) => {
  test.setTimeout(120_000);
  await openApp(page);
  await page.locator('.landing__begin').click();
  await waitIdle(page, 'offering');
  await page.locator('input[type="file"]').first().setInputFiles('tests/e2e/fixtures/portrait.jpg');
  await waitIdle(page, 'framing');

  const begin = page.locator('.framing__begin');
  await expect(begin).toBeVisible();
  const s = await begin.evaluate((el) => {
    const cs = getComputedStyle(el);
    return {
      radius: parseFloat(cs.borderTopLeftRadius),
      transform: cs.textTransform,
      font: cs.fontFamily,
      height: el.getBoundingClientRect().height,
    };
  });
  expect(s.radius).toBeGreaterThanOrEqual(24);
  expect(s.transform).toBe('uppercase');
  expect(s.font).toContain('Inter');
  expect(s.height).toBeGreaterThanOrEqual(48);
});

test('framing shows the portrait preview after uploading a photo', async ({ page }) => {
  test.setTimeout(120_000);
  await openApp(page);
  await page.locator('.landing__begin').click();
  await waitIdle(page, 'offering');
  await page.locator('input[type="file"]').first().setInputFiles('tests/e2e/fixtures/portrait.jpg');
  await waitIdle(page, 'framing');

  const wrapper = page.locator('[data-portrait="A"]');
  await expect(wrapper).toBeVisible();
  await expect.poll(() => drift(page), { timeout: 30_000 }).toBeLessThanOrEqual(2);
  const box = await wrapper.boundingBox();
  expect(box?.width ?? 0).toBeGreaterThan(0);
  expect(box?.height ?? 0).toBeGreaterThan(0);

  const painted = await page.evaluate(() => {
    const src = document.querySelector<HTMLCanvasElement>('[data-portrait="A"] canvas.portrait__canvas');
    if (!src) return false;
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const g = c.getContext('2d', { willReadFrequently: true });
    if (!g) return false;
    g.drawImage(src, 0, 0, 32, 32);
    const d = g.getImageData(0, 0, 32, 32).data;
    for (let i = 0; i < d.length; i += 4) {
      if (Math.abs(d[i] - 7) > 6 || Math.abs(d[i + 1] - 7) > 6 || Math.abs(d[i + 2] - 11) > 6) return true;
    }
    return false;
  });
  expect(painted).toBe(true);
});
