/** E8: restore → begin again → second run. Memory is released and the seed changes (qa.md). */
import { test, expect } from './fixtures/guards';
import { counterText, openApp, waitIdle } from './fixtures/app';
import { playFlow } from './fixtures/flow';

test('E8 restore, begin again, second run with a fresh seed', async ({ page }) => {
  test.setTimeout(300_000);
  // No seed= in the query: the seed is regenerated on every new run.
  await openApp(page, 'test=1&speed=4&sound=0');

  await playFlow(page, { size: 4 });
  const seedLink = page.locator('.verdict__seed-link');
  const firstSeed = await seedLink.textContent();
  expect(firstSeed).toBeTruthy();

  await page.locator('.verdict__restore').click();
  await waitIdle(page, 'restored');
  await page.locator('.restore__again').click();
  await waitIdle(page, 'landing');

  const memory = await page.evaluate(() => window.__app?.liveCanvases());
  expect(memory?.perRunArea).toBe(0);
  expect(memory?.tracked).toEqual([]);

  await page.locator('.landing__begin').click();
  await waitIdle(page, 'offering');
  await page.evaluate(() => window.__app?.go('framing'));
  await waitIdle(page, 'framing');
  await page.locator('.size-card[data-size="4"]').click();
  await page.locator('.framing__begin').click();
  await waitIdle(page, 'ritual');
  expect(await counterText(page)).toBe('16 / 16');

  await page.evaluate(() => window.__app?.jump('verdict'));
  await waitIdle(page, 'verdict');
  expect(await seedLink.textContent()).not.toBe(firstSeed);
});
