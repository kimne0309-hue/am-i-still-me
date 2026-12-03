/**
 * Shared-element layer: place() / FLIP, layoutFor(), relayout observer.
 *
 * Three wrappers live in one fixed layer (z `--z-portrait`):
 *  - A: main / ghost portrait (canvas)
 *  - B: reassembled portrait (canvas)
 *  - E: empty fog frame (no canvas), used by the "Neither" ending
 *
 * Scenes contain invisible placeholders `[data-slot="A"|"B"]` inside a
 * `[data-scene="<name>"]` root. Wrappers travel to those slots (design.md §7).
 */

import { slotsFor, PORTRAIT_KEYS, type LayoutAnswer2, type PortraitKey } from '../core/layout-map';
import type { AppState } from '../core/state';
import { enter, leave, prefersReducedMotion } from '../motion/animate';
import type { EaseName } from '../motion/easings';

/** Minimal rectangle (a DOMRect satisfies it). */
export interface PlaceRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Options for {@link place}. */
export interface PlaceOptions {
  /** Animate the move (FLIP / pop / fade). Default true. */
  animate?: boolean;
  /** Spring preset for the FLIP. Default 'gentle'. */
  ease?: EaseName;
  /** Target opacity. Default 1. */
  opacity?: number;
  /** Delay in ms before the animation starts. */
  delay?: number;
  /** Pop in (scale .4, rotate −6°) when newly shown. Default true. */
  pop?: boolean;
}

/** Options for {@link layoutFor}. */
export interface LayoutOptions {
  /** Animate the move. Default false. */
  animate?: boolean;
  /** Spring preset for the FLIP. Default 'gentle'. */
  ease?: EaseName;
  /** Delay in ms before animations start. */
  delay?: number;
  /** Per-portrait delay in ms; overrides `delay` for that portrait. */
  delays?: Partial<Record<PortraitKey, number>>;
  /** Answer 2, used by the verdict scene. Remembered for later relayouts. */
  answer2?: LayoutAnswer2;
}

interface Wrapper {
  readonly key: PortraitKey;
  readonly el: HTMLDivElement;
  readonly canvas: HTMLCanvasElement | null;
  visible: boolean;
  /** Incremented on every placement so stale hide callbacks can be ignored. */
  token: number;
}

const CANVAS_SIZE = 1024;
const LABELS: Record<PortraitKey, string> = {
  A: 'Your portrait',
  B: 'Your reassembled portrait',
  E: 'An empty mirror',
};

let layer: HTMLDivElement | null = null;
let wrappers: Record<PortraitKey, Wrapper> | null = null;
let layoutLocked = false;
let currentScene: AppState | null = null;
let currentAnswer2: LayoutAnswer2 | undefined;
let rafId = 0;
let resizeObserver: ResizeObserver | null = null;
let started = false;

function buildWrapper(key: PortraitKey): Wrapper {
  const el = document.createElement('div');
  el.className = `portrait portrait--${key.toLowerCase()}`;
  el.dataset.portrait = key;
  el.hidden = true;

  const glow = document.createElement('div');
  glow.className = 'portrait__glow';
  const frame = document.createElement('div');
  frame.className = 'portrait__frame';
  el.append(glow, frame);

  let canvas: HTMLCanvasElement | null = null;
  if (key === 'E') {
    el.classList.add('portrait--empty');
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', LABELS[key]);
  } else {
    canvas = document.createElement('canvas');
    canvas.className = 'portrait__canvas';
    canvas.width = CANVAS_SIZE;
    canvas.height = CANVAS_SIZE;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', LABELS[key]);
    frame.append(canvas);
  }
  return { key, el, canvas, visible: false, token: 0 };
}

function ensure(): Record<PortraitKey, Wrapper> {
  if (!wrappers) {
    wrappers = { E: buildWrapper('E'), A: buildWrapper('A'), B: buildWrapper('B') };
  }
  return wrappers;
}

/**
 * Create the portrait layer (idempotent) and attach it to `parent`.
 * Also starts the relayout observers. Returns the layer element.
 */
