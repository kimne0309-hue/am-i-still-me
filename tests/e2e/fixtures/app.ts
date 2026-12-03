/**
 * Helpers for e2e flows. They wait for app state (`window.__app.scene` / `busy`), never for time.
 */
import type { Page } from '@playwright/test';
import type { AppState } from '../../../src/core/state';

/** Default query for every e2e test (qa.md). */
export const DEFAULT_QUERY = 'test=1&seed=42&speed=4&sound=0';

/** Open the app with the default test query and wait until the landing entrance has finished. */
export async function openApp(page: Page, query: string = DEFAULT_QUERY): Promise<void> {
  await page.goto(`./?${query}`);
  await waitIdle(page, 'landing');
  // Self-hosted faces load eagerly at startup; wait until they settle so later offline runs fetch nothing.
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}

/**
 * Wait until `scene` is current and no transition is running (input unlocked).
 * `timeout` 0 (default) means the test's own timeout governs, so slow machines only need a longer test timeout.
 */
export async function waitIdle(page: Page, scene: AppState, timeout = 0): Promise<void> {
  await page.waitForFunction((s) => window.__app?.scene === s && !window.__app.busy, scene, { timeout });
}

/** Wait until `scene` is current (a transition into it may still run). */
export async function waitScene(page: Page, scene: AppState, timeout = 0): Promise<void> {
  await page.waitForFunction((s) => window.__app?.scene === s, scene, { timeout });
}

/** Max drift (px) between visible portraits and their slots. */
export async function drift(page: Page): Promise<number> {
  return page.evaluate(() => window.__app?.layoutDrift() ?? Number.POSITIVE_INFINITY);
}

/** Every scene change since load, in order. */
export async function sceneChanges(page: Page): Promise<AppState[]> {
  return page.evaluate(() => window.__app?.sceneChanges() ?? []);
}

/** Scene changes after the first `skip` entries (use a baseline taken earlier). */
export async function sceneChangesSince(page: Page, skip: number): Promise<AppState[]> {
  return (await sceneChanges(page)).slice(skip);
}

/** Text of the ritual counter as "remaining / total" (reads the settled odometer number). */
export async function counterText(page: Page): Promise<string> {
  return page.evaluate(() => {
    const nums = document.querySelectorAll<HTMLElement>('.ritual__odometer .ritual__num');
    const last = nums[nums.length - 1];
    const total = document.querySelector<HTMLElement>('.ritual__total');
    return `${last?.dataset['value'] ?? ''} / ${total?.textContent ?? ''}`;
  });
}
