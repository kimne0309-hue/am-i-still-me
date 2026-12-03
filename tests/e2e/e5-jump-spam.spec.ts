/** E5: jump spam. 7 jumps 120 ms apart must end idle on the last target (qa.md). */
import { test, expect } from './fixtures/guards';
import { drift, openApp, sceneChanges, waitIdle } from './fixtures/app';
import type { AppState } from '../../src/core/state';

const TARGETS: readonly AppState[] = [
  'offering',
  'framing',
  'ritual',
  'question1',
  'secondShip',
  'verdict',
  'ritual',
];

test('E5 7 jumps 120 ms apart end idle on the last target', async ({ page }) => {
  test.setTimeout(180_000);
  await openApp(page);
  for (const name of TARGETS) {
    // The 120 ms gap IS the test input here, not flow control.
    await page.evaluate((n) => {
      void window.__app?.jump(n);
    }, name);
    await page.waitForTimeout(120);
  }
  await waitIdle(page, 'ritual');
  await expect.poll(() => drift(page), { timeout: 30_000 }).toBeLessThanOrEqual(2);
  // Stale sequences of the earlier jumps must not move the scene afterwards
  // (observation window, like E9's "wait 3 s, scene stays").
  const settled = (await sceneChanges(page)).length;
  await page.waitForTimeout(3_000);
  expect(await sceneChanges(page)).toHaveLength(settled);
  expect(await page.evaluate(() => window.__app?.scene)).toBe('ritual');
  expect(await page.evaluate(() => window.__app?.busy)).toBe(false);
});
