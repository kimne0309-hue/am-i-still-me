/**
 * Second Ship screen (R8) and the arrival half of T5 The Split (motion.md T5, §6).
 *
 * Layout: italic intro line, two portrait slots (A = the ghost, B = the reassembled) each with a
 * caption, the question and a 2×2 answer grid. Portraits A and B are shared elements that travel to
 * the invisible `[data-slot]` placeholders (stacked below 720 px wide).
 *
 * Timeline (ms from `arrive`): B pops in at 380 (layout), intro letters at 300 (stagger 22),
 * fly-back at 1200, then captions (stagger 120), question letters (stagger 30), answers (stagger 90).
 * Input unlocks after the last answer has appeared.
 */
import { getStrings } from '../../core/i18n';
import { countLetters } from '../../core/snuff';
import {
  ANSWERS_GAP_MS,
  ANSWER_STAGGER_MS,
  B_POP_DELAY_MS,
  INTRO_STAGGER_MS,
  QUESTION_STAGGER_MS,
  splitTimeline,
} from '../../core/split';
import { sessionReducer, type SessionData } from '../../core/state';
import { T6 } from '../../core/verdict';
import { cancelSubtree, enter, leave, outDown, popIn, wait } from '../../motion/animate';
import { mistIn } from '../transitions/mist-wall';
import { sound } from '../transitions/hooks';
import { dropLetters } from '../../motion/text';
import { squishy } from '../../motion/micro';
import { createPortraitView } from '../../render/portrait-view';
import { getPortraitCanvas, getPortraitElement, layoutFor, place } from '../portraits';
import {
  getEpoch,
  getPreviousScene,
  getScene,
  go,
  isBusy,
  registerScreen,
  setPrepareHook,
  type AppContext,
  type DepartContext,
} from '../scenes';
import { hideShade } from '../transitions/shade';
import { runFlyBack } from '../transitions/split';
import { ensureRun } from './preparing';
import { ensureFullyGhosted } from './question';

type Answer2 = NonNullable<SessionData['answer2']>;

const ANSWERS: readonly Answer2[] = ['ghost', 'reassembled', 'neither', 'both'];

let answered = false;
let activeCtx: AppContext | null = null;

function sceneRoot(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-scene="secondShip"]');
}

function pending<T extends HTMLElement>(el: T): T {
  el.classList.add('is-pending');
  return el;
}

function answerLabel(answer: Answer2): string {
  const t = getStrings();
  switch (answer) {
    case 'ghost':
      return t.ship_answer_ghost;
    case 'reassembled':
      return t.ship_answer_reassembled;
    case 'neither':
      return t.ship_answer_neither;
    case 'both':
      return t.ship_answer_both;
  }
}

/** Store Answer 2 and run T6 once; later clicks while busy or after the first are ignored. */
function onAnswer(answer: Answer2): void {
  const ctx = activeCtx;
  if (!ctx || answered || isBusy() || getScene() !== 'secondShip') return;
  answered = true;
  ctx.session = sessionReducer(ctx.session, { type: 'SET_ANSWER2', answer });
  void go('verdict', ctx);
}

function figure(slot: 'A' | 'B'): { fig: HTMLElement; caption: HTMLElement } {
  const fig = document.createElement('figure');
  fig.className = `ship__figure ship__figure--${slot.toLowerCase()}`;
  const slotEl = document.createElement('div');
  slotEl.className = 'ship__slot';
  slotEl.dataset.slot = slot;
  const caption = pending(document.createElement('figcaption'));
  caption.className = 'ship__caption';
  fig.append(slotEl, caption);
  return { fig, caption };
}

/** Build the screen DOM once. */
function build(root: HTMLElement): void {
  if (root.querySelector('.ship')) return;
  const t = getStrings();
  const wrap = document.createElement('div');
  wrap.className = 'ship';

  const intro = pending(document.createElement('p'));
  intro.className = 'ship__intro';
  intro.textContent = t.ship_intro;

  const portraits = document.createElement('div');
  portraits.className = 'ship__portraits';
  const a = figure('A');
  a.caption.textContent = t.ship_ghost_label;
  const b = figure('B');
  b.caption.textContent = t.ship_reassembled_label;
  portraits.append(a.fig, b.fig);

  const question = pending(document.createElement('p'));
  question.className = 'ship__question';
  question.textContent = t.ship_question;

  const answers = document.createElement('div');
  answers.className = 'ship__answers';
  answers.setAttribute('role', 'group');
  answers.setAttribute('aria-label', t.ship_question);
  for (const answer of ANSWERS) {
    const btn = pending(document.createElement('button'));
    btn.type = 'button';
    btn.className = `btn ship__answer ship__answer--${answer}`;
    btn.dataset.answer = answer;
    btn.textContent = answerLabel(answer);
    squishy(btn);
    btn.addEventListener('click', () => onAnswer(answer));
    answers.append(btn);
  }

  wrap.append(intro, portraits, question, answers);
  root.append(wrap);
}

