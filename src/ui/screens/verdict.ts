/**
 * Verdict screen (R9, R15.2) and the arrival half of T6 Fog Swallow (motion.md T6).
 *
 * Layout: portrait slot → ending title (`#end-title`, italic) → body → actions
 * [DOWNLOAD CERTIFICATE] [RESTORE ME] [BEGIN AGAIN] → tiny seed line.
 *
 * Order of work (design.md §7, "measure after content"): the title and body are put into the DOM
 * and split into letter/word spans in `prepareContent`, which the scene manager runs BEFORE it
 * measures the portrait slot. The portraits are then placed instantly under the mist wall, and
 * only then does the mist lift.
 *
 * Wound accent: the title element gets the class `end-title--wound` for the "Nobody in the
 * Mirror" ending only (no / neither).
 *
 * Timeline after the mist starts lifting: title letters at 500 ms (stagger 34), body words
 * (stagger 40), actions (stagger 100), seed line. Input unlocks after the last of them appears.
 *
 * Defaults when entered through `jump('verdict')` without answers: Answer 1 = yes, Answer 2 = ghost.
 */
import { getStrings } from '../../core/i18n';
import { replaySearch, seedLine, verdictContent, verdictTimeline } from '../../core/verdict';
import { sessionReducer } from '../../core/state';
import { cancelSubtree, enter, fadeIn, leave, outDown, popIn, prefersReducedMotion, wait } from '../../motion/animate';
import { rewindOut } from '../transitions/rewind';
import { dropLetters, floatWords, splitLetters, splitWords } from '../../motion/text';
import { squishy } from '../../motion/micro';
import { createPortraitView } from '../../render/portrait-view';
import { PORTRAIT_KEYS, type PortraitKey } from '../../core/layout-map';
import { getPortraitCanvas, getPortraitElement, layoutFor } from '../portraits';
import {
  getEpoch,
  getPreviousScene,
  getScene,
  isBusy,
  registerScreen,
  reportError,
  restart,
  type AppContext,
  type DepartContext,
} from '../scenes';
import { hideMist, holdMist, mistOut } from '../transitions/mist-wall';
import { ensureRun } from './preparing';
import { ensureFullyGhosted } from './question';

/** Handler of an action button. May be async. */
export type VerdictActionHook = (ctx: AppContext) => void | Promise<void>;

let downloadHook: VerdictActionHook | null = null;
let restoreHook: VerdictActionHook | null = null;
let restartHook: VerdictActionHook | null = null;

/** Register the DOWNLOAD CERTIFICATE handler (task 34). Pass null to unregister. */
export function setDownloadHook(hook: VerdictActionHook | null): void {
  downloadHook = hook;
}

/** Register the RESTORE ME handler, i.e. T8 (task 35). Pass null to unregister. */
export function setRestoreHook(hook: VerdictActionHook | null): void {
  restoreHook = hook;
}

/** Register the BEGIN AGAIN handler, i.e. T7 Rewind (task 35). Without one, BEGIN AGAIN calls `restart`. */
export function setRestartHook(hook: VerdictActionHook | null): void {
  restartHook = hook;
}

let activeCtx: AppContext | null = null;
/** True once RESTORE ME or BEGIN AGAIN was activated: at most one of them runs per arrival. */
let acted = false;
let visibilityInstalled = false;

function sceneRoot(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-scene="verdict"]');
}

function q<T extends HTMLElement>(root: HTMLElement, sel: string): T | null {
  return root.querySelector<T>(sel);
}

function runHook(hook: VerdictActionHook, ctx: AppContext): void {
  void Promise.resolve()
    .then(() => hook(ctx))
    .catch(() => reportError(ctx));
}

function canAct(): boolean {
  return activeCtx !== null && !isBusy() && getScene() === 'verdict';
}

function onDownload(): void {
  const ctx = activeCtx;
  if (!ctx || !canAct() || !downloadHook) return;
  runHook(downloadHook, ctx);
}

function onRestore(): void {
  const ctx = activeCtx;
  if (!ctx || acted || !canAct() || !restoreHook) return;
  acted = true;
  runHook(restoreHook, ctx);
}

