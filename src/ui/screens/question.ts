/**
 * First Question screen and the T4 Candle Snuff arrival (R7, motion.md T4).
 *
 * Layout: a square stage the size of the ritual slot. The invisible portrait slot and the question
 * text share one grid cell, so the question sits over the dimmed portrait. YES / NO come below.
 *
 * Timeline (ms from the start of `arrive`): toll + screen shake + canvas dim + shade at 0,
 * smoke puffs at 0 / 180 / 380, question letters at 700 (stagger 24), answers pop after the
 * letters (+150 ms, stagger 110). Input unlocks after the last answer has landed.
 * The ritual UI leaves in the ritual's `depart` (outDown); the portrait glides in the scene manager.
 */
import { getStrings } from '../../core/i18n';
import { sessionReducer } from '../../core/state';
import { fillTemplate } from '../../core/swap-math';
import {
  LETTER_STAGGER_MS,
  countLetters,
  smokeSpawn,
  snuffTimeline,
} from '../../core/snuff';
import { dropLetters } from '../../motion/text';
import { enter, leave, popIn, wait } from '../../motion/animate';
import { DUR } from '../../motion/easings';
import { shake, squishy } from '../../motion/micro';
import { burst } from '../../render/fx';
import { getPortraitCanvas, layoutFor } from '../portraits';
import {
  getEpoch,
  getScene,
  go,
  isBusy,
  onSceneChange,
  registerScreen,
  type AppContext,
  type DepartContext,
} from '../scenes';
import { questionOut, undimCanvas } from '../transitions/split';
import { hideShade, centerShade, isShadeShown, showShade } from '../transitions/shade';
import { sound } from '../transitions/hooks';
import { ensureRun } from './preparing';
import type { AppState } from '../../core/state';

/** Canvas opacity of the fully ghosted portrait under the shade. */
const DIM_OPACITY = 0.28;
const DIM_MS = 1300;
/** Puffs emit this many smoke particles each. */
const PUFF_COUNT = 4;

/** Scenes in which the snuff leftovers (shade, dimmed canvas) must not exist. */
const RESET_SCENES: readonly AppState[] = ['landing', 'offering', 'framing', 'preparing', 'ritual'];

let answered = false;
let activeCtx: AppContext | null = null;
let observersInstalled = false;
let rafId = 0;

function sceneRoot(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-scene="question1"]');
}

function slotEl(): HTMLElement | null {
  return sceneRoot()?.querySelector<HTMLElement>('.question__slot') ?? null;
}

/** Remove everything T4 leaves behind: shade hidden, canvas opacity back to 1, no screen offset. */
function resetSnuff(): void {
  void hideShade(false);
  getPortraitCanvas('A')
    .getAnimations()
    .forEach((a) => a.cancel());
  const app = document.querySelector<HTMLElement>('#app');
  if (app) app.style.transform = '';
}

/** Re-center the shade on the portrait slot after a resize (rAF-debounced). */
function scheduleRecenter(): void {
  if (rafId) cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(() => {
    rafId = 0;
    const slot = slotEl();
    if (getScene() === 'question1' && slot && isShadeShown()) centerShade(slot.getBoundingClientRect());
  });
}

function installObservers(root: HTMLElement): void {
  if (observersInstalled) return;
  observersInstalled = true;
  window.addEventListener('resize', scheduleRecenter);
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(scheduleRecenter);
    for (const child of Array.from(root.children)) ro.observe(child);
  }
}

function answerButton(label: string, cls: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `btn question__answer ${cls} is-pending`;
  b.textContent = label;
  squishy(b);
  return b;
}

/** Record the answer in the session and run T5 (the Second Ship screen arrives with task 32). */
function onAnswer(answer: 'yes' | 'no'): void {
  const ctx = activeCtx;
  if (!ctx || answered || isBusy() || getScene() !== 'question1') return;
  answered = true;
  ctx.session = sessionReducer(ctx.session, { type: 'SET_ANSWER1', answer });
  void go('secondShip', ctx);
}

/** Build the question DOM once. */
function build(root: HTMLElement): void {
  if (root.querySelector('.question')) return;
  const t = getStrings();
  const wrap = document.createElement('div');
  wrap.className = 'question';

  const stage = document.createElement('div');
  stage.className = 'question__stage';
  const slot = document.createElement('div');
  slot.className = 'question__slot';
  slot.dataset.slot = 'A';
  const text = document.createElement('p');
  text.className = 'question__text is-pending';
  text.textContent = t.question1_text;
  stage.append(slot, text);

  const answers = document.createElement('div');
  answers.className = 'question__answers';
  const yes = answerButton(t.question1_yes, 'question__yes');
  const no = answerButton(t.question1_no, 'question__no');
  yes.addEventListener('click', () => onAnswer('yes'));
  no.addEventListener('click', () => onAnswer('no'));
  answers.append(yes, no);

  wrap.append(stage, answers);
  root.append(wrap);
  installObservers(root);
}