/** Create a fresh view of portrait B: empty dashed cells, slot → piece from the session map. */
function createViewB(ctx: AppContext): void {
  if (ctx.viewB) {
    ctx.viewB.destroy();
    ctx.viewB = null;
  }
  if (!ctx.prepared) return;
  ctx.viewB = createPortraitView(getPortraitCanvas('B'), getPortraitElement('B'), ctx.prepared, {
    mapping: ctx.session.map,
    initialFace: 'empty',
  });
}

const ship = {
  /** T5 arrival: B pops in, intro drops, fly-back, captions, question, answers. */
  async arrive(ep: number, ctx: AppContext): Promise<void> {
    const root = sceneRoot();
    if (!root) return;
    build(root);
    activeCtx = ctx;
    answered = false;
    const fromQuestion = getPreviousScene() === 'question1' && ctx.viewB !== null;

    if (!fromQuestion) {
      // Jump (or any other entry): hide B until its view exists, drop leftovers of T4.
      place('B', null, { animate: false });
      void hideShade(false);
      getPortraitCanvas('A')
        .getAnimations()
        .forEach((x) => x.cancel());
      const app = document.querySelector<HTMLElement>('#app');
      if (app) app.style.transform = '';
    }

    const t = getStrings();
    const intro = root.querySelector<HTMLElement>('.ship__intro');
    const question = root.querySelector<HTMLElement>('.ship__question');
    const captions = Array.from(root.querySelectorAll<HTMLElement>('.ship__caption'));
    const buttons = Array.from(root.querySelectorAll<HTMLElement>('.ship__answer'));
    if (!intro || !question || captions.length < 2 || buttons.length === 0) return;
    cancelSubtree(root);
    intro.textContent = t.ship_intro;
    question.textContent = t.ship_question;
    [intro, question, ...captions, ...buttons].forEach((el) => pending(el));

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
    if (!fromQuestion) {
      ensureFullyGhosted(ctx);
      if (!ctx.session.answer1) ctx.session = sessionReducer(ctx.session, { type: 'SET_ANSWER1', answer: 'yes' });
      createViewB(ctx);
    }
    const viewA = ctx.viewA;
    const viewB = ctx.viewB;
    const run = ctx.prepared;
    if (!viewA || !viewB || !run) return;
    if (!fromQuestion) {
      layoutFor('secondShip', { animate: true, ease: 'gentle', delays: { B: B_POP_DELAY_MS } });
    }

    const timeline = splitTimeline(captions.length, countLetters(t.ship_question), buttons.length);
    const isCurrent = (): boolean => ep === getEpoch() && ctx.viewA === viewA && ctx.viewB === viewB;
    const jobs: Promise<unknown>[] = [];

    jobs.push(
      wait(timeline.introAt).then(async () => {
        if (ep !== getEpoch()) return;
        intro.classList.remove('is-pending');
        await dropLetters(intro, { stagger: INTRO_STAGGER_MS });
      }),
    );

    jobs.push(
      wait(timeline.flyAt).then(async () => {
        if (ep !== getEpoch()) return;
        await runFlyBack({ run, session: ctx.session, viewA, viewB, isCurrent });
        if (!isCurrent()) return;

        // Captions pop, then the question drops, then the four answers pop.
        const captionJobs = captions.map((c, i) => {
          c.classList.remove('is-pending');
          return enter(c, popIn, { ease: 'pop', delay: timeline.captionsAt[i] ?? 0 });
        });
        await wait(timeline.questionAt);
        if (!isCurrent()) return;
        question.classList.remove('is-pending');
        await dropLetters(question, { stagger: QUESTION_STAGGER_MS });
        if (!isCurrent()) return;
        await wait(ANSWERS_GAP_MS);
        if (!isCurrent()) return;
        const answerJobs = buttons.map((b, i) => {
          b.classList.remove('is-pending');
          return enter(b, popIn, { ease: 'pop', delay: i * ANSWER_STAGGER_MS });
        });
        await Promise.all([...captionJobs, ...answerJobs]);
      }),
    );

    await Promise.all(jobs);
  },

  /**
   * T6 ship side: the ship UI fades (300 ms, stagger 30) while the mist wall rises (800 ms) with a
   * whoosh. Resolves at +720 ms, when the verdict may be laid out under the mist.
   */
  async depart(ep: number, ctx: DepartContext): Promise<void> {
    if (ctx.to !== 'verdict') return;
    const root = sceneRoot();
    if (!root) return;
    sound('whoosh');
    void mistIn();
    const els = Array.from(
      root.querySelectorAll<HTMLElement>('.ship__intro, .ship__caption, .ship__question, .ship__answer'),
    );
    const fades = els.map((el, i) =>
      leave(el, outDown, { ease: 'out', dur: T6.SHIP_FADE_MS, delay: i * T6.SHIP_STAGGER_MS }),
    );
    await Promise.all([wait(T6.LAYOUT_AT_MS), ...fades]);
    if (ep !== getEpoch()) return;
  },
};

/** Register the Second Ship screen and the hook that gives portrait B its view before the scene shows. */
export function registerShip(): void {
  registerScreen('secondShip', ship);
  const root = sceneRoot();
  if (root) build(root);
  setPrepareHook((to, ctx) => {
    if (to === 'secondShip') createViewB(ctx);
  });
}
