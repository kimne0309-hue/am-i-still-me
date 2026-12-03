/**
 * Scene manager: go(), jump(), show(), input lock, epoch tokens, focus management,
 * global error handler (design.md §10, §11, §13; motion.md §3).
 */
import {
  ALL_STATES,
  initialSession,
  transition,
  type AppEvent,
  type AppState,
  type SessionData,
} from '../core/state';
import { getStrings } from '../core/i18n';
import { mulberry32 } from '../core/rng';
import type { SourceSquare } from '../core/crop';
import { cancelSubtree, wait } from '../motion/animate';
import { showToast } from '../motion/micro';
import type { PreparedRun } from '../render/precompute';
import type { PortraitView } from '../render/portrait-view';
import { clear as clearFx } from '../render/fx';
import { T2_KEEP_MS } from '../core/offering-lands';
import { B_POP_DELAY_MS } from '../core/split';
import { layoutFor, observeScenes, setLayoutLocked, type LayoutOptions } from './portraits';

/** Minimal, extendable application context handed to every screen. */
export interface AppContext {
  /** Current FSM state (the scene that is shown). */
  state: AppState;
  /** Session data (replaced immutably by the reducer). */
  session: SessionData;
  /** Seeded RNG for the run. */
  rng: () => number;
  /** Base seed of the run (`?seed=` when fixed, otherwise generated). */
  baseSeed: number;
  /** True when the seed came from `?seed=` (kept across BEGIN AGAIN). */
  seedFixed: boolean;
  /** Current source image canvas (held in memory only; set by the fixture under `?test=1`). */
  source: HTMLCanvasElement | null;
  /** Grid size chosen on the framing screen (4, 6 or 8). Default 6. */
  gridSize: number;
  /** Final crop of `source` chosen on the framing screen (source pixels), or null before framing. */
  crop: SourceSquare | null;
  /** The prepared run (effect canvases, glow tile, overlay), or null before preparation / after release. */
  prepared: PreparedRun | null;
  /** Tile renderer of portrait A for the current run, or null before preparation / after release. */
  viewA: PortraitView | null;
  /** Tile renderer of portrait B (the reassembled one), or null before the second ship / after release. */
  viewB: PortraitView | null;
}

/**
 * Context passed to `depart`, including the destination. `instant` is true on the RESTART path
 * (Leave, error), where no exit choreography such as T7 Rewind may play.
 */
export type DepartContext = AppContext & { to: AppState; instant?: boolean };

/** One screen = one module exporting arrive/depart. */
export interface Screen {
  arrive(ep: number, ctx: AppContext): Promise<void>;
  depart(ep: number, ctx: DepartContext): Promise<void>;
  /**
   * Optional, synchronous: put the scene's text into the DOM. Runs after the scene is shown and
   * BEFORE portrait slots are measured, so the layout already includes the final content.
   */
  prepareContent?(ctx: AppContext): void;
}

/** Layout options for a scene: the verdict layout depends on Answer 2. */
function layoutOptsFor(scene: AppState, ctx: AppContext): LayoutOptions {
  const a2 = ctx.session.answer2;
  return scene === 'verdict' && a2 !== undefined ? { answer2: a2 } : {};
}

/** Milliseconds the origin scene stays visible after the destination is shown. */
export const KEEP: Readonly<Record<AppState, number>> = {
  landing: 800,
  offering: 0,
  framing: 0,
  preparing: 0,
  ritual: 0,
  question1: 0,
  secondShip: 0,
  verdict: 0,
  restoring: 0,
  restored: 0,
};

const SCENE_LABELS: Readonly<Record<AppState, string>> = {
  landing: 'Am I Still Me?',
  offering: 'Make an offering',
  framing: 'Frame your reflection',
  preparing: 'The mirror is preparing',
  ritual: 'The ritual',
  question1: 'The first question',
  secondShip: 'The second ship',
  verdict: 'The verdict',
  restoring: 'Restoring',
  restored: 'Restored',
};

/** Extra keep time for specific transitions (overrides {@link KEEP} for that pair). */
function keepFor(from: AppState, to: AppState): number {
  if (from === 'offering' && to === 'framing') return T2_KEEP_MS;
  return KEEP[from];
}

const NOOP_SCREEN: Screen = {
  arrive: () => Promise.resolve(),
  depart: () => Promise.resolve(),
};

const screens = new Map<AppState, Screen>();
let prepareHook: ((to: AppState, ctx: AppContext) => void | Promise<void>) | null = null;

let EPOCH = 0;
let busy = false;
let current: AppState = 'landing';
let previous: AppState | null = null;
let showToken = 0;
let errorsInstalled = false;

