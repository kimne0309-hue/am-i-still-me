import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { farthestCornerDistance, inkRevealRadius, inkRingDiameter } from '../../src/core/ink-drop-math';

describe('ink drop math', () => {
  it('center of a 300x400 viewport reaches the corner at 250', () => {
    expect(farthestCornerDistance(150, 200, 300, 400)).toBeCloseTo(250, 9);
  });

  it('top-left origin reaches the opposite corner', () => {
    expect(farthestCornerDistance(0, 0, 300, 400)).toBeCloseTo(500, 9);
  });

  it('ring diameter and reveal radius follow the spec', () => {
    expect(inkRingDiameter(100)).toBe(260);
    expect(inkRevealRadius(100)).toBe(130);
  });

  it('Rmax covers every viewport corner for any in-viewport origin', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 3000 }),
        fc.integer({ min: 1, max: 3000 }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (w, h, fx, fy) => {
          const x = fx * w;
          const y = fy * h;
          const r = farthestCornerDistance(x, y, w, h);
          for (const [cx, cy] of [[0, 0], [w, 0], [0, h], [w, h]]) {
            expect(Math.hypot(cx - x, cy - y)).toBeLessThanOrEqual(r + 1e-9);
          }
        },
      ),
    );
  });
});
