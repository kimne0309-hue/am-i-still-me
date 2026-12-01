/**
 * T3 Shatter-In, the crack (motion.md T3): grid lines flash, every tile is kicked outward
 * (delayed by its distance from the center), the portrait wobbles, sparks fly, the crack sounds.
 * The kick values are cosmetic and use `Math.random`, so they do not consume the run's seeded RNG.
 * The framing UI `outDown` lives in the framing screen's depart; the entrance of the ritual UI
 * lives in the ritual screen's arrive.
 */
import { shatterKicks } from '../../core/shatter';
import { prefersReducedMotion, wait } from '../../motion/animate';
import { PRESETS } from '../../motion/spring';
import { burst } from '../../render/fx';
import type { PortraitView } from '../../render/portrait-view';
import { sound } from './hooks';

/** Wobble kick on the portrait frame at the crack. */
const CRACK_WOBBLE = -0.9;
/** Sparks emitted at the crack. */
const CRACK_SPARKS = 30;

/**
 * Play the crack on `view`. `portrait` is the portrait wrapper (for the spark origin) and
 * `isCurrent` reports whether the owning sequence is still valid (epoch check).
 * Reduced motion: no flash, kicks, wobble or sparks (the view methods and `burst` are no-ops);
 * only the sound plays.
 */
export function playCrack(view: PortraitView, portrait: HTMLElement, isCurrent: () => boolean): void {
  sound('crack');
  if (prefersReducedMotion()) return;
  view.flashGrid();
  view.wobble(CRACK_WOBBLE);
  const r = portrait.getBoundingClientRect();
  burst('spark', r.left + r.width / 2, r.top + r.height / 2, r.width * 0.5, CRACK_SPARKS);
  for (const k of shatterKicks(view.gridSize, Math.random)) {
    void wait(k.delayMs).then(() => {
      if (!isCurrent()) return;
      view.kick(k.i, 'ox', k.vx, PRESETS.jelly);
      view.kick(k.i, 'oy', k.vy, PRESETS.jelly);
      view.kick(k.i, 'rot', k.vr, PRESETS.jelly);
      view.kick(k.i, 'sc', k.vs, PRESETS.jelly);
    });
  }
}
