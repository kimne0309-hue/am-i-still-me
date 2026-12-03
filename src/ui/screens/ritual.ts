/**
 * Ritual screen (R6.1) and its T3 Shatter-In arrival (motion.md T3).
 *
 * Layout: counter → portrait slot → progress line → controls (REPLACE A PIECE + [AUTO][SOUND])
 * → log line. The swap itself (task 29), auto mode and shortcuts (task 30) and sound (task 36)
 * plug into {@link onReplace} and the toggles later.
 *
 * Timeline (ms from the start of `arrive`): counter drops in 0–250, progress line 120–440,
 * the crack at 500, controls pop at 760 + i·90. Input unlocks when the last control has appeared.
 */
import { isMuted, onMuteChange, setMuted } from '../../audio/sound';
import { getStrings } from '../../core/i18n';
import { makeLogPicker } from '../../core/endings';
import { mulberry32 } from '../../core/rng';
import { sessionReducer } from '../../core/state';
import { fillTemplate, isPoeticTurn, remaining, shouldAnnounce } from '../../core/swap-math';
import {
  anim,
  dropIn,
  enter,
  fadeIn,
  leave,
  outDown,
  popIn,
  prefersReducedMotion,
  wait,
} from '../../motion/animate';
import { speed } from '../../motion/ticker';
import {
  autoStep,
  COMPLETE_LOCK_MS,
  idleHintArmed,
  IDLE_HINT_MS,
  shouldHandleShortcut,
} from '../../core/auto-plan';
import type { PortraitView } from '../../render/portrait-view';
import { setOdometer } from '../components/odometer';
import { onLeave } from '../components/leave-button';
import { swapTile } from '../ritual/swap';
import { squishy, wiggle } from '../../motion/micro';
import { getPortraitCanvas, getPortraitElement } from '../portraits';
import { playCrack } from '../transitions/shatter-in';
import { getEpoch, getScene, go, isBusy, registerScreen, type AppContext, type DepartContext } from '../scenes';
import { ensureRun } from './preparing';

/** Crack starts this long after `arrive` begins. */
const CRACK_AT_MS = 500;
/** First control pops at this time, the next ones every {@link CONTROL_STEP_MS}. */
const CONTROLS_AT_MS = 760;
const CONTROL_STEP_MS = 90;

function sceneRoot(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-scene="ritual"]');
}

function q<T extends HTMLElement>(root: HTMLElement, sel: string): T | null {
  return root.querySelector<T>(sel);
}

/** Context of the ritual that is currently shown (set by `arrive`). */
let activeCtx: AppContext | null = null;
let pickerView: PortraitView | null = null;
let pickLine: (() => string) | null = null;

/** Log line entrance (M5-like word float for the whole line). */
const LOG_FLOAT: Keyframe[] = [
  { opacity: 0, transform: 'translateY(12px)', filter: 'blur(6px)' },
  { opacity: 1, transform: 'translateY(0)', filter: 'blur(0)' },
];

/** The no-repeat poetic log picker of the current run, seeded from the run seed. */
function logPicker(ctx: AppContext, view: PortraitView): () => string {
  if (!pickLine || pickerView !== view) {
    pickLine = makeLogPicker(mulberry32((ctx.session.seed ^ 0x5bd1e995) >>> 0));
    pickerView = view;
  }
  return pickLine;
}

/** Update counter, progress, aria values, portrait label and the REPLACE button from the session. */
function updateCounter(root: HTMLElement, ctx: AppContext, animate: boolean): void {
  const t = getStrings();
  const total = ctx.gridSize * ctx.gridSize;
  const left = remaining(total, ctx.session.replacedCount);
  const odo = q(root, '.ritual__odometer');
  if (odo) setOdometer(odo, String(left), animate);
  const tot = q(root, '.ritual__total');
  if (tot) tot.textContent = String(total);
  const progress = q(root, '.ritual__progress');
  if (progress) {
    progress.setAttribute('aria-valuemax', String(total));
    progress.setAttribute('aria-valuenow', String(total - left));
  }
  const fill = q(root, '.ritual__progress-fill');
  if (fill) fill.style.transform = `scaleX(${total > 0 ? (total - left) / total : 0})`;
  getPortraitCanvas('A').setAttribute(
    'aria-label',
    fillTemplate(t.ritual_portrait_label, { n: left, total }),
  );
  const replace = q<HTMLButtonElement>(root, '.ritual__replace');
  if (replace) replace.disabled = left === 0;
}

