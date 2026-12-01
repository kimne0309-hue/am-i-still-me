/**
 * Landing screen (R1): entrance choreography, BEGIN button and the T1 Ink Drop departure.
 */
import { getStrings } from '../../core/i18n';
import { cancelSubtree, enter, fadeUp, leave, popIn, wait } from '../../motion/animate';
import { squishy } from '../../motion/micro';
import { dropLetters, floatWords, restoreText, wobbleQuestion } from '../../motion/text';
import { getEpoch, go, isBusy, registerScreen, type AppContext, type DepartContext } from '../scenes';
import { startInkDrop, type InkOrigin } from '../transitions/ink-drop';

/** Delay (ms) before the destination begins entering during the ink drop (overlap). */
const OVERLAP_MS = 110;

let unlockAudioHook: (() => void) | null = null;
let origin: InkOrigin | null = null;
let begin: HTMLButtonElement | null = null;

/** Register the hook that creates/resumes the AudioContext. It runs inside the BEGIN click gesture. */
export function setAudioUnlockHook(hook: (() => void) | null): void {
  unlockAudioHook = hook;
}

function sceneRoot(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-scene="landing"]');
}

function centerOf(el: HTMLElement): InkOrigin {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

function build(root: HTMLElement, ctx: AppContext): void {
  const t = getStrings();
  const wrap = document.createElement('div');
  wrap.className = 'landing';

  const eyebrow = document.createElement('p');
  eyebrow.className = 'landing__eyebrow';
  eyebrow.textContent = t.landing_eyebrow;

  const hero = document.createElement('p');
  hero.className = 'landing__hero';
  hero.setAttribute('aria-hidden', 'true'); // the sr-only scene heading carries the title
  hero.textContent = t.landing_hero;

  const sub = document.createElement('p');
  sub.className = 'landing__subtitle';
  sub.textContent = t.landing_subtitle;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn btn--pulse landing__begin';
  btn.textContent = t.landing_begin;
  squishy(btn);
  btn.addEventListener('click', (e) => {
    if (isBusy()) return;
    const keyboard = e.detail === 0 || (e.clientX === 0 && e.clientY === 0);
    origin = keyboard ? centerOf(btn) : { x: e.clientX, y: e.clientY };
    unlockAudioHook?.();
    void go('offering', ctx);
  });
  begin = btn;

  const privacy = document.createElement('p');
  privacy.className = 'landing__privacy';
  const dot = document.createElement('span');
  dot.className = 'landing__dot';
  dot.setAttribute('aria-hidden', 'true');
  privacy.append(dot, document.createTextNode(t.landing_privacy));

  wrap.append(eyebrow, hero, sub, btn, privacy);
  root.append(wrap);
}

function parts(root: HTMLElement): {
  eyebrow: HTMLElement;
  hero: HTMLElement;
  sub: HTMLElement;
  btn: HTMLElement;
  privacy: HTMLElement;
} | null {
  const q = (s: string): HTMLElement | null => root.querySelector<HTMLElement>(s);
  const eyebrow = q('.landing__eyebrow');
  const hero = q('.landing__hero');
  const sub = q('.landing__subtitle');
  const btn = q('.landing__begin');
  const privacy = q('.landing__privacy');
  if (!eyebrow || !hero || !sub || !btn || !privacy) return null;
  return { eyebrow, hero, sub, btn, privacy };
}

const landing = {
  /** Entrance: eyebrow, hero letters + "?" wobble, subtitle words, BEGIN, privacy. */
  async arrive(ep: number, ctx: AppContext): Promise<void> {
    const root = sceneRoot();
    if (!root) return;
    if (!root.querySelector('.landing')) build(root, ctx);
    const p = parts(root);
    if (!p) return;
    const t = getStrings();

    // Clean slate for a return visit (RESTART): drop splits and stale animations.
    cancelSubtree(root);
    root.style.opacity = '';
    root.style.transform = '';
    restoreText(p.hero);
    restoreText(p.sub);
    p.hero.textContent = t.landing_hero;
    p.sub.textContent = t.landing_subtitle;

    // anim() ignores delays in reduced motion, so these are safe to pass unconditionally.
    const eyebrowIn = enter(p.eyebrow, fadeUp, { ease: 'gentle', delay: 0 });
    const heroIn = dropLetters(p.hero, { stagger: 30, delay: 100 }).then(() => {
      if (ep !== getEpoch()) return;
      return wobbleQuestion(p.hero);
    });
    const subIn = floatWords(p.sub, t.landing_subtitle, { delay: 700 });
    const beginIn = enter(p.btn, popIn, { ease: 'pop', delay: 1250 });
    const privacyIn = enter(p.privacy, fadeUp, { ease: 'gentle', delay: 1450 });

    await Promise.all([eyebrowIn, heroIn, subIn, beginIn, privacyIn]);
  },

  /** T1 Ink Drop: ring + reveal of the destination, landing fades; resolves at +110 ms. */
  async depart(ep: number, ctx: DepartContext): Promise<void> {
    const root = sceneRoot();
    const from = origin ?? (begin ? centerOf(begin) : { x: window.innerWidth / 2, y: window.innerHeight / 2 });
    origin = null;
    const dest = document.querySelector<HTMLElement>(`[data-scene="${ctx.to}"]`);
    startInkDrop(dest, from);
    if (root) {
      void leave(
        root,
        [
          { opacity: 1, transform: 'scale(1)', offset: 0 },
          { opacity: 0, transform: 'scale(.94)', offset: 1 },
        ],
        { ease: 'inOut', dur: 750 },
      );
    }
    await wait(OVERLAP_MS);
    if (ep !== getEpoch()) return;
  },
};

/** Register the landing screen with the scene manager. */
export function registerLanding(): void {
  registerScreen('landing', landing);
}
