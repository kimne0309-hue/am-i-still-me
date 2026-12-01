/** Pure planning helpers for the precompute step: chunk bands, run construction, glow/overlay geometry. No DOM. */
import { mulberry32, makeRunSeed } from './rng';
import { assignEffects, buildReassemblyMap, replacementOrder } from './replacement';

/** A half-open row range [y0, y1). */
export interface Band {
  readonly y0: number;
  readonly y1: number;
}

/**
 * Split `height` rows into contiguous bands of at most `bandRows` rows (rounded down to a
 * multiple of `align`, at least `align`). Every band starts on a multiple of `align`,
 * so row-periodic effects (the static scanlines) line up exactly with a whole-image pass.
 */
export function planChunks(height: number, bandRows: number, align = 1): Band[] {
  const a = Math.max(1, Math.floor(align));
  const size = Math.max(a, Math.floor(Math.max(1, bandRows) / a) * a);
  const bands: Band[] = [];
  for (let y = 0; y < height; y += size) bands.push({ y0: y, y1: Math.min(height, y + size) });
  return bands;
}

/** Everything the session reducer's INIT action needs. */
export interface RunPlan {
  readonly seed: number;
  readonly gridSize: number;
  readonly replacementOrder: number[];
  readonly effectByPiece: number[];
  readonly map: number[];
  readonly inverseMap: number[];
}

/**
 * Build a run: replacement order, effect assignment and reassembly map from one seeded RNG
 * (`makeRunSeed(baseSeed, N)`). The same `(baseSeed, N)` always gives the same plan.
 */
export function buildRun(baseSeed: number, N: number): RunPlan {
  const rng = mulberry32(makeRunSeed(baseSeed, N));
  const order = replacementOrder(rng, N);
  const effectByPiece = assignEffects(rng, N);
  const { map, inverseMap } = buildReassemblyMap(rng, N);
  return { seed: baseSeed, gridSize: N, replacementOrder: order, effectByPiece, map, inverseMap };
}

/** Seed for the noise of ghost effect `index` within a run (distinct per effect). */
export function effectSeed(runSeed: number, index: number): number {
  return (runSeed ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0;
}

/** Rows of the portrait overlay that get a scanline: every `step` px from 0. */
export function scanlineYs(side: number, step = 4): number[] {
  const ys: number[] = [];
  for (let y = 0; y < side; y += step) ys.push(y);
  return ys;
}

/** Overlay constants in 1024-px space (design.md §5). */
export const OVERLAY_SIDE = 1024;
/** Scanline opacity (black). */
export const SCANLINE_ALPHA = 0.11;
/** Scanline thickness in px (1024 space). */
export const SCANLINE_HEIGHT = 1.6;
/** Vignette inner radius (transparent inside), 1024 space. */
export const VIGNETTE_INNER = 330;
/** Vignette outer radius (full strength outside), 1024 space. */
export const VIGNETTE_OUTER = 740;
/** Vignette strength at the outer radius (black). */
export const VIGNETTE_ALPHA = 0.5;

/** Glow tile constants (design.md §5). */
export const GLOW_SIDE = 256;
/** Inset of the cyan edge gradients. */
export const GLOW_INSET = 16;
/** Edge gradient opacity at the tile border. */
export const GLOW_EDGE_ALPHA = 0.3;
/** Whole-tile fill opacity. */
export const GLOW_FILL_ALPHA = 0.035;

/** Parse `#rrggbb` into an [r, g, b] triple; anything else gives `fallback`. */
export function parseHexColor(
  value: string,
  fallback: readonly [number, number, number],
): [number, number, number] {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value.trim());
  if (!m) return [fallback[0], fallback[1], fallback[2]];
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}
