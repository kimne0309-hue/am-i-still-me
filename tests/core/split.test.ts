import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { flyStagger } from '../../src/core/fx-math';
import { flyBackPlan, flyBackDuration, splitTimeline } from '../../src/core/split';
import { buildReassemblyMap } from '../../src/core/replacement';
import { mulberry32, shuffle } from '../../src/core/rng';

const sizes = fc.constantFrom(4, 6, 8);

describe('flyBackPlan', () => {
  it('flies every piece exactly once, to inverseMap[piece], with non-decreasing delays', () => {
    fc.assert(
      fc.property(sizes, fc.integer({ min: 1, max: 2 ** 31 }), (n, seed) => {
        const total = n * n;
        const rng = mulberry32(seed);
        const order = shuffle(rng, Array.from({ length: total }, (_, i) => i));
        const { map, inverseMap: inv } = buildReassemblyMap(rng, n);
        const plan = flyBackPlan(order, inv, n);
        expect(plan).toHaveLength(total);
        expect(new Set(plan.map((s) => s.piece)).size).toBe(total);
        expect(new Set(plan.map((s) => s.toSlot)).size).toBe(total);
        plan.forEach((s, k) => {
          expect(s.piece).toBe(order[k]);
          expect(s.fromIndex).toBe(s.piece);
          expect(s.toSlot).toBe(inv[s.piece]);
          expect(map[s.toSlot]).toBe(s.piece);
          expect(s.delayMs).toBeCloseTo(k * flyStagger(n), 9);
          if (k > 0) expect(s.delayMs).toBeGreaterThanOrEqual(plan[k - 1]?.delayMs ?? 0);
        });
      }),
    );
  });

  it('lasts (count − 1) · stagger + 620 ms', () => {
    expect(flyBackDuration(16, 4)).toBeCloseTo(15 * 70 + 620, 9);
    expect(flyBackDuration(0, 4)).toBe(620);
  });
});

describe('splitTimeline', () => {
  it('orders captions, question and answers, and unlocks after the last answer', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 40 }), (letters) => {
        const t = splitTimeline(2, letters, 4);
        expect(t.flyAt).toBeGreaterThan(t.introAt);
        expect(t.captionsAt).toEqual([0, 120]);
        expect(t.questionAt).toBeGreaterThan(t.captionsAt[1] ?? 0);
        expect(t.answersAt).toHaveLength(4);
        expect(t.answersAt[0]).toBeGreaterThan(t.questionAt);
        t.answersAt.forEach((a, i) => {
          if (i > 0) expect(a - (t.answersAt[i - 1] ?? 0)).toBe(90);
        });
        expect(t.unlockAt).toBeGreaterThan(t.answersAt[3] ?? 0);
      }),
    );
  });
});