/** After `jump('question1')`: make sure the portrait is the fully replaced, deterministic one. */
export function ensureFullyGhosted(ctx: AppContext): void {
  const view = ctx.viewA;
  if (!view) return;
  const total = view.gridSize * view.gridSize;
  for (let i = 0; i < total; i++) {
    const tile = view.getTile(i);
    if (tile.face !== 'ghost') view.setFace(i, 'ghost');
  }
  ctx.gridSize = view.gridSize;
  if (ctx.session.replacedCount !== total) ctx.session = { ...ctx.session, replacedCount: total };
  getPortraitCanvas('A').setAttribute(
    'aria-label',
    fillTemplate(getStrings().ritual_portrait_label, { n: 0, total }),
  );
}

const question = {
  /** T4: dim, shade, shake, toll, smoke, letters, answers. */
  async arrive(ep: number, ctx: AppContext): Promise<void> {
    const root = sceneRoot();
    if (!root) return;
    build(root);
    activeCtx = ctx;
    answered = false;
    resetSnuff();

    if (!ctx.prepared || !ctx.viewA) {
      const ok = await ensureRun(ep, ctx);
      if (ep !== getEpoch()) return;
      if (!ok) {
        void wait(0).then(() => {
          if (ep === getEpoch()) void go('framing', ctx);
        });
        return;
      }
    }
    ensureFullyGhosted(ctx);

    const text = root.querySelector<HTMLElement>('.question__text');
    const buttons = Array.from(root.querySelectorAll<HTMLElement>('.question__answer'));
    const slot = slotEl();
    if (!text || !slot || buttons.length === 0) return;
    text.textContent = getStrings().question1_text;
    buttons.forEach((b) => b.classList.add('is-pending'));
    text.classList.add('is-pending');

    const rect = slot.getBoundingClientRect();
    const tl = snuffTimeline(countLetters(text.textContent ?? ''), buttons.length, DUR.pop);
    const done: Promise<unknown>[] = [];

    // t = 0: toll, dim, shade, shake.
    sound('toll');
    done.push(
      leave(getPortraitCanvas('A'), [{ opacity: 1 }, { opacity: DIM_OPACITY }], { ease: 'gentle', dur: DIM_MS }),
    );
    done.push(showShade(rect));
    const app = document.querySelector<HTMLElement>('#app');
    if (app) {
      // A relayout that runs mid-shake measures the slot with the shake offset; re-place once it ends.
      done.push(
        shake(app, { amplitude: 7, duration: 480, steps: 10 }).then(() => {
          if (ep === getEpoch() && getScene() === 'question1') layoutFor('question1', { animate: true, ease: 'gentle' });
        }),
      );
    }

    // Smoke puffs from the upper fifth of the portrait.
    const spawn = smokeSpawn(rect);
    for (const at of tl.smokeAt) {
      done.push(
        wait(at).then(() => {
          if (ep === getEpoch()) burst('smoke', spawn.x, spawn.y, spawn.size, PUFF_COUNT);
        }),
      );
    }

    // Letters, then the answers.
    done.push(
      wait(tl.lettersAt).then(async () => {
        if (ep !== getEpoch()) return;
        text.classList.remove('is-pending');
        await dropLetters(text, { stagger: LETTER_STAGGER_MS });
      }),
    );
    buttons.forEach((b, i) => {
      const at = tl.answersAt[i] ?? tl.unlockAt;
      done.push(
        wait(at).then(async () => {
          if (ep !== getEpoch()) return;
          b.classList.remove('is-pending');
          await enter(b, popIn, { ease: 'pop' });
        }),
      );
    });

    await Promise.all(done);
    // The kept origin scene (ritual) is hidden by now, which moves this scene's slot without
    // resizing it, so the ResizeObserver never fires. Re-place A once everything has settled.
    if (ep === getEpoch() && getScene() === 'question1') layoutFor('question1', { animate: true, ease: 'gentle' });
  },

  /**
   * T5 (question side): letters fly up, answers shrink out, the shade expands away and the dim of
   * canvas A is undone (both run on while the Second Ship arrives). Other exits need nothing.
   */
  async depart(ep: number, ctx: DepartContext): Promise<void> {
    if (ctx.to !== 'secondShip' || ep !== getEpoch()) return;
    const root = sceneRoot();
    if (!root) return;
    void hideShade(true);
    void undimCanvas();
    const text = root.querySelector<HTMLElement>('.question__text');
    const buttons = Array.from(root.querySelectorAll<HTMLElement>('.question__answer'));
    if (text) await questionOut(text, buttons);
  },
};

/** Register the question screen and the reset of its leftovers when the flow returns to the start. */
export function registerQuestion(): void {
  registerScreen('question1', question);
  const root = sceneRoot();
  if (root) build(root);
  onSceneChange((scene) => {
    if (RESET_SCENES.includes(scene)) resetSnuff();
  });
}
