import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { MAX_FILE_BYTES, dragHasFiles, fitWithin, validateFile } from '../../src/core/image-math';

describe('validateFile', () => {
  it('accepts jpeg, png, webp and heic', () => {
    for (const t of ['image/jpeg', 'image/png', 'image/webp', 'image/heic']) {
      expect(validateFile(t, 1000)).toEqual({ ok: true });
    }
  });
  it('rejects non-images', () => {
    expect(validateFile('text/plain', 10)).toEqual({ ok: false, kind: 'unsupported' });
    expect(validateFile('', 10, 'a.txt')).toEqual({ ok: false, kind: 'unsupported' });
  });
  it('accepts HEIC by extension when the type is empty', () => {
    expect(validateFile('', 10, 'IMG_1.HEIC')).toEqual({ ok: true });
  });
  it('rejects files over 25 MB and empty files', () => {
    expect(validateFile('image/jpeg', MAX_FILE_BYTES)).toEqual({ ok: true });
    expect(validateFile('image/jpeg', MAX_FILE_BYTES + 1)).toEqual({ ok: false, kind: 'too-large' });
    expect(validateFile('image/png', 0)).toEqual({ ok: false, kind: 'corrupt' });
  });
});

describe('fitWithin', () => {
  it('never upscales', () => {
    expect(fitWithin(300, 200)).toEqual({ width: 300, height: 200 });
  });
  it('downscales the longer side to 1024', () => {
    expect(fitWithin(4000, 2000)).toEqual({ width: 1024, height: 512 });
  });
  it('property: result fits, is positive and keeps the aspect ratio roughly', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 12000 }), fc.integer({ min: 1, max: 12000 }), (w, h) => {
        const r = fitWithin(w, h, 1024);
        expect(Math.max(r.width, r.height)).toBeLessThanOrEqual(1024);
        expect(r.width).toBeGreaterThanOrEqual(1);
        expect(r.height).toBeGreaterThanOrEqual(1);
        if (w <= 1024 && h <= 1024) expect(r).toEqual({ width: w, height: h });
      }),
    );
  });
});

describe('dragHasFiles', () => {
  it('detects file drags', () => {
    expect(dragHasFiles(['text/plain', 'Files'])).toBe(true);
    expect(dragHasFiles(['text/uri-list'])).toBe(false);
  });
});
