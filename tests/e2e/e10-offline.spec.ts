/** E10: offline. After load, the whole flow completes with zero requests (qa.md). */
import { test, expect } from './fixtures/guards';
import { openApp } from './fixtures/app';
import { playFlow } from './fixtures/flow';

test('E10 full flow offline makes no requests', async ({ page, context }) => {
  test.setTimeout(300_000);
  await openApp(page);
  await context.setOffline(true);

  const requests: string[] = [];
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('data:') && !url.startsWith('blob:')) requests.push(url);
  });

  await playFlow(page, { size: 6, a1: 'no', a2: 'both' });
  await expect(page.locator('#end-title')).toHaveAttribute('aria-label', 'The Haunting');
  expect(requests).toEqual([]);
});