/**
 * Handler of REPLACE A PIECE (and the R shortcut): replace the next piece in the replacement order
 * with the M13 swap, update the session, counter, progress, log line and live region.
 * Ignored while a transition runs or when every piece is replaced. Overlapping swaps are safe.
 * `fast` selects the fast swap variant (used by auto mode).
 */
export function onReplace(opts: { fast?: boolean } = {}): void {
  const ctx = activeCtx;
  const root = sceneRoot();
  const view = ctx?.viewA;
  if (!ctx || !root || !view || isBusy() || completing) return;
  const total = ctx.gridSize * ctx.gridSize;
  const done = ctx.session.replacedCount;
  if (done >= total) return;
  const piece = ctx.session.replacementOrder[done];
  if (piece === undefined) return;

  const ep = getEpoch();
  ctx.session = sessionReducer(ctx.session, { type: 'PIECE_REPLACED' });
  const k = ctx.session.replacedCount;
  updateCounter(root, ctx, true);

  // Log line: piece line, except every 4th replacement (poetic pool).
  const log = q(root, '.ritual__log');
  if (log) {
    const tile = view.getTile(piece);
    log.textContent = isPoeticTurn(k)
      ? logPicker(ctx, view)()
      : fillTemplate(getStrings().ritual_log_piece, { k, r: tile.row + 1, c: tile.col + 1 });
    log.getAnimations().forEach((a) => a.cancel());
    void anim(log, LOG_FLOAT, { ease: 'gentle' });
  }

  // Live region: at most every 5 pieces, and on the last.
  if (shouldAnnounce(k, total)) {
    const live = q(root, '.ritual__live');
    if (live) {
      live.textContent = fillTemplate(getStrings().ritual_announce, { n: remaining(total, k), total });
    }
  }

  const canvasW = getPortraitCanvas('A').getBoundingClientRect().width;
  const swap = swapTile(view, piece, {
    fast: opts.fast === true,
    toFace: 'ghost',
    isCurrent: () => ep === getEpoch() && ctx.viewA === view,
    tileSize: canvasW / view.gridSize / 2,
  });
  pendingSwaps.add(swap);
  void swap.finally(() => pendingSwaps.delete(swap));

  vibrate();
  if (k >= total) {
    void complete(ep, ctx);
  } else {
    resetIdle();
  }
}

// ---------------------------------------------------------------------------
// Auto mode, idle hint, haptics, shortcuts, completion (task 30)
// ---------------------------------------------------------------------------

/** True once the last piece was replaced: input is locked and T4 is on its way. Fires once per run. */
let completing = false;
/** Swaps that have not settled yet (the completion waits for them). */
const pendingSwaps = new Set<Promise<void>>();
/** Auto mode state. `autoToken` changes on every start/stop so stale loops end silently. */
let autoOn = false;
let autoToken = 0;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
let globalsInstalled = false;

/** M12: vibrate 8 ms per replacement where supported, never in reduced motion. */
function vibrate(): void {
  if (prefersReducedMotion()) return;
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(8);
  } catch {
    // Some browsers throw when vibration is blocked; it is only a nicety.
  }
}

