/** Pure geometry for the T1 Ink Drop transition (no DOM). */

/**
 * Distance from the point (x, y) to the farthest corner of a w×h viewport (Rmax).
 * The point may lie outside the viewport; the result is always ≥ 0.
 */
export function farthestCornerDistance(x: number, y: number, w: number, h: number): number {
  const dx = Math.max(Math.abs(x), Math.abs(w - x));
  const dy = Math.max(Math.abs(y), Math.abs(h - y));
  return Math.hypot(dx, dy);
}

/** Ring diameter for the ink drop: 2·Rmax + 60 (motion.md T1). */
export function inkRingDiameter(rMax: number): number {
  return 2 * rMax + 60;
}

/** Clip-path radius the incoming scene reveals to: Rmax + 30 (motion.md T1). */
export function inkRevealRadius(rMax: number): number {
  return rMax + 30;
}
