/** Shared flow helper for E6, E8 and E10: landing → … → verdict through the real UI. */
import type { Page } from '@playwright/test';
import { expect } from './guards';
import { counterText, waitIdle } from './app';

/** Options for {@link playFlow}. */
export interface FlowOptions {
  /** Grid size to pick on the framing screen. */
  readonly size: 4 | 6 | 8;
  /** Finish the ritual with this many manual replacements instead of auto mode (0 = auto). */
  readonly manual?: number;
  /** Answer 1 button suffix. */
  readonly a1?: 'yes' | 'no';
  /** Answer 2 button suffix. */
  readonly a2?: 'ghost' | 'reassembled' | 'neither' | 'both';
}

/** Click through the app from the landing screen to the verdict. */
export async function playFlow(page: Page, opts: FlowOptions): Promise<void> {
  const { size, manual = 0, a1 = 'yes', a2 = 'ghost' } = opts;
  const total = size * size;
  await page.locator('.landing__begin').click();
  await waitIdle(page, 'offering');
  // The offering screen only accepts real files (covered by E3); go() frames the fixture.
  await page.evaluate(() => window.__app?.go('framing'));
  await waitIdle(page, 'framing');
  await page.locator(`.size-card[data-size="${size}"]`).click();
  await page.locator('.framing__begin').click();
  await waitIdle(page, 'ritual');
  if (manual > 0) {
    const replace = page.locator('.ritual__replace');
    for (let i = 1; i < manual; i++) {
      await replace.click();
      await expect.poll(() => counterText(page), { timeout: 30_000 }).toBe(`${total - i} / ${total}`);
      await expect(replace).toBeEnabled();
    }
    await replace.click();
  } else {
    await page.locator('.ritual__auto').click();
  }
  await waitIdle(page, 'question1');
  await page.locator(`.question__${a1}`).click();
  await waitIdle(page, 'secondShip');
  await page.locator(`.ship__answer--${a2}`).click();
  await waitIdle(page, 'verdict');
}
