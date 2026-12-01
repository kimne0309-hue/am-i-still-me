/**
 * The snuff shade (design.md §8.4): a 260vmax circle with a radial gradient (transparent to 9%,
 * dark from 17%) centered on the question portrait. Layer `--z-shade`, pointer-events none.
 * Shown by T4; T5 calls {@link hideShade} to expand it away.
 */
import { anim, leave, prefersReducedMotion } from '../../motion/animate';

/** Minimal rectangle (a DOMRect satisfies it). */
export interface ShadeRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

let el: HTMLDivElement | null = null;
let token = 0;

function ensureShade(): HTMLDivElement {
  if (el) return el;
  const d = document.createElement('div');
  d.className = 'shade';
  d.setAttribute('aria-hidden', 'true');
  d.hidden = true;
  document.body.append(d);
  el = d;
  return d;
}

/** Center the shade on `rect` (viewport coordinates). No animation. */
export function centerShade(rect: ShadeRect): void {
  if (!el || el.hidden) return;
  el.style.left = `${rect.left + rect.width / 2}px`;
  el.style.top = `${rect.top + rect.height / 2}px`;
}

/** True while the shade is visible. */
export function isShadeShown(): boolean {
  return el !== null && !el.hidden;
}

/**
 * T4: show the shade centered on `rect`: scale 2.4 → 1 and opacity 0 → 1 over 1400 ms `gentle`
 * (opacity only in reduced motion). Resolves when the animation has finished.
 */
export async function showShade(rect: ShadeRect): Promise<void> {
  const d = ensureShade();
  token++; // invalidates a pending hideShade
  d.getAnimations().forEach((a) => a.cancel());
  d.hidden = false;
  centerShade(rect);
  await leave(
    d,
    [
      { opacity: 0, transform: 'scale(2.4)' },
      { opacity: 1, transform: 'scale(1)' },
    ],
    { ease: 'gentle', dur: 1400 },
  );
}

/**
 * Hide the shade. Without `animate` it disappears at once (RESTART, jump, leaving the flow).
 * With `animate` it expands away (scale 1 → 1.8, fade, 900 ms) as in T5.
 */
export async function hideShade(animate = false): Promise<void> {
  if (!el || el.hidden) return;
  const d = el;
  const mine = ++token;
  if (!animate || prefersReducedMotion()) {
    if (animate) {
      await anim(d, [{ opacity: 1 }, { opacity: 0 }], { ease: 'gentle', dur: 200, fill: 'forwards' });
    }
    if (mine !== token) return;
    d.getAnimations().forEach((a) => a.cancel());
    d.hidden = true;
    return;
  }
  await leave(
    d,
    [
      { opacity: 1, transform: 'scale(1)' },
      { opacity: 0, transform: 'scale(1.8)' },
    ],
    { ease: 'gentle', dur: 900 },
  );
  if (mine !== token) return;
  d.getAnimations().forEach((a) => a.cancel());
  d.hidden = true;
}
