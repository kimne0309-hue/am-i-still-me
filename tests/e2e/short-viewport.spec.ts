/** Short viewports (960×540 desktop, phone landscape): no overlap between text and buttons, nothing outside the screen. */
import type { Page } from '@playwright/test';
import type { AppState } from '../../src/core/state';
import { test, expect } from './fixtures/guards';
import { drift, openApp, waitIdle } from './fixtures/app';

const SCENES: readonly AppState[] = ['landing', 'offering', 'framing', 'ritual', 'question1', 'secondShip', 'verdict'];

const TEXT_SELECTOR = [
  'h1',
  'h2',
  'h3',
  'p',
  '.question__text',
  '.ship__question',
  '.ship__intro',
  '.verdict__title',
  '.verdict__body',
  '.ritual__counter',
].join(',');

interface Box {
  name: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface Report {
  overlaps: string[];
  outside: string[];
  questionVsAnswers: string[];
  overflowX: number;
}

/** Measure visible buttons and text in the current scene, plus the fixed mute/leave buttons. */
async function inspect(page: Page, textSel: string): Promise<Report> {
  return page.evaluate((sel) => {
    const visible = (el: Element): boolean => {
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4 || el.closest('[hidden]')) return false;
      const cs = getComputedStyle(el);
      return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) >= 0.05;
    };
    const box = (el: Element): Box => {
      const r = el.getBoundingClientRect();
      const name = `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0] ?? ''}`;
      return { name, left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    };
    const hit = (a: Box, b: Box): boolean =>
      a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    const fmt = (b: Box): string =>
      `${b.name}[${Math.round(b.left)},${Math.round(b.top)},${Math.round(b.right)},${Math.round(b.bottom)}]`;

    const scene = Array.from(document.querySelectorAll('[data-scene]')).find((s) => !s.hasAttribute('hidden'));
    const buttons = Array.from(document.querySelectorAll('button')).filter(visible).map(box);
    const texts = Array.from(scene?.querySelectorAll(sel) ?? [])
      .filter(visible)
      .filter((el) => !el.querySelector(sel))
      .map(box);
    const all = [...buttons, ...texts];
    const overlaps: string[] = [];
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i];
        const b = all[j];
        if (a && b && hit(a, b)) overlaps.push(`${fmt(a)} x ${fmt(b)}`);
      }
    }
    const w = window.innerWidth;
    const h = window.innerHeight;
    const outside = all
      .filter((b) => b.left < -1 || b.top < -1 || b.right > w + 1 || b.bottom > h + 1)
      .map(fmt);
    const q = scene?.querySelector('.question__text');
    const qBox = q && visible(q) ? box(q) : null;
    const questionVsAnswers = qBox
      ? Array.from(scene?.querySelectorAll('.question__answer') ?? [])
          .filter(visible)
          .map(box)
          .filter((b) => hit(qBox, b))
          .map((b) => `${fmt(b)} vs ${fmt(qBox)}`)
      : [];
    return {
      overlaps,
      outside,
      questionVsAnswers,
      overflowX: document.documentElement.scrollWidth - w,
    };
  }, textSel);
}

/** Run the checks for the current scene. */
async function check(page: Page, scene: string): Promise<void> {
  await expect.poll(() => drift(page), { timeout: 30_000 }).toBeLessThanOrEqual(2);
  const r = await inspect(page, TEXT_SELECTOR);
  expect(r.questionVsAnswers, `${scene}: question text vs answers`).toEqual([]);
  expect(r.overlaps, `${scene}: overlapping buttons/text`).toEqual([]);
  expect(r.outside, `${scene}: outside the viewport`).toEqual([]);
  expect(r.overflowX, `${scene}: horizontal overflow`).toBeLessThanOrEqual(0);
}

const SIZES = [
  { name: '960×540 desktop', viewport: { width: 960, height: 540 }, mobile: false },
  { name: '844×390 landscape phone', viewport: { width: 844, height: 390 }, mobile: true },
] as const;

for (const size of SIZES) {
  test.describe(`Short viewport ${size.name}`, () => {
    test.use({ viewport: size.viewport, hasTouch: size.mobile, isMobile: size.mobile });

    test('every scene fits without overlap', async ({ page }) => {
      test.setTimeout(300_000);
      await openApp(page);
      for (const scene of SCENES) {
        await test.step(scene, async () => {
          if (scene !== 'landing') await page.evaluate((s) => window.__app?.jump(s), scene);
          await waitIdle(page, scene);
          await check(page, scene);
        });
      }
      await test.step('restored', async () => {
        await page.locator('.verdict__restore').click();
        await waitIdle(page, 'restored');
        await check(page, 'restored');
      });
    });
  });
}
