/**
 * `?test=1` hooks (R18.2). Exposes `window.__app` only when the query asks for it.
 * No image data is logged or stored; the fixture is painted in code.
 */
import type { AppState } from '../core/state';
import { paintFixturePortrait } from '../render/fixture';
import { layoutDrift } from './portraits';
import { getEpoch, getScene, go, isBusy, jump, restart, type AppContext } from './scenes';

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
  };
  window.__app = hooks;
}
