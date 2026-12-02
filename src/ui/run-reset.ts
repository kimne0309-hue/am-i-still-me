/**
 * Memory release and fresh state for a new run (R11.2, qa E8).
 * Registered as the scene manager's reset hook; runs on every RESTART and on BEGIN AGAIN.
 */
import { freshSeed } from '../core/restore';
import { mulberry32 } from '../core/rng';
import { initialSession } from '../core/state';
import { disposeCanvas } from '../render/image';
import { clearPortraits } from './portraits';
import { setResetHook, type AppContext } from './scenes';
import { releaseRun } from './screens/preparing';
import { hideMist } from './transitions/mist-wall';
import { hideShade } from './transitions/shade';

/** Grid size every new run starts with (the framing default). */
const DEFAULT_GRID = 6;

/**
 * Release everything the finished run held: tile views and the prepared run (canvases set to 0×0),
 * the decoded source (the `?test=1` fixture is shared and kept), the crop and the session, and pick
 * a new seed unless `?seed=` fixed it. Portrait canvases A/B keep their size but are blanked.
 */
export function resetRun(ctx: AppContext): void {
  releaseRun(ctx);
  clearPortraits();
  void hideShade(false);
  hideMist();

  const shared = window.__app?.fixture() ?? null;
  if (ctx.source && ctx.source !== shared) disposeCanvas(ctx.source);
  ctx.source = shared;
  ctx.crop = null;
  ctx.session = initialSession();
  ctx.gridSize = DEFAULT_GRID;

  if (!ctx.seedFixed) {
    ctx.baseSeed = freshSeed(ctx.baseSeed, (Date.now() ^ Math.floor(Math.random() * 0x100000000)) >>> 0);
    ctx.rng = mulberry32(ctx.baseSeed);
  }
}

/** Install {@link resetRun} as the scene manager's reset hook. */
export function installRunReset(): void {
  setResetHook(resetRun);
}
