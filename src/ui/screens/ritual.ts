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
import { getStrings } from '../../core/i18n';
import { dropIn, enter, fadeIn, popIn, wait } from '../../motion/animate';
import { squishy } from '../../motion/micro';
import { getPortraitCanvas, getPortraitElement } from '../portraits';
import { playCrack } from '../transitions/shatter-in';
import { getEpoch, go, isBusy, registerScreen, type AppContext } from '../scenes';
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

/**
 * Handler of REPLACE A PIECE (and the R shortcut). The tile swap (M13) is implemented in task 29;
 * until then activating the button does nothing.
 */
export function onReplace(): void {
  // Intentionally empty: the swap choreography is added by the swap task.
}

function makeToggle(cls: string, label: string, checked: boolean): HTMLButtonElement {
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
    if (isBusy()) return;
    b.setAttribute('aria-checked', String(b.getAttribute('aria-checked') !== 'true'));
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
  replace.className = 'btn ritual__replace';
  replace.textContent = t.ritual_replace;
  squishy(replace);
  replace.addEventListener('click', () => {
    if (!isBusy()) onReplace();
  });
  const toggles = document.createElement('div');
  toggles.className = 'ritual__toggles';
  toggles.setAttribute('role', 'group');
  toggles.setAttribute('aria-label', t.ritual_toggles_label);
  // AUTO starts off. SOUND starts on (no persisted mute setting exists yet; the audio task owns it).
  toggles.append(makeToggle('ritual__auto', t.ritual_auto, false), makeToggle('ritual__sound', t.ritual_sound, true));
  controls.append(replace, toggles);

  const log = document.createElement('p');
  log.className = 'ritual__log';

  wrap.append(counter, slot, progress, controls, log);
  root.append(wrap);
}

/** Fill the counter, progress and portrait label from the session (nothing animated here). */
function syncValues(root: HTMLElement, ctx: AppContext): void {
  const total = ctx.gridSize * ctx.gridSize;
  const remaining = Math.max(0, total - ctx.session.replacedCount);
  const num = q(root, '.ritual__num');
  const tot = q(root, '.ritual__total');
  if (num) num.textContent = String(remaining);
  if (tot) tot.textContent = String(total);
  const progress = q(root, '.ritual__progress');
  if (progress) {
    progress.setAttribute('aria-valuemax', String(total));
    progress.setAttribute('aria-valuenow', String(total - remaining));
  }
  const fill = q(root, '.ritual__progress-fill');
  if (fill) fill.style.transform = `scaleX(${total > 0 ? (total - remaining) / total : 0})`;
  getPortraitCanvas('A').setAttribute(
    'aria-label',
    getStrings().ritual_portrait_label.replace('{n}', String(remaining)).replace('{total}', String(total)),
  );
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
    syncValues(root, ctx);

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
  },

  /** The exit (T4 Candle Snuff) is added with the question screen. */
  depart(): Promise<void> {
    return Promise.resolve();
  },
};

/** Register the ritual screen and build its DOM (so the portrait slot exists when the scene is shown). */
export function registerRitual(): void {
  registerScreen('ritual', ritual);
  const root = sceneRoot();
  if (root) build(root);
}
