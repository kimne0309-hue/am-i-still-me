/** E9: leave. Escape opens the dialog; Stay keeps the ritual; Leave goes to the landing for good (qa.md). */
import { test, expect } from './fixtures/guards';
import { openApp, sceneChanges, waitIdle } from './fixtures/app';

test('E9 Escape → Stay keeps the ritual, Escape → Leave returns to landing', async ({ page }) => {
  test.setTimeout(180_000);
  await openApp(page);
  await page.evaluate(() => window.__app?.jump('ritual'));
  await waitIdle(page, 'ritual');

  const overlay = page.locator('.leave-overlay');
  const auto = page.locator('.ritual__auto');
  await auto.click();
  await expect(auto).toHaveAttribute('aria-checked', 'true');

  await page.keyboard.press('Escape');
  await expect(overlay).toBeVisible();
  await page.locator('.leave-dialog__btn--primary').click();
  await expect(overlay).toBeHidden();
  expect(await page.evaluate(() => window.__app?.scene)).toBe('ritual');
  await expect(auto).toHaveAttribute('aria-checked', 'true');

  await page.keyboard.press('Escape');
  await expect(overlay).toBeVisible();
  await page.locator('.leave-dialog__btn:not(.leave-dialog__btn--primary)').click();
  await waitIdle(page, 'landing');
  const changes = (await sceneChanges(page)).length;

  // qa.md: wait 3 s and confirm no stale callback (auto replacement, timers) moved the app.
  await page.waitForTimeout(3000);
  expect(await page.evaluate(() => window.__app?.scene)).toBe('landing');
  expect(await sceneChanges(page)).toHaveLength(changes);
});
