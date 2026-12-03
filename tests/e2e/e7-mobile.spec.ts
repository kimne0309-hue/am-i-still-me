/** E7: mobile viewports. Every scene fits: no horizontal overflow, no drift, buttons inside the viewport (qa.md). */
import type { Page } from '@playwright/test';
import type { AppState } from '../../src/core/state';
import { test, expect } from './fixtures/guards';
import { drift, openApp, waitIdle } from './fixtures/app';

const SIZES = [
  { width: 390, height: 844 },
  { width: 375, height: 667 },
] as const;

const SCENES: readonly AppState[] = ['landing', 'offering', 'framing', 'ritual', 'question1', 'secondShip', 'verdict'];

/** Visible buttons whose box leaves the viewport (empty when everything fits). */
async function escapingButtons(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (const b of Array.from(document.querySelectorAll('button'))) {
      const r = b.getBoundingClientRect();
      if (r.width < 1 || r.height < 1 || b.closest('[hidden]')) continue;
      if (getComputedStyle(b).visibility === 'hidden') continue;
      if (r.left < -1 || r.top < -1 || r.right > w + 1 || r.bottom > h + 1) {
        out.push(`${b.className} [${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}]`);
      }
    }
    return out;
  });
}

for (const size of SIZES) {
  test.describe(`E7 mobile ${size.width}×${size.height}`, () => {
    test.use({ viewport: size, hasTouch: true, isMobile: true });

    test('every scene fits the screen', async ({ page }) => {
      test.setTimeout(240_000);
      await openApp(page);
      for (const scene of SCENES) {
        await test.step(scene, async () => {
          if (scene !== 'landing') {
            await page.evaluate((s) => window.__app?.jump(s), scene);
          }
          await waitIdle(page, scene);
          await expect.poll(() => drift(page), { timeout: 30_000 }).toBeLessThanOrEqual(2);
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          expect(overflow, `${scene}: horizontal overflow`).toBeLessThanOrEqual(0);
          expect(await escapingButtons(page), `${scene}: buttons outside the viewport`).toEqual([]);
        });
      }
    });
  });
}
