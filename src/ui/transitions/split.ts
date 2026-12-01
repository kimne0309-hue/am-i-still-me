/**
 * T5 The Split, shared parts (motion.md T5, §6): the question leaving, the canvas un-dim and the
 * fly-back of the original pieces from portrait A into portrait B.
 */
import { pieceCoord, pieceRect } from '../../core/grid';
import { QUESTION_OUT_MS, QUESTION_OUT_STAGGER_MS, flyBackPlan } from '../../core/split';
import type { SessionData } from '../../core/state';
import { leave, outShrink, prefersReducedMotion } from '../../motion/animate';
import { PRESETS } from '../../motion/spring';
import { burst, fly } from '../../render/fx';
import type { PortraitView } from '../../render/portrait-view';
import type { PreparedRun } from '../../render/precompute';
import { getPortraitCanvas, getPortraitElement } from '../portraits';
import { sound } from './hooks';

/** Squash of a landing tile: `sy` starts here and springs back to 1. */
const LAND_SY = 0.72;
/** Scale of a landing tile before it springs back to 1. */
const LAND_SC = 1.12;
/** Wobble kick of portrait B per landing. */
const LAND_WOBBLE = -0.22;
/** Dust particles per landing. */
const LAND_DUST = 3;

/**
 * Question side of T5: the letters fly up and fade (240 ms `in`, stagger 7) while the answers
 * shrink out. Resolves when everything has left.
 */
export async function questionOut(text: HTMLElement, answers: readonly HTMLElement[]): Promise<void> {
  const jobs: Promise<unknown>[] = [];
  const letters = Array.from(text.querySelectorAll<HTMLElement>('.ltr'));
  if (letters.length === 0 || prefersReducedMotion()) {
    jobs.push(leave(text, [{ opacity: 1 }, { opacity: 0 }], { ease: 'in', dur: QUESTION_OUT_MS }));
  } else {
    letters.forEach((ltr, i) => {
      jobs.push(
        leave(
          ltr,
          [
            { opacity: 1, transform: 'translateY(0)' },
            { opacity: 0, transform: 'translateY(-1.2em)' },
          ],
          { ease: 'in', dur: QUESTION_OUT_MS, delay: i * QUESTION_OUT_STAGGER_MS },
        ),
      );
    });
  }
  for (const b of answers) jobs.push(leave(b, outShrink, { ease: 'in', dur: QUESTION_OUT_MS }));
  await Promise.all(jobs);
}

/** Undo the T4 dim of canvas A: fade back to full opacity, then drop every animation on the canvas. */
export async function undimCanvas(): Promise<void> {
  const canvas = getPortraitCanvas('A');
  const current = parseFloat(getComputedStyle(canvas).opacity);
  if (!(current < 0.999)) {
    canvas.getAnimations().forEach((a) => a.cancel());
    return;
  }
  await leave(canvas, [{ opacity: current }, { opacity: 1 }], { ease: 'gentle', dur: 700 });
  canvas.getAnimations().forEach((a) => a.cancel());
}

/** Wait until the portrait wrappers' own (FLIP / pop) animations have finished. */
async function settlePortraits(): Promise<void> {
  const running = [getPortraitElement('A'), getPortraitElement('B')]
    .flatMap((el) => el.getAnimations())
    .filter((a) => !(a instanceof CSSAnimation) && !(a instanceof CSSTransition));
  await Promise.all(running.map((a) => a.finished.then(() => null, () => null)));
}

/** Everything the fly-back needs. */
export interface FlyBackOptions {
  readonly run: PreparedRun;
  readonly session: SessionData;
  readonly viewA: PortraitView;
  readonly viewB: PortraitView;
  /** False once the epoch changed or the views were released: stops all further work. */
  readonly isCurrent: () => boolean;
}

/**
 * The fly-back (motion.md §6): a copy of every original tile leaves A's tile, arcs over and lands in
 * B's slot `inverseMap[piece]`, turning that tile 'original' with a jelly squash, wobble, tick and
 * dust. Positions are read once both wrappers have settled. Resolves when every tile has landed
 * (immediately in reduced motion, where all tiles land at once).
 */
export async function runFlyBack(opts: FlyBackOptions): Promise<void> {
  const { run, session, viewA, viewB, isCurrent } = opts;
  await settlePortraits();
  if (!isCurrent()) return;
  const n = viewA.gridSize;
  const rm = prefersReducedMotion();
  const rectA = getPortraitCanvas('A').getBoundingClientRect();
  const rectB = getPortraitCanvas('B').getBoundingClientRect();
  const size0 = rectA.width / n;
  const size1 = rectB.width / n;
  const plan = flyBackPlan(session.replacementOrder, session.inverseMap, n);

  const flights = plan.map((step) => {
    const from = viewA.tileScreen(step.fromIndex);
    const to = viewB.tileScreen(step.toSlot);
    const { row, col } = pieceCoord(n, step.piece);
    const src = pieceRect(n, run.side, row, col);
    return fly({
      image: run.original,
      sx: src.x,
      sy: src.y,
      sw: src.w,
      sh: src.h,
      x0: from.x,
      y0: from.y,
      size0,
      x1: to.x,
      y1: to.y,
      size1,
      delay: step.delayMs,
      onLand: () => {
        if (!isCurrent()) return;
        viewB.setFace(step.toSlot, 'original');
        sound('tick');
        if (rm) return;
        viewB.setProp(step.toSlot, 'sy', LAND_SY);
        viewB.move(step.toSlot, 'sy', 1, PRESETS.jelly);
        viewB.setProp(step.toSlot, 'sc', LAND_SC);
        viewB.move(step.toSlot, 'sc', 1, PRESETS.jelly);
        viewB.wobble(LAND_WOBBLE);
        burst('dust', to.x, to.y, size1 * 0.6, LAND_DUST);
      },
    });
  });
  await Promise.all(flights);
}