export function initPortraits(parent: HTMLElement = document.body): HTMLDivElement {
  const ws = ensure();
  if (!layer) {
    layer = document.createElement('div');
    layer.className = 'portrait-layer';
    layer.setAttribute('aria-hidden', 'false');
    for (const key of PORTRAIT_KEYS) layer.append(ws[key].el);
    if (prefersReducedMotion()) layer.classList.add('portrait-layer--static');
  }
  if (layer.parentElement !== parent) parent.append(layer);
  startObservers();
  observeScenes();
  return layer;
}

/** The 1024×1024 canvas of portrait A (main/ghost) or B (reassembled). */
export function getPortraitCanvas(key: 'A' | 'B'): HTMLCanvasElement {
  const canvas = ensure()[key].canvas;
  if (!canvas) throw new Error(`Portrait ${key} has no canvas`);
  return canvas;
}

/** The wrapper element of a portrait (for scenes that add classes such as the verdict bob). */
export function getPortraitElement(key: PortraitKey): HTMLElement {
  return ensure()[key].el;
}

/** Lock or unlock automatic relayout (locked from departure start until the destination is shown). */
export function setLayoutLocked(locked: boolean): void {
  layoutLocked = locked;
}

/** True while automatic relayout is suppressed. */
export function isLayoutLocked(): boolean {
  return layoutLocked;
}

/**
 * Blank the pixels of the A and B canvases and drop per-run decoration (verdict bob, wobble scale,
 * dim). The canvases keep their size: they are long-lived shared elements.
 */
export function clearPortraits(): void {
  if (!wrappers) return;
  for (const key of PORTRAIT_KEYS) {
    const w = wrappers[key];
    w.el.classList.remove('portrait--bob', 'portrait--paused');
    w.el.style.removeProperty('scale');
    if (w.canvas) {
      w.canvas.style.removeProperty('opacity');
      w.canvas.getContext('2d')?.clearRect(0, 0, w.canvas.width, w.canvas.height);
    }
  }
}

function cancelOwnAnimations(el: HTMLElement): void {
  el.getAnimations().forEach((a) => a.cancel());
}

function applyRect(el: HTMLElement, rect: PlaceRect, opacity: number): void {
  el.style.left = `${rect.left}px`;
  el.style.top = `${rect.top}px`;
  el.style.width = `${rect.width}px`;
  el.style.height = `${rect.height}px`;
  el.style.opacity = String(opacity);
}

/**
 * Move a portrait wrapper to `rect` (viewport coordinates), or hide it when `rect` is null.
 * The final state is set first, then a FLIP animation (`translate + scale → none`) plays,
 * starting from the wrapper's current on-screen rect so interruptions retarget smoothly.
 * Newly shown wrappers pop in; hidden ones fade out and shrink to .9.
 */
