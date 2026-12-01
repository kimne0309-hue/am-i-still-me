/**
 * T2 "Offering Lands" (offering → framing), motion.md §4 and §10.
 *
 * Split in two halves that match the scene manager's depart/arrive:
 *  - {@link offeringLandsDepart}: other elements `outDown`, the chosen card shrinks away; the
 *    manager is released at T2 + 340 ms (the exits keep running, `fill: 'forwards'`, while the
 *    offering scene is kept visible and inert for {@link T2_KEEP_MS}).
 *  - {@link offeringLandsArrive}: the shared portrait A falls with `in` (never `jelly`), squashes
 *    on landing with `jelly`, dust + thud + a 4 px shake; the framing UI enters on the T2 timeline.
 *
 * Reduced motion: no fall, squash, shake or dust. The portrait and UI fade in; waits are capped
 * by `wait()` at 220 ms.
 */
import { T2, T2_KEEP_MS, framingDelays, landingEdge, type FramingDelays } from '../../core/offering-lands';
import { anim, enter, leave, outDown, prefersReducedMotion, wait } from '../../motion/animate';
import { shake } from '../../motion/micro';
import { getEpoch, getScene } from '../scenes';
import { getPortraitElement, layoutDrift, layoutFor, setLayoutLocked } from '../portraits';
import { dust, sound } from './hooks';

export { T2_KEEP_MS };

/** The chosen card: scale 1 → 1.06 (offset .3) → .5, y −40 px, opacity → 0. */
const chosenCardOut: Keyframe[] = [
  { opacity: 1, transform: 'translateY(0) scale(1)', offset: 0 },
  { opacity: 1, transform: 'translateY(-12px) scale(1.06)', offset: 0.3 },
  { opacity: 0, transform: 'translateY(-40px) scale(.5)', offset: 1 },
];

/** The fall: from far above, tilted and slightly small, to the slot. Opacity opens early. */
const fall: Keyframe[] = [
  { opacity: 0, transform: 'translateY(-78vh) rotate(-9deg) scale(.92)', offset: 0 },
  { opacity: 1, transform: 'translateY(-78vh) rotate(-9deg) scale(.92)', offset: 0.05 },
  { opacity: 1, transform: 'none', offset: 1 },
];

/** Landing squash, recovered with `jelly` (transform-origin bottom centre). */
const squash: Keyframe[] = [{ transform: 'scale(1.14, .84)' }, { transform: 'none' }];

/**
 * Departure half of T2. Starts every exit, then waits until the portrait should start to fall
 * (T2 + 340 ms). `chosen` is the card that produced the image (upload or webcam), or null.
 * Resolves early when the epoch changes.
 */
export async function offeringLandsDepart(ep: number, root: HTMLElement, chosen: HTMLElement | null): Promise<void> {
  const els = Array.from(
    root.querySelectorAll<HTMLElement>('.offering__title, .offer-card, .offering__hint, .offering__back, .offering__privacy'),
  );
  const others = els.filter((el) => el !== chosen);
  // Not awaited: the exits finish while the framing scene is already arriving.
  others.forEach((el, i) => {
    void leave(el, outDown, { ease: 'out', dur: T2.exitDur, delay: i * T2.exitStagger });
  });
  if (chosen) void leave(chosen, chosenCardOut, { ease: 'in', dur: T2.cardDur });
  await wait(T2.fallStart);
  if (ep !== getEpoch()) return;
}

/** Entrance builder supplied by the framing screen: starts its animations with the given delays. */
export type FramingEntrance = (delays: FramingDelays) => Promise<unknown>[];

/**
 * Arrival half of T2 (runs once framing is shown). Wrapper A is already positioned over the
 * framing slot; its fall animation (`fill: 'backwards'`) keeps it hidden until it drops.
 * Resolves after BEGIN has appeared and the landing has settled.
 */
export async function offeringLandsArrive(ep: number, enterUi: FramingEntrance): Promise<void> {
  const portrait = getPortraitElement('A');
  const reduced = prefersReducedMotion();
  // The relayout observer would cancel the fall (place() cancels its own animations).
  setLayoutLocked(true);
  try {
    const ui = enterUi(framingDelays());
    const falling = enter(portrait, fall, { ease: 'in', dur: T2.fallDur, delay: T2.fallDelay });
    const landed = falling.then(async () => {
      if (ep !== getEpoch() || reduced) return;
      const edge = landingEdge(portrait.getBoundingClientRect());
      dust(edge.x, edge.y, edge.width, T2.dustCount);
      sound('thud');
      portrait.style.transformOrigin = '50% 100%';
      const squashed = anim(portrait, squash, { ease: 'jelly' });
      const app = document.getElementById('app');
      if (app) void shake(app, { amplitude: T2.shakeAmplitude, duration: T2.shakeDuration });
      await squashed;
      portrait.style.transformOrigin = '';
    });
    await Promise.all([...ui, landed]);
  } finally {
    portrait.style.transformOrigin = '';
    if (ep === getEpoch()) {
      setLayoutLocked(false);
      if (getScene() === 'framing' && layoutDrift() > 2) layoutFor('framing');
    }
  }
}
