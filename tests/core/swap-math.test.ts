import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  columnPan,
  fillTemplate,
  isPoeticTurn,
  liftRotationSign,
  remaining,
  shouldAnnounce,
  swapTimings,
} from '../../src/core/swap-math';

const GRIDS = fc.constantFrom(4, 6, 8);

describe('swap-math', () => {
  it('timings match motion.md M13', () => {
    const n = swapTimings(false);
    expect([n.flipDelayMs, n.flipOutMs, n.landDelayMs, n.sparks, n.wobble]).toEqual([110, 105, 60, 9, -0.55]);
    const f = swapTimings(true);
    expect([f.flipDelayMs, f.flipOutMs, f.landDelayMs, f.sparks, f.wobble]).toEqual([60, 70, 30, 5, -0.3]);
  });

  it('columnPan stays in [-0.6, 0.6], is monotonic and symmetric', () => {
    fc.assert(
      fc.property(GRIDS, (n) => {
        for (let c = 0; c < n; c++) {
          const p = columnPan(c, n);
          expect(p).toBeGreaterThanOrEqual(-0.6 - 1e-9);
          expect(p).toBeLessThanOrEqual(0.6 + 1e-9);
          expect(columnPan(c, n) + columnPan(n - 1 - c, n)).toBeCloseTo(0, 9);
          if (c > 0) expect(p).toBeGreaterThan(columnPan(c - 1, n));
        }
      }),
    );
  });

  it('liftRotationSign is negative on the left half and positive on the right', () => {
    fc.assert(
      fc.property(GRIDS, (n) => {
        for (let c = 0; c < n; c++) expect(liftRotationSign(c, n)).toBe(c < n / 2 ? -1 : 1);
      }),
    );
  });

  it('shouldAnnounce fires every 5th piece and on the last, never more often', () => {
    fc.assert(
      fc.property(GRIDS, (n) => {
        const total = n * n;
        let lastAnnounced = 0;
        for (let k = 1; k <= total; k++) {
          if (shouldAnnounce(k, total)) {
            expect(k % 5 === 0 || k === total).toBe(true);
            expect(k - lastAnnounced).toBeGreaterThanOrEqual(1);
            lastAnnounced = k;
          } else {
            expect(k % 5 === 0 || k === total).toBe(false);
          }
        }
        expect(shouldAnnounce(total, total)).toBe(true);
        expect(shouldAnnounce(0, total)).toBe(false);
      }),
    );
  });

  it('remaining counts down to zero and never goes negative', () => {
    expect(remaining(36, 0)).toBe(36);
    expect(remaining(36, 12)).toBe(24);
    expect(remaining(16, 99)).toBe(0);
  });

  it('every 4th replacement is poetic', () => {
    expect([1, 2, 3, 4, 8, 9].map(isPoeticTurn)).toEqual([false, false, false, true, true, false]);
  });

  it('fillTemplate replaces placeholders and keeps unknown ones', () => {
    expect(fillTemplate('Piece {k} · row {r}', { k: 3, r: 2 })).toBe('Piece 3 · row 2');
    expect(fillTemplate('{x}', {})).toBe('{x}');
  });
});
