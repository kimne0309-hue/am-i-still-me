/** Pure value-noise helpers for the fog (no DOM). */
import { mulberry32 } from './rng';

/** Lattice side length (values wrap, so drift never runs out). */
export const LATTICE = 64;

/** Fog threshold: noise below this is fully transparent. */
export const FOG_THRESHOLD = 0.4;

/** Maximum fog alpha (0–255) at the bottom of the canvas. */
export const FOG_MAX_ALPHA = 115;

/** Smoothstep fade curve: 3t² − 2t³ for t in [0, 1]. */
export function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

/** Build a LATTICE×LATTICE lattice of seeded random values in [0, 1). */
export function makeLattice(seed: number): Float32Array {
  const rng = mulberry32(seed);
  const out = new Float32Array(LATTICE * LATTICE);
  for (let i = 0; i < out.length; i++) out[i] = rng();
  return out;
}

/**
 * Sample the lattice at (x, y) with smoothstep-interpolated bilinear
 * blending. Coordinates wrap at LATTICE. Result is in [0, 1].
 */
export function valueNoise(lattice: Float32Array, x: number, y: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = smoothstep(x - x0);
  const fy = smoothstep(y - y0);
  const xa = ((x0 % LATTICE) + LATTICE) % LATTICE;
  const ya = ((y0 % LATTICE) + LATTICE) % LATTICE;
  const xb = (xa + 1) % LATTICE;
  const yb = (ya + 1) % LATTICE;
  const v00 = lattice[ya * LATTICE + xa];
  const v10 = lattice[ya * LATTICE + xb];
  const v01 = lattice[yb * LATTICE + xa];
  const v11 = lattice[yb * LATTICE + xb];
  const top = v00 + (v10 - v00) * fx;
  const bot = v01 + (v11 - v01) * fx;
  return top + (bot - top) * fy;
}

/**
 * Two-octave fog density at pixel (x, y) and time t (seconds), in [0, 1].
 * Octaves are mixed 0.65 / 0.35.
 */
export function fogDensity(lattice: Float32Array, x: number, y: number, t: number): number {
  const a = valueNoise(lattice, x * 0.022 + 0.05 * t, y * 0.032 + 0.01 * t);
  const b = valueNoise(lattice, x * 0.055 - 0.09 * t, y * 0.06 + 0.025 * t);
  return 0.65 * a + 0.35 * b;
}

/**
 * Fog alpha (0–255) for a density value at row y of a canvas of height h.
 * Thresholded at 0.4 and denser toward the bottom; never exceeds 115.
 */
export function fogAlpha(density: number, y: number, h: number): number {
  const k = Math.min(1, Math.max(0, (density - FOG_THRESHOLD) / (1 - FOG_THRESHOLD)));
  const depth = 0.5 + 0.5 * (y / h);
  return FOG_MAX_ALPHA * depth * k;
}
