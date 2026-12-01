/** Pure crop math for the framing screen (R4.1, design.md §8.1). No DOM. */

/** Smallest zoom: the cover-fit square (100%). */
export const MIN_ZOOM = 1;
/** Largest zoom (200%). */
export const MAX_ZOOM = 2;
/** Side of the portrait canvas the crop is drawn into. */
export const PORTRAIT_SIDE = 1024;
/** Smallest final portrait side (small sources are upscaled to this). */
export const MIN_PORTRAIT_SIDE = 512;

/** A square region of the source image, in source pixels. */
export interface SourceSquare {
  /** Left edge. */
  readonly sx: number;
  /** Top edge. */
  readonly sy: number;
  /** Side length. */
  readonly sSize: number;
}

/** Pan offset: distance of the square's center from the image center, in source pixels. */
export interface Pan {
  readonly panX: number;
  readonly panY: number;
}

/** Clamp a zoom factor to [MIN_ZOOM, MAX_ZOOM]; non-finite input gives MIN_ZOOM. */
export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return MIN_ZOOM;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

/** Side of the cropped square at `zoom`: the shorter image side divided by the zoom. */
export function cropSide(srcW: number, srcH: number, zoom: number): number {
  return Math.min(srcW, srcH) / clampZoom(zoom);
}

/** Scale from source pixels to an output square of `outSize` pixels at `zoom` (cover fit). */
export function coverScale(srcW: number, srcH: number, zoom: number, outSize: number = PORTRAIT_SIDE): number {
  const side = cropSide(srcW, srcH, zoom);
  return side > 0 ? outSize / side : 1;
}

/**
 * Clamp a pan so the square stays fully inside the image (no empty edges).
 * Non-finite pan values become 0.
 */
export function clampPan(srcW: number, srcH: number, panX: number, panY: number, zoom: number): Pan {
  const s = cropSide(srcW, srcH, zoom);
  const maxX = Math.max(0, (srcW - s) / 2);
  const maxY = Math.max(0, (srcH - s) / 2);
  const px = Number.isFinite(panX) ? panX : 0;
  const py = Number.isFinite(panY) ? panY : 0;
  return { panX: Math.min(maxX, Math.max(-maxX, px)), panY: Math.min(maxY, Math.max(-maxY, py)) };
}

/**
 * The source square for a pan and zoom. The result is always square and inside the image bounds.
 */
export function sourceSquare(srcW: number, srcH: number, panX: number, panY: number, zoom: number): SourceSquare {
  const s = cropSide(srcW, srcH, zoom);
  const p = clampPan(srcW, srcH, panX, panY, zoom);
  const sx = Math.min(srcW - s, Math.max(0, srcW / 2 + p.panX - s / 2));
  const sy = Math.min(srcH - s, Math.max(0, srcH / 2 + p.panY - s / 2));
  return { sx, sy, sSize: s };
}

/**
 * New pan for a zoom change that keeps the point under (fx, fy) fixed.
 * `fx`/`fy` are the focal point inside the square, 0..1. The result is clamped.
 */
export function zoomAbout(
  srcW: number,
  srcH: number,
  panX: number,
  panY: number,
  zoom: number,
  newZoom: number,
  fx: number,
  fy: number,
): Pan {
  const before = sourceSquare(srcW, srcH, panX, panY, zoom);
  const nz = clampZoom(newZoom);
  const s2 = cropSide(srcW, srcH, nz);
  const cx = before.sx + fx * before.sSize;
  const cy = before.sy + fy * before.sSize;
  const sx2 = cx - fx * s2;
  const sy2 = cy - fy * s2;
  return clampPan(srcW, srcH, sx2 + s2 / 2 - srcW / 2, sy2 + s2 / 2 - srcH / 2, nz);
}

/** Side of the final portrait for a crop: the crop side clamped to [512, 1024] and rounded. */
export function finalPortraitSide(sSize: number): number {
  return Math.round(Math.min(PORTRAIT_SIDE, Math.max(MIN_PORTRAIT_SIDE, sSize)));
}
