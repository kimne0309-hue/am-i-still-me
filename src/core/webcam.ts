/** Pure webcam logic (R3): error mapping, countdown sequence, capture size. No DOM access. */
import { fitWithin } from './image-math';

/** i18n key of the message shown on the webcam panel. */
export type CameraErrorKey = 'error_camera_denied' | 'error_camera_missing' | 'error_camera_generic';

/** Countdown digits shown before a capture, in order. */
export const COUNTDOWN: readonly number[] = [3, 2, 1];

/**
 * Map a `getUserMedia` failure (`DOMException.name`, or null when the API is absent)
 * to the message key. Denied/blocked → denied; no device or unsatisfiable → missing; else generic.
 */
export function cameraErrorKey(name: string | null): CameraErrorKey {
  if (name === null) return 'error_camera_missing';
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') {
    return 'error_camera_denied';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'DevicesNotFoundError') {
    return 'error_camera_missing';
  }
  return 'error_camera_generic';
}

/**
 * Size of the captured canvas for a video frame of `vw`×`vh`: the longer side is at most 1024.
 * Returns null when the frame has no pixels yet (video not ready).
 */
export function captureSize(vw: number, vh: number): { width: number; height: number } | null {
  if (!(vw >= 1) || !(vh >= 1)) return null;
  return fitWithin(vw, vh);
}

/**
 * Horizontal mirror transform `[a, d, e]` for `ctx.setTransform(a, 0, 0, 1, e, 0)`,
 * so the captured frame matches the mirrored preview.
 */
export function mirrorTransform(width: number): { a: number; e: number } {
  return { a: -1, e: width };
}
