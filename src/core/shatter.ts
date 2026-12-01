/** Pure kick math for T3 Shatter-In (motion.md T3). No DOM. */

/** Velocity impulses of one tile at the crack. */
export interface ShatterKick {
  /** Tile (slot) index, raster order. */
  readonly i: number;
  /** Outward velocity in canvas units/s (1024 space). */
  readonly vx: number;
  readonly vy: number;
  /** Rotation kick in rad/s. */
  readonly vr: number;
  /** Scale kick in 1/s (negative: squeezes the tile). */
  readonly vs: number;
  /** Delay before the kick in ms: distance from the grid center (tile units) · 38. */
  readonly delayMs: number;
}

/** Smallest and largest outward speed, canvas units/s. */
export const SHATTER_SPEED_MIN = 700;
export const SHATTER_SPEED_MAX = 1120;
/** Largest rotation kick magnitude, rad/s. */
export const SHATTER_ROT_MAX = 2.5;
/** Scale kick range, 1/s. */
export const SHATTER_SCALE_MIN = -2.2;
export const SHATTER_SCALE_MAX = -1.2;
/** Delay per tile of distance from the center, ms. */
export const SHATTER_DELAY_PER_TILE_MS = 38;

/**
 * Kicks for an N×N grid. `rand` returns values in [0, 1).
 * Direction is the unit vector from the grid center to the tile center. For the exact center
 * tile (odd N, distance 0) the direction is a random angle, so the dot product with the
 * center→tile vector is 0. Delay is `distance · 38` ms, so it never decreases with distance.
 */
export function shatterKicks(N: number, rand: () => number): ShatterKick[] {
  const c = (N - 1) / 2;
  const out: ShatterKick[] = [];
  for (let i = 0; i < N * N; i++) {
    const row = Math.floor(i / N);
    const col = i % N;
    const dx = col - c;
    const dy = row - c;
    const dist = Math.hypot(dx, dy);
    let ux: number;
    let uy: number;
    if (dist > 0) {
      ux = dx / dist;
      uy = dy / dist;
    } else {
      const a = rand() * Math.PI * 2;
      ux = Math.cos(a);
      uy = Math.sin(a);
    }
    const speed = SHATTER_SPEED_MIN + rand() * (SHATTER_SPEED_MAX - SHATTER_SPEED_MIN);
    out.push({
      i,
      vx: ux * speed,
      vy: uy * speed,
      vr: (rand() * 2 - 1) * SHATTER_ROT_MAX,
      vs: SHATTER_SCALE_MIN + rand() * (SHATTER_SCALE_MAX - SHATTER_SCALE_MIN),
      delayMs: dist * SHATTER_DELAY_PER_TILE_MS,
    });
  }
  return out;
}
