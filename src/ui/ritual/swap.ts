/**
 * Tile swap choreography (motion.md M13): lift → flip → land, on top of PortraitView primitives.
 *
 * Normal: lift (scale 1.17, rot ±0.06 rad, z-top, `snappy`), flip after 110 ms (scaleX 1 → 0 over
 * 105 ms easeInQuad, face swap, 0 → 1 with `pop`), whisper panned by column and 9 sparks, land
 * 60 ms later (scale → 1, rot → 0 with `jelly`, wobble −0.55), z reset at 650 ms.
 * Fast variant (auto after 8 pieces, restore): 60/70/30 ms, 5 sparks, wobble −0.3.
 *
 * Rotation sign: tiles in the left half of the grid tilt counter-clockwise (negative), tiles in
 * the right half clockwise (positive).
 *
 * Every wait is followed by an `isCurrent()` check. A cancelled swap snaps the tile to a
 * consistent final state (target face, rest props, z 0) instead of stopping half-flipped.
 */
import {
  LIFT_ROT,
  LIFT_SCALE,
  LIFT_Z,
  REDUCED_SWAP_ALPHA,
  columnPan,
  liftRotationSign,
  swapTimings,
} from '../../core/swap-math';
import { TILE_PROP_NAMES, REST_VALUES } from '../../core/portrait-tiles';
import { prefersReducedMotion, wait } from '../../motion/animate';
import { PRESETS } from '../../motion/spring';
import { burst } from '../../render/fx';
import type { PortraitView, TileFace } from '../../render/portrait-view';
import { sound } from '../transitions/hooks';

/** Options of {@link swapTile}. */
export interface SwapOptions {
  /** Use the fast variant (auto after 8 pieces, restore). */
  fast: boolean;
  /** Face the tile ends with: 'ghost' for a replacement, 'original' for a restore. */
  toFace: Exclude<TileFace, 'empty'>;
  /** Returns false once the run was cancelled (epoch changed, view replaced). */
  isCurrent: () => boolean;
  /** Tile size in CSS px, used as the spawn area of the sparks. Default 0 (exact point). */
  tileSize?: number;
}

/** Snap a tile to its final, resting state. */
function finalize(view: PortraitView, i: number, toFace: TileFace): void {
  view.setFace(i, toFace);
  for (const name of TILE_PROP_NAMES) view.setProp(i, name, REST_VALUES[name]);
  view.setZ(i, 0);
}

/** Reduced-motion swap: the face changes and fades from alpha .35 to 1. No transforms, sparks or wobble. */
async function swapReduced(view: PortraitView, i: number, opts: SwapOptions): Promise<void> {
  view.setProp(i, 'alpha', REDUCED_SWAP_ALPHA);
  view.setFace(i, opts.toFace);
  sound('whisper', { pan: columnPan(view.getTile(i).col, view.gridSize) });
  await wait(90);
  finalize(view, i, opts.toFace);
}

/**
 * Swap tile `i` (slot index of portrait A) to `opts.toFace` with the M13 choreography.
 * Resolves when the tile is back at rest (z reset). Several swaps may run at once; each tile is independent.
 */
export async function swapTile(view: PortraitView, i: number, opts: SwapOptions): Promise<void> {
  if (prefersReducedMotion()) {
    await swapReduced(view, i, opts);
    return;
  }
  const tile = view.getTile(i);
  const n = view.gridSize;
  const T = swapTimings(opts.fast);
  const abort = (): boolean => {
    if (opts.isCurrent()) return false;
    finalize(view, i, opts.toFace);
    return true;
  };

  // Lift.
  view.setZ(i, LIFT_Z);
  view.move(i, 'sc', LIFT_SCALE, PRESETS.snappy);
  view.move(i, 'rot', liftRotationSign(tile.col, n) * LIFT_ROT, PRESETS.snappy);

  // Flip out.
  await wait(T.flipDelayMs);
  if (abort()) return;
  const flip = tile.props.flip;
  flip.spring.set(0);
  flip.startTween({ from: 1, to: 0, dur: T.flipOutMs / 1000, ease: 'easeInQuad' });
  view.invalidate();
  await wait(T.flipOutMs);
  if (abort()) return;

  // Swap face at the midpoint, flip back in.
  view.setFace(i, opts.toFace);
  flip.set(0);
  view.move(i, 'flip', 1, PRESETS.pop);
  sound('whisper', { pan: columnPan(tile.col, n) });
  const at = view.tileScreen(i);
  burst('spark', at.x, at.y, opts.tileSize ?? 0, T.sparks);

  // Land.
  await wait(T.landDelayMs);
  if (abort()) return;
  view.move(i, 'sc', 1, PRESETS.jelly);
  view.move(i, 'rot', 0, PRESETS.jelly);
  view.wobble(T.wobble);

  // Reset z.
  await wait(Math.max(0, T.zResetMs - T.flipDelayMs - T.flipOutMs - T.landDelayMs));
  if (abort()) return;
  view.setZ(i, 0);
}
