/**
 * Pure math for the FX layer (motion.md §6 fly-back path, §7 particles). No DOM access.
 * Randomness is always injected as `rand: () => number` returning [0, 1).
 */

/** Maximum number of live particles (tech.md). */
export const PARTICLE_CAP = 320;

/** Default flight duration in milliseconds (motion.md §6). */
export const FLY_DURATION_MS = 620;

/** The three particle kinds. */
export type ParticleKind = 'spark' | 'dust' | 'smoke';

/** One live particle. Positions and velocities are CSS px / px per second. */
export interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Seconds lived. */
  age: number;
  /** Total lifetime in seconds. */
  life: number;
  /** Drawn radius in CSS px. */
  r: number;
  /** Phase offset of the sine drift / sway. */
  phase: number;
  /** Drift or sway amplitude in px/s. */
  amp: number;
}

/** Cubic ease in/out, clamped to t ∈ [0, 1]. */
export function easeInOutCubic(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

/** Point of a quadratic Bézier with end points `p0`, `p1` and control `c` at parameter `t`. */
export function bezierPoint(p0: number, c: number, p1: number, t: number): number {
  const u = 1 - t;
  return u * u * p0 + 2 * u * t * c + t * t * p1;
}

/**
 * Control point of a fly-back arc. x = midpoint + 35·jitter (jitter ∈ [-1, 1]);
 * y = min(y0, y1) − min(240, 0.42·distance) − 20, so tiles leap up before landing.
 */
export function flyControlPoint(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  jitter: number,
): { x: number; y: number } {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  return {
    x: (x0 + x1) / 2 + 35 * jitter,
    y: Math.min(y0, y1) - Math.min(240, 0.42 * dist) - 20,
  };
}

/** Delay between consecutive flying tiles in ms: clamp(1500 / N², 20, 70). */
export function flyStagger(n: number): number {
  return Math.min(70, Math.max(20, 1500 / (n * n)));
}

/**
 * Mid-flight look at progress `t` ∈ [0, 1]: size bulge `1 + 0.22·sin(πt)`,
 * rotation `0.35·sin(πt)` toward the travel direction (sign of `dx`), glow blur `18·sin(πt)`.
 */
export function flyPose(t: number, dx: number): { bulge: number; rotation: number; glow: number } {
  const s = Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
  const dir = dx < 0 ? -1 : 1;
  return { bulge: 1 + 0.22 * s, rotation: 0.35 * s * dir, glow: 18 * s };
}

/** Linear interpolation. */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Append `items` to `list` and return a new array of at most `cap` entries,
 * dropping the oldest (front) entries first. Never mutates its inputs.
 */
export function capPush<T>(list: readonly T[], items: readonly T[], cap: number = PARTICLE_CAP): T[] {
  const all = list.concat(items);
  return all.length > cap ? all.slice(all.length - cap) : all;
}

function between(rand: () => number, lo: number, hi: number): number {
  return lo + (hi - lo) * rand();
}

/**
 * Create a particle at (x, y). `spread` is the full width/height of the square spawn area
 * centred on (x, y): the position is offset by ±spread/2 on each axis.
 */
export function spawnParticle(
  kind: ParticleKind,
  x: number,
  y: number,
  spread: number,
  rand: () => number,
): Particle {
  const px = x + (rand() - 0.5) * spread;
  const py = y + (rand() - 0.5) * spread;
  const phase = rand() * Math.PI * 2;
  switch (kind) {
    case 'spark':
      return {
        kind, x: px, y: py, phase, amp: 22,
        vx: between(rand, -35, 35), vy: between(rand, -160, -50),
        age: 0, life: between(rand, 0.7, 1.5), r: between(rand, 4, 10),
      };
    case 'dust':
      return {
        kind, x: px, y: py, phase, amp: 0,
        vx: between(rand, -85, 85), vy: between(rand, -140, -40),
        age: 0, life: between(rand, 0.45, 0.95), r: between(rand, 3, 7),
      };
    case 'smoke':
      return {
        kind, x: px, y: py, phase, amp: 10,
        vx: 0, vy: between(rand, -52, -22),
        age: 0, life: between(rand, 2.2, 3.8), r: between(rand, 24, 40),
      };
  }
}

/** Advance a particle by `dt` seconds (mutates and returns it). Returns the same object. */
export function stepParticle(p: Particle, dt: number): Particle {
  p.age += dt;
  switch (p.kind) {
    case 'spark':
      p.vy *= Math.exp(-0.8 * dt);
      p.x += (p.vx + p.amp * Math.sin(p.phase + p.age * 6)) * dt;
      p.y += p.vy * dt;
      break;
    case 'dust':
      p.vy += 260 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      break;
    case 'smoke':
      p.x += (p.vx + p.amp * Math.sin(p.phase + p.age * 1.7)) * dt;
      p.y += p.vy * dt;
      p.r += 16 * dt;
      break;
  }
  return p;
}

/** True once the particle has outlived its lifetime. */
export function isDead(p: Particle): boolean {
  return p.age >= p.life;
}

/** Alpha of a particle: spark 1→0, dust 0.8→0, smoke 0.45·sin(πk), with k = age/life. */
export function particleAlpha(p: Particle): number {
  const k = Math.min(1, Math.max(0, p.age / p.life));
  switch (p.kind) {
    case 'spark':
      return 1 - k;
    case 'dust':
      return 0.8 * (1 - k);
    case 'smoke':
      return 0.45 * Math.sin(Math.PI * k);
  }
}
