/** E1: happy path on desktop 1280×800 (qa.md). */
import { test, expect } from './fixtures/guards';
import { counterText, drift, openApp, sceneChanges, waitIdle } from './fixtures/app';

test.use({ viewport: { width: 1280, height: 800 } });

test('E1 happy path: landing → … → verdict', async ({ page }) => {
  test.setTimeout(300_000);
  await openApp(page);

  const settledDrift = async (): Promise<void> => {
    await expect.poll(() => drift(page), { timeout: 30_000 }).toBeLessThanOrEqual(2);
  };

  await test.step('landing → offering (BEGIN)', async () => {
    await page.locator('.landing__begin').click();
    await waitIdle(page, 'offering');
  });

  await test.step('offering → framing (the fixture has no UI path, so go() is used)', async () => {
    // Offering only accepts real files (covered by E3). Under ?test=1 the framing screen frames the fixture.
    await page.evaluate(() => window.__app?.go('framing'));
    await waitIdle(page, 'framing');
    await settledDrift();
    const six = page.locator('.size-card[data-size="6"]');
    await six.click();
    await expect(six).toHaveAttribute('aria-checked', 'true');
  });

  await test.step('framing → ritual (BEGIN)', async () => {
    await page.locator('.framing__begin').click();
    await waitIdle(page, 'ritual');
    await settledDrift();
    expect(await counterText(page)).toBe('36 / 36');
  });

  await test.step('3 manual replacements', async () => {
    const replace = page.locator('.ritual__replace');
    for (const left of [35, 34, 33]) {
      await replace.click();
      await expect.poll(() => counterText(page)).toBe(`${left} / 36`);
    }
    await expect(page.locator('.ritual__replace')).toBeEnabled();
    await settledDrift();
  });

  await test.step('auto mode finishes the ritual', async () => {
    await page.locator('.ritual__auto').click();
    await expect(page.locator('.ritual__auto')).toHaveAttribute('aria-checked', 'true');
    await waitIdle(page, 'question1');
    await settledDrift();
  });

  await test.step('question → second ship', async () => {
    await page.locator('.question__yes').click();
    await waitIdle(page, 'secondShip');
    await settledDrift();
  });

  await test.step('second ship → verdict', async () => {
    await page.locator('.ship__answer--ghost').click();
    await waitIdle(page, 'verdict');
    await settledDrift();
    await expect(page.locator('#end-title')).toHaveAttribute('aria-label', 'The Faithful Ghost');
  });

  expect(await sceneChanges(page)).toEqual([
    'landing',
    'offering',
    'framing',
    'preparing',
    'ritual',
    'question1',
    'secondShip',
    'verdict',
  ]);
});
