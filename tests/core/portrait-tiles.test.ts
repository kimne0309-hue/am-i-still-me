import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  FLASH_DURATION,
  MIN_SCALE,
  REST_VALUES,
  drawOrder,
  flashAlpha,
  gridLinePositions,
  isAtRest,
  outlineRect,
  safeScale,
  tileCenterToScreen,
} from '../../src/core/portrait-tiles';
import { pieceRect } from '../../src/core/grid';

describe('portrait-tiles', () => {
  it('safeScale keeps sign and enforces the minimum magnitude', () => {
    fc.assert(
      fc.property(fc.double({ min: -10, max: 10, noNaN: true }), (v) => {
        const s = safeScale(v);
        expect(Math.abs(s)).toBeGreaterThanOrEqual(MIN_SCALE);
        if (Math.abs(v) >= MIN_SCALE) expect(s).toBe(v);
        else if (v < 0) expect(s).toBeLessThan(0);
        else expect(s).toBeGreaterThan(0);
      }),
    );
    expect(safeScale(0)).toBe(MIN_SCALE);
    expect(safeScale(Number.NaN)).toBe(MIN_SCALE);
  });

  it('isAtRest is true only for exact rest values and z = 0', () => {
    expect(isAtRest(REST_VALUES)).toBe(true);
    expect(isAtRest(REST_VALUES, 1)).toBe(false);
    expect(isAtRest({ ...REST_VALUES, rot: 0.01 })).toBe(false);
    expect(isAtRest({ ...REST_VALUES, flip: 0 })).toBe(false);
  });

  it('drawOrder is a stable ascending-z permutation (lifted last)', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 3 }), { maxLength: 64 }), (zs) => {
        const order = drawOrder(zs);
        expect([...order].sort((a, b) => a - b)).toEqual(zs.map((_, i) => i));
        for (let k = 1; k < order.length; k++) {
          const a = order[k - 1];
          const b = order[k];
          expect(zs[a]).toBeLessThanOrEqual(zs[b]);
          if (zs[a] === zs[b]) expect(a).toBeLessThan(b);
        }
      }),
    );
  });

  it('tile centers map inside the canvas rect when there is no offset', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(4, 6, 8),
        fc.integer({ min: 0, max: 63 }),
        fc.record({
          left: fc.integer({ min: -500, max: 500 }),
          top: fc.integer({ min: -500, max: 500 }),
          width: fc.integer({ min: 50, max: 900 }),
        }),
        (N, raw, r) => {
          const i = raw % (N * N);
          const tile = pieceRect(N, 1024, Math.floor(i / N), i % N);
          const rect = { left: r.left, top: r.top, width: r.width, height: r.width };
          const p = tileCenterToScreen(tile, 0, 0, rect, 1024);
          expect(p.x).toBeGreaterThan(rect.left);
          expect(p.x).toBeLessThan(rect.left + rect.width);
          expect(p.y).toBeGreaterThan(rect.top);
          expect(p.y).toBeLessThan(rect.top + rect.height);
        },
      ),
    );
  });

  it('tileCenterToScreen applies the offset in screen scale', () => {
    const p = tileCenterToScreen({ x: 0, y: 0, w: 512, h: 512 }, 512, 0, { left: 10, top: 20, width: 512, height: 512 }, 1024);
    expect(p).toEqual({ x: 10 + 384, y: 20 + 128 });
  });

  it('gridLinePositions are the N−1 inner integer edges', () => {
    for (const N of [4, 6, 8]) {
      const lines = gridLinePositions(N, 1024);
      expect(lines).toHaveLength(N - 1);
      expect(lines.every((v) => Number.isInteger(v) && v > 0 && v < 1024)).toBe(true);
    }
  });

  it('outlineRect insets and never goes negative', () => {
    expect(outlineRect({ x: 10, y: 10, w: 100, h: 100 }, 4)).toEqual({ x: 14, y: 14, w: 92, h: 92 });
    expect(outlineRect({ x: 0, y: 0, w: 2, h: 2 }, 4).w).toBe(0);
  });

  it('flashAlpha decays monotonically from 1 to 0', () => {
    expect(flashAlpha(0)).toBe(1);
    expect(flashAlpha(FLASH_DURATION)).toBe(0);
    expect(flashAlpha(FLASH_DURATION / 2)).toBeLessThan(flashAlpha(FLASH_DURATION / 4));
  });
});
