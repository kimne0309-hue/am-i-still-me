import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  MAX_ZOOM,
  MIN_ZOOM,
  cropForView,
  defaultCrop,
  ensureValidCrop,
  clampPan,
  clampZoom,
  coverDrawArgs,
  coverScale,
  finalPortraitSide,
  sourceSquare,
  zoomAbout,
} from '../../src/core/crop';

const dim = fc.integer({ min: 1, max: 4000 });
const num = fc.double({ min: -1e5, max: 1e5, noNaN: true });
const zoom = fc.double({ min: -5, max: 10, noNaN: true });

describe('crop math', () => {
  it('centered cover-fit at zoom 1 is the centered shorter-side square', () => {
    expect(sourceSquare(800, 400, 0, 0, 1)).toEqual({ sx: 200, sy: 0, sSize: 400 });
  });

  it('clamps zoom and handles non-finite input', () => {
    expect(clampZoom(0.2)).toBe(MIN_ZOOM);
    expect(clampZoom(9)).toBe(MAX_ZOOM);
    expect(clampZoom(Number.NaN)).toBe(MIN_ZOOM);
  });

  it('coverScale maps the crop side to the output side', () => {
    expect(coverScale(2048, 1024, 1, 1024)).toBe(1);
    expect(coverScale(1024, 1024, 2, 1024)).toBe(2);
  });

  it('final portrait side is within 512..1024', () => {
    expect(finalPortraitSide(100)).toBe(512);
    expect(finalPortraitSide(5000)).toBe(1024);
    expect(finalPortraitSide(700.4)).toBe(700);
  });

  it('property: the source square is square, inside the image and within zoom limits', () => {
    fc.assert(
      fc.property(dim, dim, num, num, zoom, (w, h, px, py, z) => {
        const q = sourceSquare(w, h, px, py, z);
        const eps = 1e-6;
        expect(q.sSize).toBeGreaterThan(0);
        expect(q.sSize).toBeLessThanOrEqual(Math.min(w, h) / MIN_ZOOM + eps);
        expect(q.sSize).toBeGreaterThanOrEqual(Math.min(w, h) / MAX_ZOOM - eps);
        expect(q.sx).toBeGreaterThanOrEqual(0);
        expect(q.sy).toBeGreaterThanOrEqual(0);
        expect(q.sx + q.sSize).toBeLessThanOrEqual(w + eps);
        expect(q.sy + q.sSize).toBeLessThanOrEqual(h + eps);
      }),
    );
  });

  it('portrait (tall) source: the zoom-1 square spans the full width', () => {
    expect(sourceSquare(768, 1024, 0, 0, 1)).toEqual({ sx: 0, sy: 128, sSize: 768 });
    expect(sourceSquare(768, 1024, -1e4, 1e4, 1)).toEqual({ sx: 0, sy: 256, sSize: 768 });
  });

  it('coverDrawArgs maps the source square onto the full destination square', () => {
    const crop = sourceSquare(768, 1024, 0, 0, 1);
    expect(coverDrawArgs(crop, finalPortraitSide(crop.sSize))).toEqual({
      sx: 0,
      sy: 128,
      sw: 768,
      sh: 768,
      dx: 0,
      dy: 0,
      dw: 768,
      dh: 768,
    });
  });

  it('property: for real image sizes, any pan and zoom within limits, the cover draw fills the square from inside the image', () => {
    const side = fc.integer({ min: 64, max: 4096 });
    const z = fc.double({ min: MIN_ZOOM, max: MAX_ZOOM, noNaN: true });
    fc.assert(
      fc.property(side, side, num, num, z, (w, h, px, py, zz) => {
        const q = sourceSquare(w, h, px, py, zz);
        const eps = 1e-6;
        expect(q.sx).toBeGreaterThanOrEqual(0);
        expect(q.sy).toBeGreaterThanOrEqual(0);
        expect(q.sx + q.sSize).toBeLessThanOrEqual(w + eps);
        expect(q.sy + q.sSize).toBeLessThanOrEqual(h + eps);
        expect(q.sSize).toBeLessThanOrEqual(Math.min(w, h) + eps);
        const out = finalPortraitSide(q.sSize);
        const d = coverDrawArgs(q, out);
        expect(d).toEqual({ sx: q.sx, sy: q.sy, sw: q.sSize, sh: q.sSize, dx: 0, dy: 0, dw: out, dh: out });
      }),
    );
  });

  it('property: clampPan is idempotent', () => {
    fc.assert(
      fc.property(dim, dim, num, num, zoom, (w, h, px, py, z) => {
        const a = clampPan(w, h, px, py, z);
        const b = clampPan(w, h, a.panX, a.panY, z);
        expect(b).toEqual(a);
      }),
    );
  });

  it('property: zooming about a point keeps the result inside the image', () => {
    fc.assert(
      fc.property(dim, dim, num, num, zoom, zoom, fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), (w, h, px, py, z, z2, fx, fy) => {
        const p = zoomAbout(w, h, px, py, z, z2, fx, fy);
        const q = sourceSquare(w, h, p.panX, p.panY, z2);
        const eps = 1e-6;
        expect(q.sx).toBeGreaterThanOrEqual(0);
        expect(q.sy).toBeGreaterThanOrEqual(0);
        expect(q.sx + q.sSize).toBeLessThanOrEqual(w + eps);
        expect(q.sy + q.sSize).toBeLessThanOrEqual(h + eps);
      }),
    );
  });
});