/**
 * Speed-aware timer for auto mode and the idle hint. Unlike `wait()` it is NOT capped in
 * reduced motion: the crescendo is a pacing feature, and a 220 ms cap would turn the first
 * ~14 steps into a flat 220 ms rush. It still honours `?speed=`.
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms / speed));
}

function leaveDialogOpen(): boolean {
  return document.querySelector('.leave-overlay:not([hidden])') !== null;
}

function remainingNow(): number {
  const ctx = activeCtx;
  if (!ctx) return 0;
  return ctx.gridSize * ctx.gridSize - ctx.session.replacedCount;
}

function clearIdle(): void {
  if (idleTimer !== null) clearTimeout(idleTimer);
  idleTimer = null;
}

/** M11: (re)start the 5 s idle timer. The wiggle repeats every 5 s of further idling. */
function resetIdle(): void {
  clearIdle();
  const ctx = activeCtx;
  if (!ctx || prefersReducedMotion()) return;
  if (!idleHintArmed({ scene: getScene(), autoOn, remaining: remainingNow(), completing })) return;
  const ep = getEpoch();
  idleTimer = setTimeout(() => {
    idleTimer = null;
    if (ep !== getEpoch()) return;
    if (!isBusy() && !leaveDialogOpen() && !document.hidden) {
      const btn = sceneRoot()?.querySelector<HTMLElement>('.ritual__replace');
      if (btn) void wiggle(btn);
    }
    resetIdle();
  }, IDLE_HINT_MS / speed);
}

function autoSwitch(): HTMLButtonElement | null {
  const root = sceneRoot();
  return root ? q<HTMLButtonElement>(root, '.ritual__auto') : null;
}

/** Stop auto mode immediately and make the AUTO switch show off. */
function stopAuto(): void {
  autoOn = false;
  autoToken++;
  autoSwitch()?.setAttribute('aria-checked', 'false');
}

/**
 * Auto loop: first replacement after 0.6 x interval(0), then interval(i). `i` counts auto
 * replacements only, so a manual REPLACE counts toward the total but does not reset or advance
 * the crescendo. Pauses (without consuming a step) while the tab is hidden, the Leave dialog is
 * open or a transition runs.
 */
async function runAuto(token: number, ep: number): Promise<void> {
  const alive = (): boolean => token === autoToken && ep === getEpoch() && !completing;
  for (let i = 0; ; i++) {
    const step = autoStep(i);
    await sleep(step.delayMs);
    if (!alive()) return;
    while (document.hidden || leaveDialogOpen() || isBusy()) {
      await sleep(250);
      if (!alive()) return;
    }
    onReplace({ fast: step.fast });
    if (remainingNow() <= 0) return;
  }
}

/** Turn auto mode on or off. Resets the idle timer either way. */
function setAuto(on: boolean): void {
  if (on === autoOn) return;
  autoToken++;
  autoOn = on;
  autoSwitch()?.setAttribute('aria-checked', String(on));
  if (on) void runAuto(autoToken, getEpoch());
  resetIdle();
}

/** Stop everything the ritual runs on timers (auto, idle hint). */
function stopTimers(): void {
  stopAuto();
  clearIdle();
}

/**
 * Last piece replaced: stop auto, lock input (body.is-busy plus the `completing` flag, which
 * every ritual handler checks), let the last swap settle, wait 1.5 s, then go to question1
 * (FSM ALL_REPLACED). Runs once per run; the epoch is checked after every await.
 */
async function complete(ep: number, ctx: AppContext): Promise<void> {
  if (completing) return;
  completing = true;
  stopTimers();
  document.body.classList.add('is-busy');
  await Promise.all([...pendingSwaps]);
  if (ep !== getEpoch()) return;
  await wait(COMPLETE_LOCK_MS);
  if (ep !== getEpoch()) return;
  document.body.classList.remove('is-busy');
  await go('question1', ctx);
}

function isTypingTarget(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  return t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || t.isContentEditable;
}

