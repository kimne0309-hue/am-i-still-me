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

/** Arguments for the 9-argument `drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh)`. */
export interface DrawArgs {
  readonly sx: number;
  readonly sy: number;
  readonly sw: number;
  readonly sh: number;
  readonly dx: number;
  readonly dy: number;
  readonly dw: number;
  readonly dh: number;
}

/**
 * Cover draw of a source square into an `outSide`×`outSide` square: the whole crop fills the
 * whole destination (no letterbox), so no background can show at any edge.
 */
export function coverDrawArgs(crop: SourceSquare, outSide: number): DrawArgs {
  return { sx: crop.sx, sy: crop.sy, sw: crop.sSize, sh: crop.sSize, dx: 0, dy: 0, dw: outSide, dh: outSide };
}

/** The centred cover square (shorter side) of a `srcW`×`srcH` image. Independent of any view size. */
export function defaultCrop(srcW: number, srcH: number): SourceSquare {
  const sSize = Math.min(srcW, srcH);
  return { sx: (srcW - sSize) / 2, sy: (srcH - sSize) / 2, sSize };
}

/**
 * Crop for a pan/zoom state shown in a view of `viewSize` CSS px. When the view has no usable
 * size (0, negative, NaN, Infinity) the centred cover square is returned.
 */
export function cropForView(srcW: number, srcH: number, panX: number, panY: number, zoom: number, viewSize: number): SourceSquare {
  if (!Number.isFinite(viewSize) || viewSize <= 0) return defaultCrop(srcW, srcH);
  return sourceSquare(srcW, srcH, panX, panY, zoom);
}

/** `crop` when it is finite, positive and inside the image; otherwise the centred cover square. */
export function ensureValidCrop(crop: SourceSquare | null | undefined, srcW: number, srcH: number): SourceSquare {
  if (!crop) return defaultCrop(srcW, srcH);
  const { sx, sy, sSize } = crop;
  const ok =
    Number.isFinite(sx) &&
    Number.isFinite(sy) &&
    Number.isFinite(sSize) &&
    sSize > 0 &&
    sx >= 0 &&
    sy >= 0 &&
    sx + sSize <= srcW + 1e-6 &&
    sy + sSize <= srcH + 1e-6;
  return ok ? crop : defaultCrop(srcW, srcH);
}

/** Side of the final portrait for a crop: the crop side clamped to [512, 1024] and rounded. */
export function finalPortraitSide(sSize: number): number {
  return Math.round(Math.min(PORTRAIT_SIDE, Math.max(MIN_PORTRAIT_SIDE, sSize)));
}
