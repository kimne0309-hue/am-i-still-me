/** Regression: after RESTORE ME one portrait remains, the counter sits above it, nothing overlaps (390×844, touch). */
import { test, expect } from './fixtures/guards';
import { drift, openApp, waitIdle } from './fixtures/app';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

for (const answer of ['both', 'reassembled', 'neither'] as const) {
  test(`restore layout after answering "${answer}"`, async ({ page }) => {
    test.setTimeout(180_000);
    await openApp(page);
    await page.evaluate(() => window.__app?.jump('secondShip'));
    await waitIdle(page, 'secondShip');
    await page.locator(`.ship__answer--${answer}`).click();
    await waitIdle(page, 'verdict');
    await page.locator('.verdict__restore').click();
    await waitIdle(page, 'restored');

    const info = await page.evaluate(() => {
      const visible = Array.from(document.querySelectorAll<HTMLElement>('[data-portrait]')).filter(
        (el) => !el.hidden && parseFloat(getComputedStyle(el).opacity) > 0.01,
      );
      const a = document.querySelector<HTMLElement>('[data-portrait="A"]')?.getBoundingClientRect();
      const c = document.querySelector<HTMLElement>('[data-scene="restoring"] .ritual__counter')?.getBoundingClientRect();
      const b = document.querySelector<HTMLElement>('.restore__again')?.getBoundingClientRect();
      return {
        keys: visible.map((el) => el.dataset['portrait']),
        a: a ? { top: a.top, bottom: a.bottom } : null,
        c: c ? { top: c.top, bottom: c.bottom } : null,
        b: b ? { top: b.top, bottom: b.bottom, left: b.left, right: b.right } : null,
        vw: window.innerWidth,
        vh: window.innerHeight,
      };
    });

    expect(info.keys).toEqual(['A']);
    expect(info.a).not.toBeNull();
    expect(info.c).not.toBeNull();
    expect(info.c!.bottom).toBeLessThanOrEqual(info.a!.top + 1);
    expect(await drift(page)).toBeLessThanOrEqual(2);
    expect(info.b).not.toBeNull();
    expect(info.b!.top).toBeGreaterThanOrEqual(0);
    expect(info.b!.bottom).toBeLessThanOrEqual(info.vh);
    expect(info.b!.left).toBeGreaterThanOrEqual(0);
    expect(info.b!.right).toBeLessThanOrEqual(info.vw);
  });
}