function onRestart(): void {
  const ctx = activeCtx;
  if (!ctx || acted || !canAct()) return;
  acted = true;
  runHook(restartHook ?? ((c) => restart(c)), ctx);
}

function pending<T extends HTMLElement>(el: T): T {
  el.classList.add('is-pending');
  return el;
}

function action(cls: string, label: string, onClick: () => void, ghost: boolean): HTMLButtonElement {
  const b = pending(document.createElement('button'));
  b.type = 'button';
  b.className = `btn verdict__action ${cls}${ghost ? ' btn--ghost' : ''}`;
  b.textContent = label;
  squishy(b);
  b.addEventListener('click', onClick);
  return b;
}

/** Build the screen DOM once. */
function build(root: HTMLElement): void {
  if (root.querySelector('.verdict')) return;
  const t = getStrings();
  const wrap = document.createElement('div');
  wrap.className = 'verdict';

  const slot = document.createElement('div');
  slot.className = 'verdict__slot';
  slot.dataset.slot = 'A';

  const title = pending(document.createElement('h2'));
  title.id = 'end-title';
  title.className = 'verdict__title';

  const body = pending(document.createElement('p'));
  body.className = 'verdict__body';

  const actions = document.createElement('div');
  actions.className = 'verdict__actions';
  actions.append(
    action('verdict__download', t.verdict_download, onDownload, false),
    action('verdict__restore', t.verdict_restore, onRestore, false),
    action('verdict__restart', t.verdict_restart, onRestart, true),
  );

  const seed = pending(document.createElement('p'));
  seed.className = 'verdict__seed';
  const link = document.createElement('a');
  link.className = 'verdict__seed-link';
  seed.append(link);

  wrap.append(slot, title, body, actions, seed);
  root.append(wrap);
}

/** Fill in defaults when the verdict is entered without answers (`jump`). */
function ensureAnswers(ctx: AppContext): void {
  if (!ctx.session.answer1) ctx.session = sessionReducer(ctx.session, { type: 'SET_ANSWER1', answer: 'yes' });
  if (!ctx.session.answer2) ctx.session = sessionReducer(ctx.session, { type: 'SET_ANSWER2', answer: 'ghost' });
}

function wrapperEls(): HTMLElement[] {
  return PORTRAIT_KEYS.map((k) => getPortraitElement(k));
}

/** Stop the verdict bob on every portrait wrapper. */
function stopBob(): void {
  for (const el of wrapperEls()) el.classList.remove('portrait--bob', 'portrait--paused');
}

/** Start the bob on the visible portraits. No bob in reduced motion. */
function startBob(keys: readonly PortraitKey[]): void {
  stopBob();
  if (prefersReducedMotion()) return;
  for (const k of keys) getPortraitElement(k).classList.add('portrait--bob');
  if (document.hidden) for (const el of wrapperEls()) el.classList.add('portrait--paused');
  if (!visibilityInstalled) {
    visibilityInstalled = true;
    document.addEventListener('visibilitychange', () => {
      for (const el of wrapperEls()) el.classList.toggle('portrait--paused', document.hidden);
    });
  }
}

/** Put the ending text (split into spans) and the seed line into the DOM. Runs before layout. */
function prepareContent(ctx: AppContext): void {
  const root = sceneRoot();
  if (!root) return;
  build(root);
  ensureAnswers(ctx);
  const a1 = ctx.session.answer1 ?? 'yes';
  const a2 = ctx.session.answer2 ?? 'ghost';
  const v = verdictContent(a1, a2);
  const title = q(root, '.verdict__title');
  const body = q(root, '.verdict__body');
  const seed = q(root, '.verdict__seed');
  const link = q<HTMLAnchorElement>(root, '.verdict__seed-link');
  if (!title || !body || !seed || !link) return;

  cancelSubtree(root);
  const buttons = Array.from(root.querySelectorAll<HTMLElement>('.verdict__action'));
  [title, body, seed, ...buttons].forEach((el) => pending(el));

  delete title.dataset.text;
  delete body.dataset.text;
  title.textContent = v.title;
  splitLetters(title, v.title); // same spans dropLetters creates, so the line breaks do not change later
  title.setAttribute('aria-label', v.title);
  title.classList.toggle('end-title--wound', v.wound);
  splitWords(body, v.body);

  link.textContent = seedLine(getStrings().seed_label, ctx.baseSeed);
  link.href = replaySearch(location.search, ctx.baseSeed);
}

