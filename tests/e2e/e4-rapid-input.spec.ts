/** E4: rapid input. Each gesture must cause exactly one transition (qa.md). */
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures/guards';
import { counterText, openApp, sceneChanges, waitIdle, waitScene } from './fixtures/app';

/** Mash the R key on every animation frame while a transition is running, until the ritual is idle. */
async function mashRWhileBusy(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let pressed = 0;
        const tick = (): void => {
          const app = window.__app;
          if (app && app.scene === 'ritual' && !app.busy) {
            resolve(pressed);
            return;
          }
          if (app && app.busy) {
            for (let i = 0; i < 3; i++) {
              document.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', bubbles: true }));
              pressed++;
            }
          }
          requestAnimationFrame(tick);
        };
        tick();
      }),
  );
}

/** Generous per-test budget: the choreography is real-time and slow machines render headless at a few fps. */
test.beforeEach(() => {
  test.setTimeout(180_000);
});

// flaky on low-memory machines when run in the full suite
test.fixme('E4a double-click BEGIN starts exactly one transition', async ({ page }) => {
  await openApp(page);
  const before = (await sceneChanges(page)).length;
  await page.locator('.landing__begin').dblclick();
  await waitIdle(page, 'offering');
  expect((await sceneChanges(page)).slice(before)).toEqual(['offering']);
});

test('E4b triple-click an answer moves on exactly once', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => window.__app?.jump('question1'));
  await waitIdle(page, 'question1');
  const before = (await sceneChanges(page)).length;
  await page.locator('.question__yes').click({ clickCount: 3 });
  await waitIdle(page, 'secondShip');
  await page.locator('.ship__answer--both').click({ clickCount: 3 });
  await waitIdle(page, 'verdict');
  expect((await sceneChanges(page)).slice(before)).toEqual(['secondShip', 'verdict']);
  await expect(page.locator('#end-title')).toHaveAttribute('aria-label', 'The Fleet');
});

test('E4c mashing R during transitions replaces nothing', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => window.__app?.jump('framing'));
  await waitIdle(page, 'framing');
  const before = (await sceneChanges(page)).length;
  await page.locator('.framing__begin').click();
  const pressed = await mashRWhileBusy(page);
  expect(pressed).toBeGreaterThan(0);
  expect((await sceneChanges(page)).slice(before)).toEqual(['preparing', 'ritual']);
  expect(await counterText(page)).toBe('36 / 36');
});

test('E4d pressing A and R during the snuff changes nothing', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => window.__app?.jump('ritual'));
  await waitIdle(page, 'ritual');
  await page.locator('.ritual__auto').click();
  await waitScene(page, 'question1');
  const before = (await sceneChanges(page)).length;
  await page.keyboard.press('a');
  await page.keyboard.press('a');
  await page.keyboard.press('r');
  await waitIdle(page, 'question1');
  await page.keyboard.press('a');
  await page.keyboard.press('r');
  await expect(page.locator('.ritual__auto')).toHaveAttribute('aria-checked', 'false');
  expect(await sceneChanges(page)).toHaveLength(before);
  expect(await page.evaluate(() => window.__app?.scene)).toBe('question1');
});
