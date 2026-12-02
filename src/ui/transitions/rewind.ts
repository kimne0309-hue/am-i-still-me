/**
 * T7 Rewind (motion.md): UI elements scale 1 → 1.06 (offset .25) → 0 with rotate 8°, opacity → 0,
 * 440 ms `in`, stagger 45 ms. Portraits do the same with rotate −10° over 480 ms. Whoosh.
 * The landing entrance follows from the landing screen's own `arrive`.
 */
import { REWIND_PORTRAIT, REWIND_UI, rewindSchedule } from '../../core/restore';
import { PORTRAIT_KEYS } from '../../core/layout-map';
import { leave } from '../../motion/animate';
import { getPortraitElement } from '../portraits';
import { sound } from './hooks';

function frames(rotateDeg: number, opacity: number): Keyframe[] {
  return [
    { opacity, transform: 'scale(1) rotate(0deg)', offset: 0 },
    { transform: `scale(${REWIND_UI.midScale}) rotate(${rotateDeg * 0.25}deg)`, offset: REWIND_UI.midOffset },
    { opacity: 0, transform: `scale(0) rotate(${rotateDeg}deg)`, offset: 1 },
  ];
}

/**
 * Play the rewind on `uiEls` (staggered) and on every visible portrait wrapper.
 * Resolves when everything has gone (or immediately fades in reduced motion).
 */
export async function rewindOut(uiEls: readonly HTMLElement[]): Promise<void> {
  sound('whoosh');
  const { delays } = rewindSchedule(uiEls.length);
  const jobs: Promise<unknown>[] = uiEls.map((el, i) =>
    leave(el, frames(REWIND_UI.rotateDeg, 1), { ease: 'in', dur: REWIND_UI.durMs, delay: delays[i] ?? 0 }),
  );
  for (const key of PORTRAIT_KEYS) {
    const el = getPortraitElement(key);
    if (el.hidden) continue;
    const opacity = parseFloat(getComputedStyle(el).opacity);
    jobs.push(
      leave(el, frames(REWIND_PORTRAIT.rotateDeg, Number.isFinite(opacity) ? opacity : 1), {
        ease: 'in',
        dur: REWIND_PORTRAIT.durMs,
      }),
    );
  }
  await Promise.all(jobs);
}
