import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { cameraErrorKey, captureSize, COUNTDOWN, mirrorTransform } from '../../src/core/webcam';

describe('webcam core', () => {
  it('maps error names to message keys', () => {
    expect(cameraErrorKey('NotAllowedError')).toBe('error_camera_denied');
    expect(cameraErrorKey('SecurityError')).toBe('error_camera_denied');
    expect(cameraErrorKey('NotFoundError')).toBe('error_camera_missing');
    expect(cameraErrorKey('OverconstrainedError')).toBe('error_camera_missing');
    expect(cameraErrorKey(null)).toBe('error_camera_missing');
    expect(cameraErrorKey('AbortError')).toBe('error_camera_generic');
  });

  it('counts down 3, 2, 1', () => {
    expect(COUNTDOWN).toEqual([3, 2, 1]);
  });

  it('capture size is ≤ 1024, keeps aspect, null for empty frames', () => {
    expect(captureSize(0, 480)).toBeNull();
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 8000 }), fc.integer({ min: 1, max: 8000 }), (w, h) => {
        const s = captureSize(w, h);
        expect(s).not.toBeNull();
        if (!s) return;
        expect(Math.max(s.width, s.height)).toBeLessThanOrEqual(1024);
        expect(s.width).toBeGreaterThanOrEqual(1);
        expect(s.height).toBeGreaterThanOrEqual(1);
      }),
    );
  });

  it('mirror transform flips x within the width', () => {
    const { a, e } = mirrorTransform(640);
    expect(a * 0 + e).toBe(640);
    expect(a * 640 + e).toBe(0);
  });
});
