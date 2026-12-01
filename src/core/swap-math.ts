/**
 * Pure numbers of the tile swap (motion.md M13) and of the ritual counter. No DOM access.
 */

/** Timings and strengths of one tile swap. Times in milliseconds. */
export interface SwapTimings {
  /** Lift start → flip start. */
  readonly flipDelayMs: number;
  /** Duration of the scaleX 1 → 0 tween. */
  readonly flipOutMs: number;
  /** Face swap → land start. */
  readonly landDelayMs: number;
  /** Lift start → z reset. */
  readonly zResetMs: number;
  /** Sparks emitted at the flip midpoint. */
  readonly sparks: number;
  /** Portrait wobble kick at the landing. */
  readonly wobble: number;
}

/** Scale of a lifted tile. */
export const LIFT_SCALE = 1.17;
/** Rotation of a lifted tile in radians (before the sign). */
export const LIFT_ROT = 0.06;
/** Z of a lifted tile. */
export const LIFT_Z = 10;
/** Alpha a tile starts from in the reduced-motion swap. */
export const REDUCED_SWAP_ALPHA = 0.35;
/** A poetic log line replaces the piece line on every Nth replacement (R6.4). */
export const POETIC_EVERY = 4;
/** The live region announces at most every Nth piece (and the last). */
export const ANNOUNCE_EVERY = 5;

const NORMAL: SwapTimings = {
  flipDelayMs: 110,
  flipOutMs: 105,
  landDelayMs: 60,
  zResetMs: 650,
  sparks: 9,
  wobble: -0.55,
};

const FAST: SwapTimings = {
  flipDelayMs: 60,
  flipOutMs: 70,
  landDelayMs: 30,
  zResetMs: 650,
  sparks: 5,
  wobble: -0.3,
};

/** Timings of the normal swap (110/105/60 ms) or the fast variant (60/70/30 ms). */
export function swapTimings(fast: boolean): SwapTimings {
  return fast ? FAST : NORMAL;
}

/**
 * Sign of the lift rotation: tiles in the left half tilt counter-clockwise (−1),
 * tiles in the right half clockwise (+1).
 */
export function liftRotationSign(col: number, n: number): -1 | 1 {
  return col * 2 < n ? -1 : 1;
}

/** Stereo pan of a column, from −0.6 (leftmost) to 0.6 (rightmost). */
export function columnPan(col: number, n: number): number {
  if (n <= 1) return 0;
  return -0.6 + (1.2 * col) / (n - 1);
}

/** Original parts remaining. Never negative. */
export function remaining(total: number, replaced: number): number {
  return Math.max(0, total - replaced);
}

/** True when the live region should announce after `replaced` pieces: every 5th piece and the last. */
export function shouldAnnounce(replaced: number, total: number): boolean {
  if (replaced <= 0 || total <= 0) return false;
  return replaced % ANNOUNCE_EVERY === 0 || replaced >= total;
}

/** True when replacement number `k` (1-based) shows a poetic line instead of the piece line. */
export function isPoeticTurn(k: number): boolean {
  return k > 0 && k % POETIC_EVERY === 0;
}

/** Fill `{name}` placeholders in a template. */
export function fillTemplate(template: string, values: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{(\w+)\}/g, (m, key: string) => {
    const v = values[key];
    return v === undefined ? m : String(v);
  });
}
