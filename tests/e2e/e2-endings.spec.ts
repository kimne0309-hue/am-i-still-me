/** E2: all 8 endings via jump('question1') + answers (qa.md, design.md §6). */
import { test, expect } from './fixtures/guards';
import { openApp, waitIdle } from './fixtures/app';

type A1 = 'yes' | 'no';
type A2 = 'ghost' | 'reassembled' | 'neither' | 'both';

interface Row {
  readonly a1: A1;
  readonly a2: A2;
  readonly title: string;
}

/** design.md §6 titles, written out independently of src/core/endings.ts. */
const ROWS: readonly Row[] = [
  { a1: 'yes', a2: 'ghost', title: 'The Faithful Ghost' },
  { a1: 'yes', a2: 'reassembled', title: 'The Contradiction' },
  { a1: 'yes', a2: 'neither', title: 'The Vanishing' },
  { a1: 'yes', a2: 'both', title: 'The Fleet' },
  { a1: 'no', a2: 'ghost', title: 'The Stranger You Became' },
  { a1: 'no', a2: 'reassembled', title: 'The Old Planks' },
  { a1: 'no', a2: 'neither', title: 'Nobody in the Mirror' },
  { a1: 'no', a2: 'both', title: 'The Haunting' },
];

for (const row of ROWS) {
  test(`E2 ending ${row.a1} / ${row.a2}: ${row.title}`, async ({ page }) => {
    test.setTimeout(180_000);
    await openApp(page);

    await page.evaluate(() => window.__app?.jump('question1'));
    await waitIdle(page, 'question1');
    await page.locator(`.question__${row.a1}`).click();
    await waitIdle(page, 'secondShip');
    await page.locator(`.ship__answer--${row.a2}`).click();
    await waitIdle(page, 'verdict');

    const title = page.locator('#end-title');
    await expect(title).toHaveAttribute('aria-label', row.title);
    const wound = row.a1 === 'no' && row.a2 === 'neither';
    if (wound) await expect(title).toHaveClass(/end-title--wound/);
    else await expect(title).not.toHaveClass(/end-title--wound/);
    await expect(page.locator('.end-title--wound')).toHaveCount(wound ? 1 : 0);
  });
}
