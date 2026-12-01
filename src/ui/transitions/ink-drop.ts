/**
 * T1 Ink Drop (landing → offering): a cyan ring expands from the activation point while the
 * incoming scene is revealed through a growing circular clip-path (motion.md T1).
 */
import { farthestCornerDistance, inkRevealRadius, inkRingDiameter } from '../../core/ink-drop-math';
import { anim, prefersReducedMotion } from '../../motion/animate';

/** A point in viewport (client) coordinates. */
export interface InkOrigin {
  readonly x: number;
  readonly y: number;
}

/** Duration of the ring and the clip-path reveal in ms. */
export const INK_DURATION = 1050;

let whooshHook: (() => void) | null = null;

/** Register the whoosh sound hook played when the ink drop starts (audio module plugs in later). */
export function setInkDropSoundHook(hook: (() => void) | null): void {
  whooshHook = hook;
}

/**
 * Start the ink drop: ring at `--z-ring` plus a clip-path reveal on `dest`.
 * Returns immediately; the ring removes itself when it finishes (or is cancelled).
 * In reduced motion nothing is drawn (no ring, no clip-path).
 */
export function startInkDrop(dest: HTMLElement | null, origin: InkOrigin): void {
  if (prefersReducedMotion()) return;
  whooshHook?.();

  const rMax = farthestCornerDistance(origin.x, origin.y, window.innerWidth, window.innerHeight);
  const diameter = inkRingDiameter(rMax);

  const ring = document.createElement('div');
  ring.className = 'ink-ring';
  ring.setAttribute('aria-hidden', 'true');
  ring.style.left = `${origin.x}px`;
  ring.style.top = `${origin.y}px`;
  document.body.append(ring);
  // Single allowed layout-property animation (width/height) per tech.md.
  void anim(
    ring,
    [
      { width: '0px', height: '0px', opacity: 0, offset: 0 },
      { width: `${diameter * 0.08}px`, height: `${diameter * 0.08}px`, opacity: 1, offset: 0.08 },
      { width: `${diameter * 0.62}px`, height: `${diameter * 0.62}px`, opacity: 0.9, offset: 0.62 },
      { width: `${diameter}px`, height: `${diameter}px`, opacity: 0, offset: 1 },
    ],
    { ease: 'inOut', dur: INK_DURATION, fill: 'forwards' },
  ).then(() => ring.remove());

  if (dest) {
    const r = inkRevealRadius(rMax);
    void anim(
      dest,
      [
        { clipPath: `circle(0px at ${origin.x}px ${origin.y}px)`, offset: 0 },
        { clipPath: `circle(${r}px at ${origin.x}px ${origin.y}px)`, offset: 1 },
      ],
      { ease: 'inOut', dur: INK_DURATION, fill: 'backwards' },
    );
  }
}