describe('default cover crop (grey bars fix)', () => {
  const badSizes = [0, -10, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];

  it('1756x2100 defaults to the centred cover square and fills the whole destination', () => {
    const c = defaultCrop(1756, 2100);
    expect(c).toEqual({ sx: 0, sy: 172, sSize: 1756 });
    const side = finalPortraitSide(c.sSize);
    expect(coverDrawArgs(c, side)).toEqual({ sx: 0, sy: 172, sw: 1756, sh: 1756, dx: 0, dy: 0, dw: side, dh: side });
  });

  it('gives the same crop for an untouched view of size 0, NaN or Infinity', () => {
    for (const size of badSizes) {
      expect(cropForView(1756, 2100, 0, 0, 1, size)).toEqual({ sx: 0, sy: 172, sSize: 1756 });
    }
    expect(cropForView(1756, 2100, 0, 0, 1, 300)).toEqual({ sx: 0, sy: 172, sSize: 1756 });
  });

  it('is square, inside the image, side min(w,h) and centred for any size and view', () => {
    const view = fc.oneof(fc.constantFrom(...badSizes), fc.double({ min: 0, max: 5000, noNaN: true }));
    fc.assert(
      fc.property(fc.integer({ min: 64, max: 4096 }), fc.integer({ min: 64, max: 4096 }), view, (w, h, v) => {
        for (const c of [defaultCrop(w, h), cropForView(w, h, 0, 0, 1, v)]) {
          expect(c.sSize).toBe(Math.min(w, h));
          expect(c.sx).toBeGreaterThanOrEqual(0);
          expect(c.sy).toBeGreaterThanOrEqual(0);
          expect(c.sx + c.sSize).toBeLessThanOrEqual(w);
          expect(c.sy + c.sSize).toBeLessThanOrEqual(h);
          expect(Math.abs(c.sx + c.sSize / 2 - w / 2)).toBeLessThanOrEqual(0.5);
          expect(Math.abs(c.sy + c.sSize / 2 - h / 2)).toBeLessThanOrEqual(0.5);
        }
      }),
    );
  });

  it('ensureValidCrop falls back to the cover crop and keeps valid crops', () => {
    const cover = { sx: 0, sy: 172, sSize: 1756 };
    expect(ensureValidCrop(null, 1756, 2100)).toEqual(cover);
    expect(ensureValidCrop(undefined, 1756, 2100)).toEqual(cover);
    expect(ensureValidCrop({ sx: Number.NaN, sy: 0, sSize: 100 }, 1756, 2100)).toEqual(cover);
    expect(ensureValidCrop({ sx: 0, sy: 0, sSize: Number.POSITIVE_INFINITY }, 1756, 2100)).toEqual(cover);
    expect(ensureValidCrop({ sx: 0, sy: 0, sSize: 0 }, 1756, 2100)).toEqual(cover);
    expect(ensureValidCrop({ sx: -5, sy: 0, sSize: 100 }, 1756, 2100)).toEqual(cover);
    expect(ensureValidCrop({ sx: 100, sy: 0, sSize: 1756 }, 1756, 2100)).toEqual(cover);
    const ok = { sx: 10, sy: 20, sSize: 900 };
    expect(ensureValidCrop(ok, 1756, 2100)).toBe(ok);
  });
});