/** Register the screen module for a scene (later tasks plug in here). */
export function registerScreen(name: AppState, screen: Screen): void {
  screens.set(name, screen);
}

let resetHook: ((ctx: AppContext) => void) | null = null;

/** Register the hook that releases every per-run resource (canvases, views, seed) when a new run begins. */
export function setResetHook(hook: ((ctx: AppContext) => void) | null): void {
  resetHook = hook;
}

/**
 * Advance the FSM to the next state of `event` WITHOUT swapping scene DOM. Used for `restoring` →
 * `restored`, which share one scene layout. Keeps `getScene()` truthful. Returns the new state.
 */
export function advanceInPlace(event: AppEvent, ctx: AppContext): AppState {
  const next = transition(current, event);
  if (next === current) return current;
  current = next;
  ctx.state = next;
  sceneListeners.forEach((cb) => cb(next));
  return next;
}

/** Register a hook run between depart and show (e.g. build the run for the ritual). */
export function setPrepareHook(hook: ((to: AppState, ctx: AppContext) => void | Promise<void>) | null): void {
  prepareHook = hook;
}

function screenFor(name: AppState): Screen {
  return screens.get(name) ?? NOOP_SCREEN;
}

/**
 * Build a fresh, minimal AppContext. `fixedSeed` (from `?seed=`) seeds the RNG and is kept;
 * otherwise a seed is generated from the clock.
 */
export function createContext(fixedSeed: number | null = null): AppContext {
  const baseSeed = fixedSeed ?? ((Date.now() >>> 0) || 1);
  return {
    state: 'landing',
    session: initialSession(),
    rng: mulberry32(baseSeed),
    baseSeed,
    seedFixed: fixedSeed !== null,
    source: null,
    gridSize: 6,
    crop: null,
    prepared: null,
    viewA: null,
    viewB: null,
  };
}

const sceneListeners = new Set<(scene: AppState) => void>();

/** Subscribe to scene changes (called whenever `show()` switches scenes). Returns an unsubscribe function. */
export function onSceneChange(cb: (scene: AppState) => void): () => void {
  sceneListeners.add(cb);
  return () => {
    sceneListeners.delete(cb);
  };
}

/** The scene that is currently shown. */
export function getScene(): AppState {
  return current;
}

/**
 * The scene the current arrival came from, or null after `jump()` / first load.
 * Valid while the destination's `arrive` runs.
 */
export function getPreviousScene(): AppState | null {
  return previous;
}

/** True while a transition is running (input locked). */
export function isBusy(): boolean {
  return busy;
}

/** The current epoch token. Async sequences compare against it after every await. */
export function getEpoch(): number {
  return EPOCH;
}

function lock(on: boolean): void {
  busy = on;
  document.body.classList.toggle('is-busy', on);
}

