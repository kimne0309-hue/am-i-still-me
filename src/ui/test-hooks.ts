/**
 * `?test=1` hooks (R18.2). Exposes `window.__app` only when the query asks for it.
 * No image data is logged or stored; the fixture is painted in code.
 */
import type { AppState } from '../core/state';
import { paintFixturePortrait } from '../render/fixture';
import { layoutDrift } from './portraits';
import { getEpoch, getScene, go, isBusy, jump, onSceneChange, restart, type AppContext } from './scenes';

/** Shape of `window.__app`, polled by the e2e tests. */
export interface AppTestHooks {
  /** Current scene (live). */
  readonly scene: AppState;
  /** True while a transition runs (live). */
  readonly busy: boolean;
  /** Current epoch token (live). */
  readonly epoch: number;
  /** Max px drift between visible portraits and their slots. */
  layoutDrift(): number;
  /** Jump straight to a scene (invalidates running sequences). */
  jump(name: AppState): Promise<void>;
  /** Transition to a scene (ignored while busy). */
  go(name: AppState): Promise<void>;
  /** RESTART → landing. */
  restart(): Promise<void>;
  /** The built-in fixture portrait (1024², painted once, kept in memory only). */
  fixture(): HTMLCanvasElement;
  /** Canvases that currently hold memory (qa E8). */
  liveCanvases(): LiveCanvasReport;
  /** Every scene change since load, in order (a copy). Lets tests count transitions. */
  sceneChanges(): AppState[];
}

/** One canvas that holds pixels. */
export interface LiveCanvasInfo {
  readonly name: string;
  readonly width: number;
  readonly height: number;
}

/** Result of `window.__app.liveCanvases()`. */
export interface LiveCanvasReport {
  /** `<canvas>` elements in the document with a size > 0×0. */
  readonly dom: LiveCanvasInfo[];
  /** Offscreen per-run canvases (prepared run, decoded source) with a size > 0×0. */
  readonly tracked: LiveCanvasInfo[];
  /** Total pixel area of the tracked per-run canvases (0 when a run has been released). */
  readonly perRunArea: number;
}

function info(name: string, c: HTMLCanvasElement): LiveCanvasInfo {
  return { name, width: c.width, height: c.height };
}

/** Collect the live canvases: DOM canvases plus the offscreen per-run ones held by the context. */
function liveCanvases(ctx: AppContext, fixture: HTMLCanvasElement): LiveCanvasReport {
  const dom = Array.from(document.querySelectorAll('canvas'))
    .map((c) => info(c.className || 'canvas', c))
    .filter((c) => c.width > 0 && c.height > 0);
  const tracked: LiveCanvasInfo[] = [];
  const run = ctx.prepared;
  if (run) {
    tracked.push(info('run.original', run.original), info('run.glow', run.glowTile));
    run.effects.forEach((c, i) => tracked.push(info(`run.effect${i}`, c)));
  }
  if (ctx.source && ctx.source !== fixture) tracked.push(info('source', ctx.source));
  const live = tracked.filter((c) => c.width > 0 && c.height > 0);
  return { dom, tracked: live, perRunArea: live.reduce((s, c) => s + c.width * c.height, 0) };
}

declare global {
  interface Window {
    __app?: AppTestHooks;
  }
}

/** Install `window.__app` and set the fixture as the context's source image. */
export function installTestHooks(ctx: AppContext): void {
  const fixture = paintFixturePortrait(1024);
  ctx.source = fixture;
  const changes: AppState[] = [];
  onSceneChange((scene) => changes.push(scene));
  const hooks: AppTestHooks = {
    get scene() {
      return getScene();
    },
    get busy() {
      return isBusy();
    },
    get epoch() {
      return getEpoch();
    },
    layoutDrift,
    jump: (name) => jump(name, ctx),
    go: (name) => go(name, ctx),
    restart: () => restart(ctx),
    fixture: () => fixture,
    liveCanvases: () => liveCanvases(ctx, fixture),
    sceneChanges: () => [...changes],
  };
  window.__app = hooks;
}