/** Create portrait B showing every original piece in map order (used when the verdict is entered by `jump`). */
function createOriginalsB(ctx: AppContext): void {
  if (ctx.viewB) {
    ctx.viewB.destroy();
    ctx.viewB = null;
  }
  if (!ctx.prepared) return;
  ctx.viewB = createPortraitView(getPortraitCanvas('B'), getPortraitElement('B'), ctx.prepared, {
    mapping: ctx.session.map,
    initialFace: 'original',
  });
}

const verdict = {
  prepareContent,

  /** T6 arrival: lay out under the mist, lift it, then title, body, actions and seed line. */
  async arrive(ep: number, ctx: AppContext): Promise<void> {
    const root = sceneRoot();
    if (!root) return;
    activeCtx = ctx;
    acted = false;
    stopBob();
    const fromShip = getPreviousScene() === 'secondShip';
    if (!fromShip) holdMist();

    if (!ctx.prepared || !ctx.viewA) {
      const ok = await ensureRun(ep, ctx);
      if (ep !== getEpoch()) return;
      if (!ok) {
        hideMist();
        return;
      }
    }
    if (!fromShip || !ctx.viewB) {
      ensureFullyGhosted(ctx);
      createOriginalsB(ctx);
    }
    prepareContent(ctx); // idempotent: keeps text and slots consistent after ensureRun
    const a1 = ctx.session.answer1 ?? 'yes';
    const a2 = ctx.session.answer2 ?? 'ghost';
    const v = verdictContent(a1, a2);
    // The text is in the DOM: now measure and place the portraits, instantly (the mist hides it).
    layoutFor('verdict', { answer2: a2 });
    await wait(0);
    if (ep !== getEpoch()) return;
    layoutFor('verdict', { answer2: a2 });

    const title = q(root, '.verdict__title');
    const body = q(root, '.verdict__body');
    const seed = q(root, '.verdict__seed');
    const buttons = Array.from(root.querySelectorAll<HTMLElement>('.verdict__action'));
    if (!title || !body || !seed || buttons.length === 0) return;

    const tl = verdictTimeline(v.titleLetters, v.bodyWords, buttons.length);
    const jobs: Promise<unknown>[] = [mistOut()];
    startBob(v.portraits);

    title.classList.remove('is-pending');
    jobs.push(dropLetters(title, { stagger: 34, delay: tl.titleAt }));
    body.classList.remove('is-pending');
    jobs.push(floatWords(body, v.body, { stagger: 40, delay: tl.bodyAt }));
    buttons.forEach((b, i) => {
      b.classList.remove('is-pending');
      jobs.push(enter(b, popIn, { ease: 'pop', delay: tl.actionsAt[i] ?? tl.seedAt }));
    });
    seed.classList.remove('is-pending');
    jobs.push(enter(seed, fadeIn, { ease: 'gentle', dur: 400, delay: tl.seedAt }));

    await Promise.all(jobs);
    if (ep !== getEpoch()) return;
  },

  /**
   * Stops the bob and removes the mist. Toward `restoring` the UI leaves with `outDown` (T8);
   * toward `landing` it plays T7 Rewind (unless this is the instant RESTART path).
   */
  async depart(ep: number, ctx: DepartContext): Promise<void> {
    stopBob();
    hideMist();
    const root = sceneRoot();
    if (!root || ctx.instant === true) return;
    const els = Array.from(
      root.querySelectorAll<HTMLElement>('.verdict__title, .verdict__body, .verdict__action, .verdict__seed'),
    );
    if (ctx.to === 'restoring') {
      await Promise.all(els.map((el, i) => leave(el, outDown, { ease: 'out', dur: 300, delay: i * 40 })));
    } else if (ctx.to === 'landing') {
      await rewindOut(els);
    }
    if (ep !== getEpoch()) return;
  },
};

/** Register the verdict screen and build its DOM (so the portrait slot exists when the scene is shown). */
export function registerVerdict(): void {
  registerScreen('verdict', verdict);
  const root = sceneRoot();
  if (root) build(root);
}
