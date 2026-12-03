/**
 * Restore screen (T8, R11.1) for both `restoring` and `restored`, plus the T7 Rewind departure.
 *
 * One dedicated layout serves both FSM states: counter → portrait slot → one line cell (the log
 * line, later replaced by the closing line in the same grid cell, so nothing shifts) → BEGIN AGAIN.
 * `restoring` → `restored` is an in-place FSM step (`advanceInPlace`), so there is no visual churn
 * and `window.__app.scene` stays truthful.
 *
 * Timeline (ms from the start of `arrive`): counter drops in, the log line fades in, at 900 the
 * pieces flip back in REVERSE replacement order (fast swap, interval `max(70, 380·0.9^j)`, counter
 * rising, extra sparks on every 3rd), +700 after the last one the closing line drops in letter by
 * letter and BEGIN AGAIN pops. Input stays locked until BEGIN AGAIN has appeared.
 */
import { getStrings } from '../../core/i18n';
import { fillTemplate, shouldAnnounce } from '../../core/swap-math';
import {
  RESTORE_DONE_DELAY_MS,
  RESTORE_LETTER_STAGGER_MS,
  RESTORE_START_DELAY_MS,
  restorePlan,
} from '../../core/restore';
import { cancelSubtree, dropIn, enter, fadeIn, fadeOut, leave, popIn, wait } from '../../motion/animate';
import { squishy } from '../../motion/micro';
import { dropLetters, restoreText } from '../../motion/text';
import { burst } from '../../render/fx';
import { setOdometer } from '../components/odometer';
import { getPortraitCanvas, observeScenes } from '../portraits';
import { swapTile } from '../ritual/swap';
import {
  advanceInPlace,
  getEpoch,
  getScene,
  go,
  isBusy,
  registerScreen,
  type AppContext,
  type DepartContext,
} from '../scenes';
import { rewindOut } from '../transitions/rewind';
import { ensureRun } from './preparing';
import { ensureFullyGhosted } from './question';
import { setRestartHook, setRestoreHook } from './verdict';

let activeCtx: AppContext | null = null;
/** True once BEGIN AGAIN was activated: at most one rewind per arrival. */
let acted = false;

function sceneRoot(): HTMLElement | null {
  return (
    document.querySelector<HTMLElement>('[data-scene="restoring"]') ??
    document.querySelector<HTMLElement>('[data-scene="restored"]')
  );
}

function q<T extends HTMLElement>(root: HTMLElement, sel: string): T | null {
  return root.querySelector<T>(sel);
}

function onBeginAgain(): void {
  const ctx = activeCtx;
  if (!ctx || acted || isBusy() || getScene() !== 'restored') return;
  acted = true;
  void go('landing', ctx);
}

/** Build the restore DOM once. */
function build(root: HTMLElement): void {
  if (root.querySelector('.restore')) return;
  const t = getStrings();
  const wrap = document.createElement('div');
  wrap.className = 'ritual restore';

  const counter = document.createElement('div');
  counter.className = 'ritual__counter';
  const label = document.createElement('span');
  label.className = 'ritual__counter-label';
  label.textContent = t.ritual_counter_label;
  const number = document.createElement('div');
  number.className = 'ritual__number';
  const odo = document.createElement('span');
  odo.className = 'ritual__odometer';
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

  const lines = document.createElement('div');
  lines.className = 'restore__lines';
  const log = document.createElement('p');
  log.className = 'ritual__log restore__log';
  const done = document.createElement('p');
  done.className = 'restore__done is-pending';
  lines.append(log, done);

  const again = document.createElement('button');
  again.type = 'button';
  again.className = 'btn btn--ghost verdict__action restore__again is-pending';
  again.textContent = t.verdict_restart;
  squishy(again);
  again.addEventListener('click', onBeginAgain);

  const live = document.createElement('div');
  live.className = 'sr-only restore__live';
  live.setAttribute('role', 'status');
  live.setAttribute('aria-live', 'polite');

  wrap.append(counter, slot, lines, again, live);
  root.append(wrap);
}

/** Show `value` / `total` in the counter. */
function setCounter(root: HTMLElement, value: number, total: number, animate: boolean): void {
  const odo = q(root, '.ritual__odometer');
  if (odo) setOdometer(odo, String(value), animate);
  const tot = q(root, '.ritual__total');
  if (tot) tot.textContent = String(total);
  getPortraitCanvas('A').setAttribute(
    'aria-label',
    fillTemplate(getStrings().ritual_portrait_label, { n: value, total }),
  );
}

/** Build the scene DOM (once) before the scene manager measures the portrait slot. */
function prepareContent(): void {
  const root = sceneRoot();
  if (!root) return;
  build(root);
  observeScenes(root.parentElement ?? document); // the new content must trigger relayouts too
}

