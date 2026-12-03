/**
 * Preparing screen (R4.4–R4.5): runs the precompute while portrait A stays in its slot,
 * then goes on to the ritual (PREPARED) or back to framing with a toast (PREPARE_ERROR).
 *
 * `go()` ignores calls while busy, so the next scene is requested after `arrive` has resolved
 * (same pattern as the framing screen).
 */
import { ensureValidCrop } from '../../core/crop';
import { getStrings } from '../../core/i18n';
import { fadeUp, enter, wait } from '../../motion/animate';
import { showToast } from '../../motion/micro';
import { disposeRun, precompute, type PreparedRun } from '../../render/precompute';
import { createPortraitView, type PortraitView } from '../../render/portrait-view';
import { getPortraitCanvas, getPortraitElement } from '../portraits';
import { getEpoch, go, onSceneChange, registerScreen, type AppContext } from '../scenes';
import type { AppState } from '../../core/state';

/** Delay before the quiet loading line appears (only shown when preparing takes visible time). */
const LINE_DELAY_MS = 450;

function sceneRoot(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-scene="preparing"]');
}

/** Build the slot and the loading line once. */
function build(root: HTMLElement): HTMLElement {
  const existing = root.querySelector<HTMLElement>('.preparing__line');
  if (existing) return existing;
  const wrap = document.createElement('div');
  wrap.className = 'preparing';
  const slot = document.createElement('div');
  slot.className = 'preparing__slot';
  slot.dataset.slot = 'A';
  const line = document.createElement('p');
  line.className = 'preparing__line';
  line.hidden = true;
  line.textContent = getStrings().preparing_line;
  wrap.append(slot, line);
  root.append(wrap);
  return line;
}

/** Free the context's prepared run, if any. */
export function releaseRun(ctx: AppContext): void {
  if (ctx.viewB) {
    ctx.viewB.destroy();
    ctx.viewB = null;
  }
  if (ctx.viewA) {
    ctx.viewA.destroy();
    ctx.viewA = null;
  }
  if (!ctx.prepared) return;
  disposeRun(ctx.prepared);
  ctx.prepared = null;
}

/** Create the tile view of portrait A (draws the tiled original once). */
function createViewA(run: PreparedRun): PortraitView {
  return createPortraitView(getPortraitCanvas('A'), getPortraitElement('A'), run);
}

/**
 * Make sure the context has a prepared run and a tile view (used when the ritual is entered
 * without passing through preparing, e.g. `jump('ritual')` under `?test=1`). Prepares from the
 * context's source (or the test fixture) with the default full-image crop.
 * Resolves false when there is nothing to prepare, the precompute fails or the epoch changed.
 */
export async function ensureRun(ep: number, ctx: AppContext): Promise<boolean> {
  if (ctx.prepared && ctx.viewA) return true;
  let source = ctx.source;
  if ((!source || source.width <= 0) && window.__app) source = window.__app.fixture();
  if (!source || source.width <= 0 || source.height <= 0) return false;
  ctx.source = source;
  const crop = ensureValidCrop(ctx.crop, source.width, source.height);
  releaseRun(ctx);
  let run: PreparedRun | null;
  try {
    run = await precompute(
      { source, crop, gridSize: ctx.gridSize, baseSeed: ctx.baseSeed, session: ctx.session },
      () => ep === getEpoch(),
    );
  } catch {
    return false;
  }
  if (!run) return false;
  if (ep !== getEpoch()) {
    disposeRun(run);
    return false;
  }
  ctx.crop = crop;
  ctx.prepared = run;
  ctx.session = run.session;
  ctx.viewA = createViewA(run);
  return true;
}

const preparing = {
  /** Run the precompute, then schedule the next scene. */
  async arrive(ep: number, ctx: AppContext): Promise<void> {
    const root = sceneRoot();
    if (!root) return;
    const line = build(root);
    line.hidden = true;
    releaseRun(ctx);

    let finished = false;
    void wait(LINE_DELAY_MS).then(() => {
      if (finished || ep !== getEpoch()) return;
      line.hidden = false;
      void enter(line, fadeUp, { ease: 'gentle' });
    });

    let run: PreparedRun | null = null;
    let failed = false;
    try {
      if (!ctx.source) throw new Error('nothing to prepare');
      ctx.crop = ensureValidCrop(ctx.crop, ctx.source.width, ctx.source.height);
      run = await precompute(
        {
          source: ctx.source,
          crop: ctx.crop,
          gridSize: ctx.gridSize,
          baseSeed: ctx.baseSeed,
          session: ctx.session,
        },
        () => ep === getEpoch(),
      );
    } catch {
      failed = true;
    }
    finished = true;
    line.hidden = true;

    if (ep !== getEpoch()) {
      if (run) disposeRun(run);
      return;
    }
    let next: AppState;
    if (failed || !run) {
      showToast(getStrings().error_prepare);
      next = 'framing'; // PREPARE_ERROR
    } else {
      ctx.prepared = run;
      ctx.session = run.session;
      ctx.viewA = createViewA(run);
      next = 'ritual'; // PREPARED
    }
    void wait(0).then(() => {
      if (ep === getEpoch()) void go(next, ctx);
    });
  },

  /** Nothing to animate out. */
  depart(): Promise<void> {
    return Promise.resolve();
  },
};

/** Register the preparing screen and release the prepared run when the flow returns to the start. */
export function registerPreparing(ctx: AppContext): void {
  registerScreen('preparing', preparing);
  onSceneChange((scene) => {
    if (scene === 'landing' || scene === 'offering' || scene === 'framing') releaseRun(ctx);
  });
}
