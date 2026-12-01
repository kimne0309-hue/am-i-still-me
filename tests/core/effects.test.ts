import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { EFFECTS, applyEffect, type PixelImage } from '../../src/render/effects';
import { EFFECT_COUNT } from '../../src/core/replacement';
import { mulberry32 } from '../../src/core/rng';

const dims = fc.record({ w: fc.integer({ min: 1, max: 48 }), h: fc.integer({ min: 1, max: 48 }) });

function imageArb(maxChannel: number): fc.Arbitrary<PixelImage> {
  return dims.chain(({ w, h }) =>
    fc
      .array(fc.integer({ min: 0, max: maxChannel }), { minLength: w * h * 3, maxLength: w * h * 3 })
      .chain((rgb) =>
        fc
          .array(fc.integer({ min: 0, max: 255 }), { minLength: w * h, maxLength: w * h })
          .map((alpha) => {
            const data = new Uint8ClampedArray(w * h * 4);
            for (let p = 0; p < w * h; p++) {
              data[p * 4] = rgb[p * 3];
              data[p * 4 + 1] = rgb[p * 3 + 1];
              data[p * 4 + 2] = rgb[p * 3 + 2];
              data[p * 4 + 3] = alpha[p];
            }
            return { data, width: w, height: h };
          }),
      ),
  );
}

describe('effects', () => {
  it('has one effect per EFFECT_COUNT', () => {
    expect(EFFECTS.length).toBe(EFFECT_COUNT);
  });

  // P10 — Validates: Requirements 5.4
  it('P10: never mutates input and keeps dimensions', () => {
    fc.assert(
      fc.property(imageArb(255), fc.integer(), (img, seed) => {
        for (let e = 0; e < EFFECT_COUNT; e++) {
          const copy = new Uint8ClampedArray(img.data);
          const out = applyEffect(e, img, mulberry32(seed));
          expect(Array.from(img.data)).toEqual(Array.from(copy));
          expect(out.data).not.toBe(img.data);
          expect(out.width).toBe(img.width);
          expect(out.height).toBe(img.height);
          expect(out.data.length).toBe(img.data.length);
        }
      }),
      { numRuns: 60, endOnFailure: true },
    );
  });

  // P15 — Validates: Requirements 5.5
  it('P15: all-dark input stays dark (luminance < 140 per pixel)', () => {
    fc.assert(
      fc.property(imageArb(39), fc.integer(), (img, seed) => {
        for (let e = 0; e < EFFECT_COUNT; e++) {
          const out = applyEffect(e, img, mulberry32(seed));
          for (let i = 0; i < out.data.length; i += 4) {
            const l = 0.2126 * out.data[i] + 0.7152 * out.data[i + 1] + 0.0722 * out.data[i + 2];
            expect(l).toBeLessThan(140);
          }
        }
      }),
      { numRuns: 60, endOnFailure: true },
    );
  });

  it('is deterministic for Glitch and Static with the same seed', () => {
    fc.assert(
      fc.property(imageArb(255), fc.integer(), (img, seed) => {
        for (const e of [1, 3]) {
          const a = applyEffect(e, img, mulberry32(seed));
          const b = applyEffect(e, img, mulberry32(seed));
          expect(Array.from(a.data)).toEqual(Array.from(b.data));
        }
      }),
      { numRuns: 40, endOnFailure: true },
    );
  });

  it('rejects invalid effect indices', () => {
    const img: PixelImage = { data: new Uint8ClampedArray(4), width: 1, height: 1 };
    expect(() => applyEffect(5, img, mulberry32(1))).toThrow(RangeError);
  });
});