function sceneEl(name: AppState): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-scene="${name}"]`);
}

/**
 * Create a hidden scene root (with a focusable sr-only heading) for every FSM state.
 * Landing is visible. Idempotent. Also registers the scenes with the relayout observer.
 */
export function mountScenes(parent: HTMLElement): void {
  for (const name of ALL_STATES) {
    if (sceneEl(name)) continue;
    const root = document.createElement('section');
    root.className = `scene scene--${name}`;
    root.dataset.scene = name;
    root.hidden = name !== current;
    const h = document.createElement('h1');
    h.className = 'sr-only scene__heading';
    h.tabIndex = -1;
    h.textContent = SCENE_LABELS[name];
    root.append(h);
    parent.append(root);
  }
  observeScenes();
}

function hideScene(name: AppState): void {
  const el = sceneEl(name);
  if (!el) return;
  cancelSubtree(el);
  el.hidden = true;
  el.inert = false;
}

/**
 * Show `name` and hide every other scene. The kept origin stays visible (but inert)
 * for `keepMs`, then is hidden. Every hidden scene has its script animations cancelled.
 */
export function show(name: AppState, opts: { keep?: AppState; keepMs?: number } = {}): void {
  const token = ++showToken;
  current = name;
  sceneListeners.forEach((cb) => cb(name));
  const dest = sceneEl(name);
  if (dest) {
    dest.hidden = false;
    dest.inert = false;
  }
  // Screens build their DOM after mountScenes(), so (re)attach the relayout observer to the
  // scene's current children. Observing an element twice is a no-op.
  observeScenes();
  const keep = opts.keep;
  const keepMs = opts.keepMs ?? 0;
  for (const other of ALL_STATES) {
    if (other === name) continue;
    if (other === keep && keepMs > 0) {
      const el = sceneEl(other);
      if (el) el.inert = true;
      void wait(keepMs).then(() => {
        if (token === showToken) hideScene(other);
      });
    } else {
      hideScene(other);
    }
  }
}

function focusHeading(name: AppState): void {
  sceneEl(name)?.querySelector<HTMLElement>('.scene__heading')?.focus({ preventScroll: true });
}

function cancelScriptAnimations(): void {
  clearFx();
  for (const a of document.getAnimations()) {
    if (a instanceof CSSAnimation || a instanceof CSSTransition) continue;
    a.cancel();
  }
}

/**
 * Report an error to the user (toast) and take the RESTART path. Never logs image data.
 */
export function reportError(ctx: AppContext): void {
  showToast(getStrings().error_ritual);
  if (current !== 'landing') void restart(ctx);
  else {
    EPOCH++;
    lock(false);
    setLayoutLocked(false);
  }
}

/**
 * Go to scene `to`: depart → prepare → show → arrive → focus heading.
 * Ignored while busy or when already there. Stops silently when the epoch changes.
 */
export function go(to: AppState, ctx: AppContext): Promise<void> {
  return runGo(to, ctx, false);
}

/**
 * Shared implementation of {@link go}. Going to landing is the "new run" boundary: after the
 * origin's exit choreography (T7 Rewind) the epoch is bumped, script animations are cancelled and
 * every per-run resource is released. `instant` skips exit choreographies (RESTART path).
 */
async function runGo(to: AppState, ctx: AppContext, instant: boolean): Promise<void> {
  if (busy || to === current) return;
  let ep = EPOCH;
  const from = current;
  lock(true);
  setLayoutLocked(true);
  try {
    await screenFor(from).depart(ep, { ...ctx, to, instant });
    if (ep !== EPOCH) return;
    if (to === 'landing' && !instant) {
      EPOCH++;
      ep = EPOCH;
      cancelScriptAnimations();
      resetHook?.(ctx);
    }
    if (prepareHook) await prepareHook(to, ctx);
    if (ep !== EPOCH) return;
    ctx.state = to;
    previous = from;
    show(to, { keep: from, keepMs: keepFor(from, to) });
    setLayoutLocked(false);
    screenFor(to).prepareContent?.(ctx);
    // T3: the portrait glides (FLIP, gentle) from the preparing slot to the ritual slot.
    // T4: the portrait glides from the ritual slot to the question slot.
    // T8: the portrait glides from the verdict slot to the restore slot.
    const glide =
      (from === 'preparing' && to === 'ritual') ||
      (from === 'ritual' && to === 'question1') ||
      (from === 'verdict' && to === 'restoring');
    if (from === 'question1' && to === 'secondShip') {
      // T5: A glides to its slot, B pops in after 380 ms.
      layoutFor(to, { animate: true, ease: 'gentle', delays: { B: B_POP_DELAY_MS } });
    } else {
      layoutFor(to, glide ? { animate: true, ease: 'gentle' } : layoutOptsFor(to, ctx));
    }
    await screenFor(to).arrive(ep, ctx);
    if (ep === EPOCH) focusHeading(to);
  } catch {
    if (ep === EPOCH) reportError(ctx);
  } finally {
    if (ep === EPOCH) lock(false);
  }
}

/**
 * RESTART path: invalidate every running sequence, cancel script animations and go to landing.
 * Used by the error handler, Leave / Escape and BEGIN AGAIN.
 */
export async function restart(ctx: AppContext): Promise<void> {
  EPOCH++;
  cancelScriptAnimations();
  lock(false);
  setLayoutLocked(false);
  resetHook?.(ctx);
  await runGo('landing', ctx, true);
}

/**
 * Test/dev only: jump straight to a scene. Invalidates running sequences,
 * cancels script animations (CSS ambient loops stay), shows the scene and arrives.
 */
export async function jump(name: AppState, ctx: AppContext): Promise<void> {
  const ep = ++EPOCH;
  cancelScriptAnimations();
  lock(true);
  setLayoutLocked(false);
  ctx.state = name;
  previous = null;
  // `restored` shares the `restoring` layout and DOM.
  show(name === 'restored' ? 'restoring' : name);
  current = name;
  screenFor(name).prepareContent?.(ctx);
  layoutFor(name, layoutOptsFor(name, ctx));
  try {
    await screenFor(name).arrive(ep, ctx);
    if (ep === EPOCH) focusHeading(name);
  } catch {
    if (ep === EPOCH) reportError(ctx);
  } finally {
    if (ep === EPOCH) lock(false);
  }
}

/** Install the global error handlers (toast + RESTART). Idempotent. */
export function installErrorHandlers(ctx: AppContext): void {
  if (errorsInstalled) return;
  errorsInstalled = true;
  window.addEventListener('error', () => reportError(ctx));
  window.addEventListener('unhandledrejection', () => reportError(ctx));
}
