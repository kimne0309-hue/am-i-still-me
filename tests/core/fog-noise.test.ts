import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  FOG_MAX_ALPHA,
  fogAlpha,
  fogDensity,
  makeLattice,
  smoothstep,
  valueNoise,
} from '../../src/core/fog-noise';

describe('fog-noise', () => {
  it('smoothstep hits its endpoints', () => {
    expect(smoothstep(0)).toBe(0);
    expect(smoothstep(1)).toBe(1);
    expect(smoothstep(0.5)).toBeCloseTo(0.5);
  });

  it('is transparent below the threshold', () => {
    expect(fogAlpha(0.39, 10, 90)).toBe(0);
  });

  it('noise and alpha stay within bounds for any input', () => {
    const lattice = makeLattice(7);
    fc.assert(
      fc.property(
        fc.double({ min: -500, max: 500, noNaN: true }),
        fc.double({ min: -500, max: 500, noNaN: true }),
        fc.double({ min: 0, max: 1000, noNaN: true }),
        fc.integer({ min: 0, max: 89 }),
        (x, y, t, row) => {
          const n = valueNoise(lattice, x, y);
          expect(n).toBeGreaterThanOrEqual(0);
          expect(n).toBeLessThanOrEqual(1);
          const d = fogDensity(lattice, x, y, t);
          const a = fogAlpha(d, row, 90);
          expect(a).toBeGreaterThanOrEqual(0);
          expect(a).toBeLessThanOrEqual(FOG_MAX_ALPHA);
        },
      ),
    );
  });
});