/** Install the R / A shortcuts, the tab-visibility idle pause and the Leave hook once. */
function installGlobals(): void {
  if (globalsInstalled) return;
  globalsInstalled = true;
  onLeave(stopTimers);
  document.addEventListener('keydown', (e) => {
    const action = shouldHandleShortcut(
      e.key,
      { ctrl: e.ctrlKey, meta: e.metaKey, alt: e.altKey, shift: e.shiftKey, repeat: e.repeat },
      { scene: getScene(), busy: isBusy() || completing, dialogOpen: leaveDialogOpen(), typing: isTypingTarget(e.target) },
    );
    if (!action) return;
    e.preventDefault();
    if (action === 'replace') onReplace();
    else setAuto(!autoOn);
  });
}

function makeToggle(
  cls: string,
  label: string,
  checked: boolean,
  onToggle?: (on: boolean) => void,
): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `toggle ${cls}`;
  b.setAttribute('role', 'switch');
  b.setAttribute('aria-checked', String(checked));
  const text = document.createElement('span');
  text.className = 'toggle__label';
  text.textContent = label;
  const track = document.createElement('span');
  track.className = 'toggle__track';
  track.setAttribute('aria-hidden', 'true');
  const knob = document.createElement('span');
  knob.className = 'toggle__knob';
  track.append(knob);
  b.append(text, track);
  b.addEventListener('click', () => {
    if (isBusy() || completing) return;
    const next = b.getAttribute('aria-checked') !== 'true';
    b.setAttribute('aria-checked', String(next));
    onToggle?.(next);
  });
  return b;
}

/** Build the ritual DOM once. Values are filled in by `arrive`. */
function build(root: HTMLElement): void {
  if (root.querySelector('.ritual')) return;
  const t = getStrings();
  const wrap = document.createElement('div');
  wrap.className = 'ritual';

  const counter = document.createElement('div');
  counter.className = 'ritual__counter';
  const label = document.createElement('span');
  label.className = 'ritual__counter-label';
  label.textContent = t.ritual_counter_label;
  const number = document.createElement('div');
  number.className = 'ritual__number';
  const odo = document.createElement('span');
  odo.className = 'ritual__odometer';
  const cur = document.createElement('span');
  cur.className = 'ritual__num';
  odo.append(cur);
  const sep = document.createElement('span');
  sep.className = 'ritual__sep';
  sep.setAttribute('aria-hidden', 'true');
  sep.textContent = '/';
  const total = document.createElement('span');
  total.className = 'ritual__total';
  number.append(odo, sep, total);
  counter.append(label, number);

  const slot = document.createElement('div');
  slot.className = 'ritual__slot';
  slot.dataset.slot = 'A';

  const progress = document.createElement('div');
  progress.className = 'ritual__progress';
  progress.setAttribute('role', 'progressbar');
  progress.setAttribute('aria-label', t.ritual_counter_label);
  progress.setAttribute('aria-valuemin', '0');
  const fill = document.createElement('span');
  fill.className = 'ritual__progress-fill';
  progress.append(fill);

  const controls = document.createElement('div');
  controls.className = 'ritual__controls';
  const replace = document.createElement('button');
  replace.type = 'button';
  replace.className = 'btn btn--primary ritual__replace';
  replace.textContent = t.ritual_replace;
  squishy(replace);
  replace.setAttribute('aria-keyshortcuts', 'R');
  replace.addEventListener('click', () => {
    if (!isBusy()) onReplace();
  });
  const toggles = document.createElement('div');
  toggles.className = 'ritual__toggles';
  toggles.setAttribute('role', 'group');
  toggles.setAttribute('aria-label', t.ritual_toggles_label);
  // AUTO starts off. SOUND mirrors the global mute (one source of truth in audio/sound.ts).
  const autoToggle = makeToggle('ritual__auto', t.ritual_auto, false, setAuto);
  autoToggle.setAttribute('aria-keyshortcuts', 'A');
  const soundToggle = makeToggle('ritual__sound', t.ritual_sound, !isMuted(), (on) => setMuted(!on));
  soundToggle.setAttribute('aria-keyshortcuts', 'M');
  onMuteChange((m) => soundToggle.setAttribute('aria-checked', String(!m)));
  toggles.append(autoToggle, soundToggle);
  controls.append(replace, toggles);

  const log = document.createElement('p');
  log.className = 'ritual__log';

  const live = document.createElement('div');
  live.className = 'sr-only ritual__live';
  live.setAttribute('role', 'status');
  live.setAttribute('aria-live', 'polite');

  wrap.append(counter, slot, progress, controls, log, live);
  root.append(wrap);
}

