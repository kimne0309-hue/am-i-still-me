/** Pure image-input rules (R2): file validation and downscale math. No DOM access. */

/** Largest accepted file in bytes (25 MB). */
export const MAX_FILE_BYTES = 25 * 1024 * 1024;

/** Longest side of the working portrait in pixels. */
export const MAX_SIDE = 1024;

/** Why a file was refused. */
export type ImageErrorKind = 'unsupported' | 'too-large' | 'corrupt';

/** Result of `validateFile`: accepted, or refused with a reason. */
export type FileCheck = { readonly ok: true } | { readonly ok: false; readonly kind: ImageErrorKind };

const ACCEPTED_TYPES: readonly string[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/bmp',
  'image/heic',
  'image/heif',
];

const HEIC_EXTENSION = /\.(heic|heif)$/i;

/**
 * Check a file by MIME type, size and name. HEIC files often report an empty type,
 * so the extension is consulted when the type is missing. Type is checked before size.
 */
export function validateFile(type: string, size: number, name = ''): FileCheck {
  const t = type.trim().toLowerCase();
  const typeOk = t === '' ? HEIC_EXTENSION.test(name) : ACCEPTED_TYPES.includes(t);
  if (!typeOk) return { ok: false, kind: 'unsupported' };
  if (!(size > 0)) return { ok: false, kind: 'corrupt' };
  if (size > MAX_FILE_BYTES) return { ok: false, kind: 'too-large' };
  return { ok: true };
}

/**
 * Scale `w`×`h` down (never up) so the longer side is at most `max`.
 * The result has integer sides of at least 1 and keeps the aspect ratio.
 */
export function fitWithin(w: number, h: number, max: number = MAX_SIDE): { width: number; height: number } {
  const longest = Math.max(w, h);
  if (!(longest > 0)) return { width: 1, height: 1 };
  const scale = Math.min(1, max / longest);
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
  };
}

/** True when a drag carries files (used to ignore text/link drags). */
export function dragHasFiles(types: readonly string[]): boolean {
  return types.includes('Files');
}
