/**
 * The mist wall (design.md §8.4, motion.md T6): three layered radial highlights over a dark
 * blue-grey base, blurred 12 px, layer `--z-mist-wall`. T6 fades it in over the ship, lays out the
 * verdict underneath, then lifts it.
 */
import { leave } from '../../motion/animate';
import { T6 } from '../../core/verdict';

let el: HTMLDivElement | null = null;
let token = 0;

function ensureMist(): HTMLDivElement {
  if (el) return el;
  const d = document.createElement('div');
  d.className = 'mist-wall';
  d.setAttribute('aria-hidden', 'true');
  d.hidden = true;
  document.body.append(d);
  el = d;
  return d;
}

/**
 * T6: fade the wall in (opacity 0 → 1, scale 1.15 → 1, 800 ms `gentle`; opacity only in
 * reduced motion). Resolves when it is fully opaque. The wall stays at opacity 1 afterwards.
 */
export async function mistIn(): Promise<void> {
  const d = ensureMist();
  token++;
  d.getAnimations().forEach((a) => a.cancel());
  d.classList.remove('mist-wall--solid');
  d.hidden = false;
  await leave(
    d,
    [
      { opacity: 0, transform: 'scale(1.15)' },
      { opacity: 1, transform: 'scale(1)' },
    ],
    { ease: 'gentle', dur: T6.MIST_IN_MS },
  );
}

/** Show the wall fully opaque at once (used when the verdict is entered without T6, e.g. `jump`). */
export function holdMist(): void {
  const d = ensureMist();
  token++;
  d.getAnimations().forEach((a) => a.cancel());
  d.hidden = false;
  d.classList.add('mist-wall--solid');
}

/**
 * T6: lift the wall (opacity 1 → 0, scale 1 → 1.12, 1300 ms `gentle`; opacity only in reduced
 * motion), then hide it. Resolves when it is gone. A newer call or {@link hideMist} wins.
 */
export async function mistOut(): Promise<void> {
  const d = ensureMist();
  const mine = ++token;
  d.getAnimations().forEach((a) => a.cancel());
  d.hidden = false;
  d.classList.add('mist-wall--solid'); // keep it opaque for the frame between cancel and start
  await leave(
    d,
    [
      { opacity: 1, transform: 'scale(1)' },
      { opacity: 0, transform: 'scale(1.12)' },
    ],
    { ease: 'gentle', dur: T6.MIST_OUT_MS },
  );
  if (mine !== token) return;
  hideMist();
}

/** Remove the wall immediately (leaving the verdict, RESTART, jump). */
export function hideMist(): void {
  if (!el) return;
  token++;
  el.getAnimations().forEach((a) => a.cancel());
  el.classList.remove('mist-wall--solid');
  el.hidden = true;
}
