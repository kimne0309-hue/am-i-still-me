/** Top bar spacing: scene content keeps clear of the fixed mute (top-left) and leave (top-right) buttons on phones. */
import type { Page } from '@playwright/test';
import type { AppState } from '../../src/core/state';
import { test, expect } from './fixtures/guards';
import { openApp, waitIdle } from './fixtures/app';

const SIZES = [
  { width: 390, height: 844 },
  { width: 375, height: 667 },
] as const;

/** Scenes that show the leave button. */
const SCENES: readonly AppState[] = ['offering', 'framing', 'ritual', 'question1', 'secondShip', 'verdict'];

/** Minimum clear space (px) between the top bar and the first content element. */
const MIN_GAP = 16;

interface TopBarMetrics {
  /** Bottom edge of the lower of the mute and leave buttons (-1 when neither is visible). */
  barBottom: number;
  /** Top edge of the highest visible element inside the current scene (-1 when none). */
  contentTop: number;
  /** Bottom edge of the lowest visible button inside the current scene. */
  lastButtonBottom: number;
  viewportHeight: number;
  overflowX: number;
}

/** Measure the top bar and the current scene's content. */
async function measure(page: Page): Promise<TopBarMetrics> {
  return page.evaluate(() => {
    const visible = (el: Element): DOMRect | null => {
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return null;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none') return null;
      return r;
    };
    let barBottom = -1;
    for (const sel of ['.mute-btn', '.leave-btn']) {
      const el = document.querySelector(sel);
      const r = el ? visible(el) : null;
      if (r) barBottom = Math.max(barBottom, r.bottom);
    }
    let contentTop = Number.POSITIVE_INFINITY;
    let lastButtonBottom = -1;
    const scene = Array.from(document.querySelectorAll('[data-scene]')).find((s) => !s.hasAttribute('hidden'));
    for (const el of Array.from(scene?.querySelectorAll('*') ?? [])) {
      const r = visible(el);
      if (!r || Number(getComputedStyle(el).opacity) < 0.05) continue;
      contentTop = Math.min(contentTop, r.top);
      if (el.tagName === 'BUTTON') lastButtonBottom = Math.max(lastButtonBottom, r.bottom);
    }
    return {
      barBottom,
      contentTop: Number.isFinite(contentTop) ? contentTop : -1,
      lastButtonBottom,
      viewportHeight: window.innerHeight,
      overflowX: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
}

for (const size of SIZES) {
  test.describe(`Top bar spacing ${size.width}×${size.height}`, () => {
    test.use({ viewport: size, hasTouch: true, isMobile: true });

    test('scene content clears the mute and leave buttons', async ({ page }) => {
      test.setTimeout(240_000);
      await openApp(page);
      for (const scene of SCENES) {
        await test.step(scene, async () => {
          await page.evaluate((s) => window.__app?.jump(s), scene);
          await waitIdle(page, scene);
          const m = await measure(page);
          expect(m.barBottom, `${scene}: top bar visible`).toBeGreaterThan(0);
          expect(m.contentTop, `${scene}: content found`).toBeGreaterThanOrEqual(0);
          expect(m.contentTop - m.barBottom, `${scene}: gap below the top bar`).toBeGreaterThanOrEqual(MIN_GAP);
          expect(m.overflowX, `${scene}: horizontal overflow`).toBeLessThanOrEqual(0);
          expect(m.lastButtonBottom, `${scene}: last button inside the viewport`).toBeLessThanOrEqual(
            m.viewportHeight,
          );
        });
      }
    });
  });
}
