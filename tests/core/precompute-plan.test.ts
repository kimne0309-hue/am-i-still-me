import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  buildRun,
  effectSeed,
  parseHexColor,
  planChunks,
  scanlineYs,
} from '../../src/core/precompute-plan';
import { makeRunSeed, mulberry32 } from '../../src/core/rng';
import { assignEffects, replacementOrder } from '../../src/core/replacement';
import { staticNoise, staticRowStep, spectral, type PixelImage } from '../../src/render/effects';

const sizes = fc.constantFrom(4, 6, 8);

describe('planChunks', () => {
  it('covers all rows contiguously, aligned, and within the band size', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 2048 }),
        fc.integer({ min: 1, max: 300 }),
        fc.integer({ min: 1, max: 12 }),
        (height, rows, align) => {
          const bands = planChunks(height, rows, align);
          let y = 0;
          for (const b of bands) {
            expect(b.y0).toBe(y);
            expect(b.y0 % align).toBe(0);
            expect(b.y1).toBeGreaterThan(b.y0);
            expect(b.y1 - b.y0).toBeLessThanOrEqual(Math.max(align, rows));
            y = b.y1;
          }
          expect(y).toBe(height);
        },
      ),
    );
  });
});

describe('buildRun', () => {
  it('is deterministic and consistent with makeRunSeed', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 0xffffffff }), sizes, (seed, N) => {
        const a = buildRun(seed, N);
        expect(buildRun(seed, N)).toEqual(a);
        const rng = mulberry32(makeRunSeed(seed, N));
        expect(a.replacementOrder).toEqual(replacementOrder(rng, N));
        expect(a.effectByPiece).toEqual(assignEffects(rng, N));
        expect(a.seed).toBe(seed);
        expect([...a.replacementOrder].sort((x, y) => x - y)).toEqual(
          Array.from({ length: N * N }, (_, i) => i),
        );
        a.map.forEach((piece, slot) => expect(a.inverseMap[piece]).toBe(slot));
      }),
      { numRuns: 50 },
    );
  });

  it('gives each effect its own noise seed', () => {
    const s = new Set([0, 1, 2, 3, 4].map((i) => effectSeed(1234, i)));
    expect(s.size).toBe(5);
  });
});

describe('banded effects match whole passes', () => {
  it('static and spectral are identical when run in aligned bands', () => {
    const w = 96;
    const h = 100;
    const data = new Uint8ClampedArray(w * h * 4);
    const src = mulberry32(7);
    for (let i = 0; i < data.length; i++) data[i] = Math.floor(src() * 256);
    const full: PixelImage = { data, width: w, height: h };
    const step = staticRowStep(w);
    for (const [fn, align] of [
      [staticNoise, step],
      [spectral, 1],
    ] as const) {
      const whole = fn(full, mulberry32(99)).data;
      const rng = mulberry32(99);
      const joined = new Uint8ClampedArray(data.length);
      for (const b of planChunks(h, 30, align)) {
        const sub: PixelImage = {
          data: data.subarray(b.y0 * w * 4, b.y1 * w * 4),
          width: w,
          height: b.y1 - b.y0,
        };
        joined.set(fn(sub, rng).data, b.y0 * w * 4);
      }
      expect(Array.from(joined)).toEqual(Array.from(whole));
    }
  });
});

describe('overlay and colors', () => {
  it('has a scanline every 4 px', () => {
    const ys = scanlineYs(1024);
    expect(ys.length).toBe(256);
    expect(ys[1] - ys[0]).toBe(4);
  });

  it('parses hex colors with a fallback', () => {
    expect(parseHexColor('#9fe7f5', [0, 0, 0])).toEqual([159, 231, 245]);
    expect(parseHexColor('nope', [1, 2, 3])).toEqual([1, 2, 3]);
  });
});
