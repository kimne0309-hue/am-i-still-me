/**
 * Odometer (motion.md M9): the old number slides up and fades (260 ms `out`), the new one slides
 * in from below (`pop`). Both overlap in one CSS grid cell. Stale outgoing numbers are removed
 * immediately, so rapid updates never pile up elements.
 */
import { enter, leave } from '../../motion/animate';

const NUM_CLASS = 'ritual__num';

function makeNumber(text: string): HTMLSpanElement {
  const el = document.createElement('span');
  el.className = NUM_CLASS;
  el.dataset.value = text;
  el.textContent = text;
  return el;
}

/**
 * Show `text` in the odometer cell `odo`. With `animate` the change slides; without it the
 * number is replaced instantly. Does nothing when the text is already shown.
 */
export function setOdometer(odo: HTMLElement, text: string, animate: boolean): void {
  const spans = Array.from(odo.children).filter((c): c is HTMLElement => c instanceof HTMLElement);
  const current = spans[spans.length - 1];
  if (current && current.dataset.value === text) return;
  if (!animate || !current) {
    spans.forEach((s) => s.remove());
    odo.append(makeNumber(text));
    return;
  }
  spans.slice(0, -1).forEach((s) => s.remove());
  current.setAttribute('aria-hidden', 'true');
  void leave(
    current,
    [
      { opacity: 1, transform: 'translateY(0)' },
      { opacity: 0, transform: 'translateY(-0.6em)' },
    ],
    { ease: 'out', dur: 260 },
  ).then(() => current.remove());
  const next = makeNumber(text);
  odo.append(next);
  void enter(
    next,
    [
      { opacity: 0, transform: 'translateY(0.6em)' },
      { opacity: 1, transform: 'translateY(0)' },
    ],
    { ease: 'pop' },
  );
}
