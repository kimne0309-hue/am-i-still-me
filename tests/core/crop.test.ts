import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  MAX_ZOOM,
  MIN_ZOOM,
  clampPan,
  clampZoom,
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