const restore = {
  prepareContent,

  /** T8: counter + log in, pieces flip back in reverse order, then the closing line and BEGIN AGAIN. */
  async arrive(ep: number, ctx: AppContext): Promise<void> {
    const root = sceneRoot();
    if (!root) return;
    build(root);
    activeCtx = ctx;
    acted = false;
    cancelSubtree(root);

    if (!ctx.prepared || !ctx.viewA) {
      const ok = await ensureRun(ep, ctx);
      if (ep !== getEpoch()) return;
      if (!ok) return;
      ensureFullyGhosted(ctx);
    }
    const view = ctx.viewA;
    if (!view) return;
    const t = getStrings();
    const total = view.gridSize * view.gridSize;
    const jumped = getScene() === 'restored';

    const counter = q(root, '.ritual__counter');
    const log = q(root, '.restore__log');
    const done = q(root, '.restore__done');
    const again = q(root, '.restore__again');
    const live = q(root, '.restore__live');
    if (!counter || !log || !done || !again) return;

    restoreText(done);
    done.textContent = t.restore_done;
    done.classList.add('is-pending');
    again.classList.add('is-pending');
    log.textContent = t.restore_log;
    log.style.removeProperty('opacity');
    if (live) live.textContent = '';

    // Entered directly as `restored` (jump): everything is already back.
    if (jumped) {
      view.tiles.forEach((_, i) => view.setFace(i, 'original'));
      setCounter(root, total, total, false);
      log.textContent = '';
      done.classList.remove('is-pending');
      again.classList.remove('is-pending');
      await Promise.all([
        enter(done, fadeIn, { ease: 'gentle' }),
        enter(again, popIn, { ease: 'pop', delay: 200 }),
      ]);
      return;
    }

    setCounter(root, 0, total, false);
    const entrance = [
      enter(counter, dropIn, { ease: 'pop', dur: 250 }),
      enter(log, fadeIn, { ease: 'gentle', delay: 200 }),
    ];

    await wait(RESTORE_START_DELAY_MS);
    if (ep !== getEpoch()) return;

    const isCurrent = (): boolean => ep === getEpoch() && ctx.viewA === view;
    const tileSize = getPortraitCanvas('A').getBoundingClientRect().width / view.gridSize / 2;
    const swaps: Promise<void>[] = [];
    const plan = restorePlan(ctx.session.replacementOrder.length === total ? ctx.session.replacementOrder : defaultOrder(total));
    for (let j = 0; j < plan.length; j++) {
      const step = plan[j];
      if (!step) break;
      swaps.push(swapTile(view, step.piece, { fast: true, toFace: 'original', isCurrent, tileSize }));
      setCounter(root, step.count, total, true);
      if (step.spark) {
        const at = view.tileScreen(step.piece);
        burst('spark', at.x, at.y, tileSize, 4);
      }
      if (live && shouldAnnounce(step.count, total)) {
        live.textContent = fillTemplate(t.ritual_announce, { n: step.count, total });
      }
      if (j < plan.length - 1) {
        await wait(step.waitMs);
        if (!isCurrent()) return;
      }
    }
    await Promise.all(swaps);
    await Promise.all(entrance);
    if (!isCurrent()) return;

    advanceInPlace('RESTORED', ctx); // restoring → restored

    await wait(RESTORE_DONE_DELAY_MS);
    if (!isCurrent()) return;
    void leave(log, fadeOut, { ease: 'gentle', dur: 300 });
    done.classList.remove('is-pending');
    const letters = dropLetters(done, { stagger: RESTORE_LETTER_STAGGER_MS });
    again.classList.remove('is-pending');
    const popped = enter(again, popIn, {
      ease: 'pop',
      delay: Math.min(1200, t.restore_done.length * RESTORE_LETTER_STAGGER_MS),
    });
    await Promise.all([letters, popped]);
  },

  /** T7 Rewind toward landing (BEGIN AGAIN). Every other exit is instant. */
  async depart(ep: number, ctx: DepartContext): Promise<void> {
    if (ctx.to !== 'landing' || ctx.instant === true) return;
    const root = sceneRoot();
    if (!root) return;
    const els = Array.from(root.querySelectorAll<HTMLElement>('.ritual__counter, .restore__lines, .restore__again'));
    await rewindOut(els);
    if (ep !== getEpoch()) return;
  },
};

/** Identity-order fallback when the session has no replacement order (e.g. entered without a run). */
function defaultOrder(total: number): number[] {
  return Array.from({ length: total }, (_, i) => i);
}

/** Register the restore screen for `restoring` and `restored` and wire RESTORE ME / BEGIN AGAIN. */
export function registerRestore(): void {
  registerScreen('restoring', restore);
  registerScreen('restored', restore);
  setRestoreHook((ctx) => go('restoring', ctx));
  setRestartHook((ctx) => go('landing', ctx));
}
