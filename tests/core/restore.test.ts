/**
 * Tests for src/core/restore.ts (T8 Restore, T7 Rewind, new-run seed).
 * Validates: Requirements 11.1, 11.2 — P9 restoreOrder.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { restoreOrder, replacementOrder } from '../../src/core/replacement';
import { mulberry32 } from '../../src/core/rng';
import {
  REWIND_UI,
  freshSeed,
  restoreIntervalMs,
  restoreIntervals,
  restorePlan,
  rewindSchedule,
} from '../../src/core/restore';

describe('restore intervals', () => {
  it('starts at 380 ms and floors at 70 ms', () => {
    expect(restoreIntervalMs(0)).toBe(380);
    expect(restoreIntervalMs(500)).toBe(70);
  });

  it('is non-increasing and never below 70 ms', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 200 }), (n) => {
        const xs = restoreIntervals(n);
        expect(xs).toHaveLength(n);
        for (let i = 0; i < xs.length; i++) {
          expect(xs[i]).toBeGreaterThanOrEqual(70);
          if (i > 0) expect(xs[i]).toBeLessThanOrEqual(xs[i - 1]);
        }
      }),
    );
  });
});

describe('restorePlan', () => {
  it('is the reverse of the replacement order, a permutation, with sparks on every 3rd', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100000 }), fc.constantFrom(4, 6, 8), (seed, n) => {
        const order = replacementOrder(mulberry32(seed), n);
        const plan = restorePlan(order);
        expect(plan.map((s) => s.piece)).toEqual(restoreOrder(order));
        expect([...plan.map((s) => s.piece)].sort((a, b) => a - b)).toEqual(
          Array.from({ length: n * n }, (_, i) => i),
        );
        plan.forEach((s, j) => {
          expect(s.spark).toBe((j + 1) % 3 === 0);
          expect(s.count).toBe(j + 1);
          expect(s.waitMs).toBeGreaterThanOrEqual(70);
        });
      }),
    );
  });
});

describe('rewind schedule', () => {
  it('staggers by 45 ms and ends 440 ms after the last start', () => {
    const s = rewindSchedule(4);
    expect(s.delays).toEqual([0, 45, 90, 135]);
    expect(s.totalMs).toBe(135 + REWIND_UI.durMs);
    expect(rewindSchedule(0).totalMs).toBe(0);
  });
});

describe('freshSeed', () => {
  it('is never 0 and never equals the previous seed', () => {
    fc.assert(
      fc.property(fc.integer(), fc.integer(), (prev, entropy) => {
        const s = freshSeed(prev, entropy);
        expect(s).toBeGreaterThan(0);
        expect(s).not.toBe(prev >>> 0);
      }),
    );
  });
});
