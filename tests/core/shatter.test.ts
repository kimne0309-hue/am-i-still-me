import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { mulberry32 } from '../../src/core/rng';
import {
  SHATTER_DELAY_PER_TILE_MS,
  SHATTER_ROT_MAX,
  SHATTER_SCALE_MAX,
  SHATTER_SCALE_MIN,
  SHATTER_SPEED_MAX,
  SHATTER_SPEED_MIN,
  shatterKicks,
} from '../../src/core/shatter';

const sizes = fc.constantFrom(4, 6, 8, 5, 7);

describe('shatterKicks (T3)', () => {
  it('gives one kick per tile in raster order', () => {
    const k = shatterKicks(6, mulberry32(1));
    expect(k).toHaveLength(36);
    expect(k.map((x) => x.i)).toEqual(Array.from({ length: 36 }, (_, i) => i));
  });

  it('is deterministic for the same seed', () => {
    expect(shatterKicks(8, mulberry32(9))).toEqual(shatterKicks(8, mulberry32(9)));
  });

  it('keeps magnitude, rotation and scale kicks in range', () => {
    fc.assert(
      fc.property(sizes, fc.integer({ min: 0, max: 2 ** 31 }), (N, seed) => {
        for (const k of shatterKicks(N, mulberry32(seed))) {
          const mag = Math.hypot(k.vx, k.vy);
          expect(mag).toBeGreaterThanOrEqual(SHATTER_SPEED_MIN - 1e-6);
          expect(mag).toBeLessThanOrEqual(SHATTER_SPEED_MAX + 1e-6);
          expect(Math.abs(k.vr)).toBeLessThanOrEqual(SHATTER_ROT_MAX);
          expect(k.vs).toBeGreaterThanOrEqual(SHATTER_SCALE_MIN);
          expect(k.vs).toBeLessThanOrEqual(SHATTER_SCALE_MAX);
        }
      }),
    );
  });

  it('points away from the center and delays by distance', () => {
    fc.assert(
      fc.property(sizes, fc.integer({ min: 0, max: 2 ** 31 }), (N, seed) => {
        const c = (N - 1) / 2;
        const kicks = shatterKicks(N, mulberry32(seed));
        for (const k of kicks) {
          const dx = (k.i % N) - c;
          const dy = Math.floor(k.i / N) - c;
          expect(k.vx * dx + k.vy * dy).toBeGreaterThanOrEqual(-1e-9);
          expect(k.delayMs).toBeCloseTo(Math.hypot(dx, dy) * SHATTER_DELAY_PER_TILE_MS, 9);
        }
        // Non-decreasing delay with distance.
        const byDist = [...kicks].sort((a, b) => a.delayMs - b.delayMs);
        for (let j = 1; j < byDist.length; j++) {
          expect(byDist[j].delayMs).toBeGreaterThanOrEqual(byDist[j - 1].delayMs);
        }
      }),
    );
  });

  it('gives the exact center tile of an odd grid no delay and a full-speed random direction', () => {
    const k = shatterKicks(5, mulberry32(3))[12];
    expect(k.delayMs).toBe(0);
    expect(Math.hypot(k.vx, k.vy)).toBeGreaterThanOrEqual(SHATTER_SPEED_MIN - 1e-6);
  });
});