export function place(key: PortraitKey, rect: PlaceRect | null, opts: PlaceOptions = {}): void {
  const w = ensure()[key];
  const el = w.el;
  const animate = opts.animate ?? true;
  const ease: EaseName = opts.ease ?? 'gentle';
  const opacity = opts.opacity ?? 1;
  const delay = opts.delay ?? 0;
  const wasVisible = w.visible;

  // Measure BEFORE cancelling: the rect includes any running transform.
  // Hiding something already hidden (or already fading out) must not touch its running fade-out:
  // cancelling it would leave the wrapper visible with its last opacity.
  if (rect === null && !wasVisible) return;
  const prev = wasVisible ? el.getBoundingClientRect() : null;
  const prevOpacity = wasVisible ? parseFloat(el.style.opacity || '1') : 0;
  cancelOwnAnimations(el);
  const token = ++w.token;

  if (rect === null) {
    w.visible = false;
    if (!animate) {
      el.hidden = true;
      return;
    }
    void leave(
      el,
      [
        { opacity: prevOpacity, transform: 'none' },
        { opacity: 0, transform: 'scale(.9)' },
      ],
      { ease: 'gentle', dur: 300, delay },
    ).then((a) => {
      if (a && w.token === token) {
        el.hidden = true;
        cancelOwnAnimations(el);
      }
    });
    return;
  }

  w.visible = true;
  el.hidden = false;
  applyRect(el, rect, opacity);
  if (!animate) return;

  if (!prev) {
    if (opts.pop === false) {
      void enter(el, [{ opacity: 0 }, { opacity }], { ease: 'gentle', delay });
      return;
    }
    void enter(
      el,
      [
        { opacity: 0, transform: 'scale(.4) rotate(-6deg)' },
        { opacity, transform: 'none' },
      ],
      { ease: 'pop', delay },
    );
    return;
  }

  if (rect.width <= 0 || rect.height <= 0) return;
  const dx = prev.left + prev.width / 2 - (rect.left + rect.width / 2);
  const dy = prev.top + prev.height / 2 - (rect.top + rect.height / 2);
  const sx = prev.width / rect.width;
  const sy = prev.height / rect.height;
  const moved = Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5 || Math.abs(sx - 1) > 0.002 || Math.abs(sy - 1) > 0.002;
  const fades = Math.abs(prevOpacity - opacity) > 0.01;
  if (!moved && !fades) return;

  const from: Keyframe = { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` };
  const to: Keyframe = { transform: 'none' };
  if (fades) {
    from.opacity = prevOpacity;
    to.opacity = opacity;
  }
  void enter(el, [from, to], { ease, delay });
}

function findSlot(scene: AppState, slot: string): HTMLElement | null {
  return (
    document.querySelector<HTMLElement>(`[data-scene="${scene}"] [data-slot="${slot}"]`) ??
    document.querySelector<HTMLElement>(`[data-scene]:not([hidden]) [data-slot="${slot}"]`)
  );
}

/**
 * Place every portrait for `scene` at its slot, hiding the rest.
 * Slots with a zero-size rect (scene not laid out yet) are left untouched.
 */
export function layoutFor(scene: AppState, opts: LayoutOptions = {}): void {
  currentScene = scene;
  if (opts.answer2 !== undefined) currentAnswer2 = opts.answer2;
  const placements = slotsFor(scene, currentAnswer2);
  for (const key of PORTRAIT_KEYS) {
    const p = placements.find((x) => x.key === key);
    const placeOpts: PlaceOptions = {
      animate: opts.animate ?? false,
      ease: opts.ease ?? 'gentle',
      delay: opts.delays?.[key] ?? opts.delay ?? 0,
    };
    if (!p) {
      place(key, null, placeOpts);
      continue;
    }
    const slotEl = findSlot(scene, p.slot);
    if (!slotEl) {
      place(key, null, placeOpts);
      continue;
    }
    const r = slotEl.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    place(key, r, { ...placeOpts, opacity: p.opacity });
  }
}

/** Max pixel difference between every visible wrapper and its slot (0 when nothing is visible). */
export function layoutDrift(): number {
  if (!wrappers || !currentScene) return 0;
  let max = 0;
  for (const p of slotsFor(currentScene, currentAnswer2)) {
    const w = wrappers[p.key];
    if (!w.visible) continue;
    const slotEl = findSlot(currentScene, p.slot);
    if (!slotEl) continue;
    const s = slotEl.getBoundingClientRect();
    const r = w.el.getBoundingClientRect();
    max = Math.max(
      max,
      Math.abs(r.left - s.left),
      Math.abs(r.top - s.top),
      Math.abs(r.width - s.width),
      Math.abs(r.height - s.height),
    );
  }
  return max;
}

function scheduleRelayout(animate: boolean): void {
  if (rafId) cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(() => {
    rafId = 0;
    if (layoutLocked || !currentScene) return;
    layoutFor(currentScene, { animate, ease: 'gentle' });
  });
}

/**
 * Observe every direct child of every scene root (`[data-scene]`) for size changes.
 * Safe to call repeatedly, e.g. after scenes are mounted.
 */
export function observeScenes(root: ParentNode = document): void {
  if (!resizeObserver) return;
  root.querySelectorAll<HTMLElement>('[data-scene]').forEach((scene) => {
    for (const child of Array.from(scene.children)) resizeObserver?.observe(child);
  });
}

function startObservers(): void {
  if (started) return;
  started = true;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => scheduleRelayout(true));
  }
  window.addEventListener('resize', () => scheduleRelayout(false));
}
