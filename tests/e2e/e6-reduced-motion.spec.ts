/** E6: reduced motion. The full flow with 36 manual replacements completes (qa.md). */
import { test, expect } from './fixtures/guards';
import { openApp } from './fixtures/app';
import { playFlow } from './fixtures/flow';

test.use({ reducedMotion: 'reduce' });

test('E6 reduced motion: full flow with 36 manual replacements', async ({ page }) => {
  test.setTimeout(300_000);
  await openApp(page);
  await playFlow(page, { size: 6, manual: 36, a1: 'yes', a2: 'ghost' });
  await expect(page.locator('#end-title')).toHaveAttribute('aria-label', 'The Faithful Ghost');
});
