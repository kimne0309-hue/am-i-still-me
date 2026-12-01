/** Pure helpers for PortraitView: rest test, safe scale, draw order, screen mapping, grid geometry. No DOM. */
import { computeEdges, type Rect } from './grid';

/** Names of the per-tile animated props. */
export const TILE_PROP_NAMES = ['ox', 'oy', 'rot', 'sc', 'sy', 'flip', 'alpha'] as const;

/** Name of one per-tile prop. */
export type TilePropName = (typeof TILE_PROP_NAMES)[number];

/** Plain numeric values of a tile's props. */
export type TileValues = Record<TilePropName, number>;

/** Values of a tile at rest. */
export const REST_VALUES: Readonly<TileValues> = {
  ox: 0,
  oy: 0,
  rot: 0,
  sc: 1,
  sy: 1,
  flip: 1,
  alpha: 1,
};

/** Smallest scale magnitude drawn (avoids a singular transform). */
export const MIN_SCALE = 1e-3;

/** Crack flash duration in seconds (motion.md T3: 560 ms). */
export const FLASH_DURATION = 0.56;

/**
 * Clamp a scale so its magnitude is at least {@link MIN_SCALE}, keeping its sign.
 * Zero and NaN map to +MIN_SCALE.
 */
export function safeScale(v: number): number {
  if (!(Math.abs(v) >= MIN_SCALE)) return v < 0 ? -MIN_SCALE : MIN_SCALE;
  return v;
}

/** True when every prop equals its rest value and the tile is not lifted (z = 0): the fast path applies. */
export function isAtRest(values: Readonly<TileValues>, z = 0): boolean {
  if (z > 0) return false;
  for (const name of TILE_PROP_NAMES) {
    if (values[name] !== REST_VALUES[name]) return false;
  }
  return true;
}

/**
 * Draw order for tiles: ascending z, ties keep index order (stable), so lifted tiles draw last.
 * Returns tile indices.
 */
export function drawOrder(zs: readonly number[]): number[] {
  const order = zs.map((_, i) => i);
  order.sort((a, b) => zs[a] - zs[b] || a - b);
  return order;
}

/** Client-space rectangle of the canvas element. */
export interface ClientRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Convert a tile's current center (rect center + offset, canvas space) to client coordinates.
 * `side` is the canvas' internal size (1024); the rect is its on-screen box.
 */
export function tileCenterToScreen(
  tile: Rect,
  ox: number,
  oy: number,
  rect: ClientRect,
  side: number,
): { x: number; y: number } {
  const cx = tile.x + tile.w / 2 + ox;
  const cy = tile.y + tile.h / 2 + oy;
  return { x: rect.left + (cx / side) * rect.width, y: rect.top + (cy / side) * rect.height };
}

/** Positions of the inner grid lines (excluding the two outer edges), on the integer edges. */
export function gridLinePositions(N: number, side: number): number[] {
  return computeEdges(N, side).slice(1, -1);
}

/** Dashed outline rect for an empty cell: the tile rect inset by `inset` px. */
export function outlineRect(tile: Rect, inset: number): Rect {
  return {
    x: tile.x + inset,
    y: tile.y + inset,
    w: Math.max(0, tile.w - 2 * inset),
    h: Math.max(0, tile.h - 2 * inset),
  };
}

/** Crack flash alpha after `t` seconds: 1 → 0 with easeOutCubic over {@link FLASH_DURATION}. */
export function flashAlpha(t: number): number {
  if (t <= 0) return 1;
  if (t >= FLASH_DURATION) return 0;
  const k = 1 - t / FLASH_DURATION;
  return k * k * k;
}