/** Fill the counter, progress and portrait label from the session (nothing animated here). */
function syncValues(root: HTMLElement, ctx: AppContext): void {
  updateCounter(root, ctx, false);
}

const ritual = {
  /** T3: portrait glides in (scene manager), counter/progress/controls enter, the crack at +500 ms. */
  async arrive(ep: number, ctx: AppContext): Promise<void> {
    const root = sceneRoot();
    if (!root) return;
    build(root);
    if (!ctx.prepared || !ctx.viewA) {
      // Entered without preparing (e.g. jump under ?test=1): prepare from the fixture first.
      const ok = await ensureRun(ep, ctx);
      if (ep !== getEpoch()) return;
      if (!ok) {
        void wait(0).then(() => {
          if (ep === getEpoch()) void go('framing', ctx);
        });
        return;
      }
    }
    const view = ctx.viewA;
    if (!view) return;
    ctx.gridSize = view.gridSize;
    activeCtx = ctx;
    stopTimers();
    completing = false;
    pendingSwaps.clear();
    syncValues(root, ctx);
    if (ctx.session.replacedCount === 0) {
      const logEl = q(root, '.ritual__log');
      if (logEl) logEl.textContent = '';
    }

    const counter = q(root, '.ritual__counter');
    const progress = q(root, '.ritual__progress');
    const replace = q(root, '.ritual__replace');
    const toggles = q(root, '.ritual__toggles');
    const log = q(root, '.ritual__log');

    const done: Promise<unknown>[] = [];
    if (counter) done.push(enter(counter, dropIn, { ease: 'pop', dur: 250 }));
    if (progress) {
      done.push(
        enter(
          progress,
          [
            { opacity: 0, transform: 'scaleX(0)' },
            { opacity: 1, transform: 'scaleX(1)' },
          ],
          { ease: 'gentle', dur: 320, delay: 120 },
        ),
      );
    }
    [replace, toggles].forEach((el, i) => {
      if (el) done.push(enter(el, popIn, { ease: 'pop', delay: CONTROLS_AT_MS + i * CONTROL_STEP_MS }));
    });
    if (log) done.push(enter(log, fadeIn, { ease: 'gentle', delay: CONTROLS_AT_MS + 2 * CONTROL_STEP_MS }));

    done.push(
      wait(CRACK_AT_MS).then(() => {
        if (ep !== getEpoch()) return;
        playCrack(view, getPortraitElement('A'), () => ep === getEpoch());
      }),
    );
    await Promise.all(done);
    if (ep !== getEpoch()) return;
    resetIdle();
  },

  /**
   * Stops auto mode and the idle hint. Toward question1 the ritual UI leaves with `outDown`
   * (stagger 40, 420 ms, T4 ritual side). The rest of T4 belongs to the question screen.
   */
  async depart(ep: number, ctx: DepartContext): Promise<void> {
    stopTimers();
    if (ctx.to !== 'question1') return;
    const root = sceneRoot();
    if (!root) return;
    const els = Array.from(
      root.querySelectorAll<HTMLElement>('.ritual__counter, .ritual__progress, .ritual__replace, .ritual__toggles, .ritual__log'),
    );
    await Promise.all(els.map((el, i) => leave(el, outDown, { ease: 'out', dur: 420, delay: i * 40 })));
    if (ep !== getEpoch()) return;
  },
};

/** Register the ritual screen and build its DOM (so the portrait slot exists when the scene is shown). */
export function registerRitual(): void {
  registerScreen('ritual', ritual);
  installGlobals();
  const root = sceneRoot();
  if (root) build(root);
}
