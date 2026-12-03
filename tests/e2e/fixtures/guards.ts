/**
 * Shared e2e fixture (qa.md conventions). Every test listens for console errors/warnings,
 * uncaught page errors and any request outside the app origin (other than data: / blob:).
 * Any hit fails the test at teardown, with a message listing everything that was seen.
 */
import { test as base, expect } from '@playwright/test';

/** Collected problems of one test. */
export interface Guards {
  /** Console errors and warnings, uncaught page errors, and foreign requests (human readable). */
  readonly problems: string[];
}

/** `test` with an automatic guard fixture. Use this instead of the plain Playwright `test`. */
export const test = base.extend<{ guards: Guards }>({
  guards: [
    async ({ page, baseURL }, use) => {
      const problems: string[] = [];
      const origin = new URL(baseURL ?? 'http://localhost:4173/').origin;

      page.on('console', (msg) => {
        const type = msg.type();
        if (type === 'error' || type === 'warning') {
          const loc = msg.location();
          problems.push(`console.${type}: ${msg.text()} (${loc.url}:${loc.lineNumber})`);
        }
      });
      page.on('pageerror', (err) => {
        problems.push(`pageerror: ${err.message}`);
      });
      page.on('request', (req) => {
        const url = req.url();
        if (url.startsWith(origin) || url.startsWith('data:') || url.startsWith('blob:')) return;
        problems.push(`foreign request: ${req.method()} ${url}`);
      });

      await use({ problems });

      expect(problems, `unexpected console output, page errors or network requests:\n${problems.join('\n')}`).toEqual(
        [],
      );
    },
    { auto: true },
  ],
});

export { expect };
