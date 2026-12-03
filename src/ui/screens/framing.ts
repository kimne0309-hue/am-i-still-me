/**
 * Framing screen (R4.1–R4.3): pan/zoom of the source inside the portrait square,
 * size radiogroup (M7), faint grid preview, BEGIN (START) and Back (T0).
 *
 * The portrait itself is the shared element A, placed over the invisible
 * `[data-slot="A"]` of this scene. The slot doubles as the pan/zoom surface.
 * Preparation and the T3 shatter belong to later tasks; BEGIN only stores the crop and goes on.
 */
import {
  MAX_ZOOM,
  MIN_ZOOM,
  PORTRAIT_SIDE,
  clampPan,
  clampZoom,
  coverDrawArgs,
  defaultCrop,
  ensureValidCrop,
  sourceSquare,
  zoomAbout,
} from '../../core/crop';
import { computeEdges } from '../../core/grid';
import { getStrings } from '../../core/i18n';
import { anim, cardIn, enter, fadeUp, leave, outDown, popIn, wait } from '../../motion/animate';
import { squishy } from '../../motion/micro';
import { dropLetters, restoreText } from '../../motion/text';
import { subscribe, type TickFn } from '../../motion/ticker';
import { getPortraitCanvas, getPortraitElement, observeScenes } from '../portraits';
import type { FramingDelays } from '../../core/offering-lands';
import { getEpoch, getPreviousScene, go, isBusy, onSceneChange, registerScreen, type AppContext } from '../scenes';
import { offeringLandsArrive } from '../transitions/offering-lands';

const SIZES: readonly number[] = [4, 6, 8];
const KEY_PAN_STEP = 0.05;
const KEY_ZOOM_STEP = 1.1;
const WHEEL_ZOOM_RATE = 0.0015;

/** Mutable framing state for the current visit. */
interface View {
  src: HTMLCanvasElement | null;
  panX: number;
  panY: number;
  zoom: number;
  starting: boolean;
}

const view: View = { src: null, panX: 0, panY: 0, zoom: MIN_ZOOM, starting: false };
let gridCanvas: HTMLCanvasElement | null = null;
let paintQueued = false;

function sceneRoot(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-scene="framing"]');
}

function q<T extends HTMLElement>(root: HTMLElement, sel: string): T | null {
  return root.querySelector<T>(sel);
}

function token(name: string, fallback: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

function usable(c: HTMLCanvasElement | null): c is HTMLCanvasElement {
  return c !== null && c.width > 0 && c.height > 0;
}

// ── Painting ────────────────────────────────────────────────────────────────

/** Draw the current source square into portrait canvas A (the only place pixels are drawn). */
function paintPortrait(): void {
  const src = view.src;
  if (!usable(src)) return;
  const canvas = getPortraitCanvas('A');
  if (canvas.width !== PORTRAIT_SIDE || canvas.height !== PORTRAIT_SIDE) {
    canvas.width = PORTRAIT_SIDE;
    canvas.height = PORTRAIT_SIDE;
  }
  const g = canvas.getContext('2d');
  if (!g) return;
  const sq = sourceSquare(src.width, src.height, view.panX, view.panY, view.zoom);
  g.fillStyle = token('--void', '#07070b');
  g.fillRect(0, 0, PORTRAIT_SIDE, PORTRAIT_SIDE);
  g.imageSmoothingQuality = 'high';
  const d = coverDrawArgs(sq, PORTRAIT_SIDE);
  g.drawImage(src, d.sx, d.sy, d.sw, d.sh, d.dx, d.dy, d.dw, d.dh);
}

const paintFrame: TickFn = () => {
  paintQueued = false;
  paintPortrait();
  return false;
};

/** Coalesce redraws into one per frame on the shared Ticker. */
function invalidate(): void {
  if (paintQueued) return;
  paintQueued = true;
  subscribe(paintFrame);
}

// ── Grid preview (separate overlay canvas inside portrait A's frame) ─────────

function ensureGrid(): HTMLCanvasElement | null {
  if (gridCanvas && gridCanvas.isConnected) return gridCanvas;
  const frame = getPortraitElement('A').querySelector<HTMLElement>('.portrait__frame');
  if (!frame) return null;
  const c = document.createElement('canvas');
  c.className = 'portrait__grid';
  c.width = PORTRAIT_SIDE;
  c.height = PORTRAIT_SIDE;
  c.setAttribute('aria-hidden', 'true');
  frame.append(c);
  gridCanvas = c;
  return c;
}

/** Remove the preview overlay (the ritual's PortraitView draws the real grid). */
function removeGrid(): void {
  gridCanvas?.remove();
  gridCanvas = null;
}

/** Draw grid lines for an N×N grid using the same integer edges as the future tiles. */
function drawGrid(n: number): HTMLCanvasElement | null {
  const c = ensureGrid();
  if (!c) return null;
  const g = c.getContext('2d');
  if (!g) return c;
  g.clearRect(0, 0, c.width, c.height);
  const edges = computeEdges(n, PORTRAIT_SIDE);
  g.strokeStyle = token('--ghost', '#9fe7f5');
  g.globalAlpha = 0.5;
  g.lineWidth = 2;
  g.beginPath();
  for (let i = 1; i < n; i++) {
    g.moveTo(edges[i], 0);
    g.lineTo(edges[i], PORTRAIT_SIDE);
    g.moveTo(0, edges[i]);
    g.lineTo(PORTRAIT_SIDE, edges[i]);
  }
  g.stroke();
  g.globalAlpha = 1;
  c.style.opacity = '0.9';
  return c;
}

// ── Pan / zoom ──────────────────────────────────────────────────────────────

function syncSlider(root: HTMLElement): void {
  const s = q<HTMLInputElement>(root, '.framing__zoom');
  if (s) s.value = String(Math.round(view.zoom * 100));
}

function applyPan(dx: number, dy: number): void {
  const src = view.src;
  if (!usable(src)) return;
  const p = clampPan(src.width, src.height, view.panX + dx, view.panY + dy, view.zoom);
  view.panX = p.panX;
  view.panY = p.panY;
  invalidate();
}

function applyZoom(root: HTMLElement, newZoom: number, fx: number, fy: number): void {
  const src = view.src;
  if (!usable(src)) return;
  const z = clampZoom(newZoom);
  const p = zoomAbout(src.width, src.height, view.panX, view.panY, view.zoom, z, fx, fy);
  view.zoom = z;
  view.panX = p.panX;
  view.panY = p.panY;
  syncSlider(root);
  invalidate();
}

function currentSide(): number {
  const src = view.src;
  if (!usable(src)) return 1;
  return sourceSquare(src.width, src.height, view.panX, view.panY, view.zoom).sSize;
}

function focal(slot: HTMLElement, clientX: number, clientY: number): { fx: number; fy: number } {
  const r = slot.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return { fx: 0.5, fy: 0.5 };
  return {
    fx: Math.min(1, Math.max(0, (clientX - r.left) / r.width)),
    fy: Math.min(1, Math.max(0, (clientY - r.top) / r.height)),
  };
}

function wireSurface(root: HTMLElement, slot: HTMLElement): void {
  const pointers = new Map<number, { x: number; y: number }>();
  let pinchDist = 0;

  const dist = (): number => {
    const [a, b] = Array.from(pointers.values());
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  slot.addEventListener('pointerdown', (e) => {
    if (isBusy()) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      slot.setPointerCapture(e.pointerId);
    } catch {
      /* capture is optional */
    }
    slot.classList.add('is-dragging');
    if (pointers.size === 2) pinchDist = dist();
  });

  slot.addEventListener('pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    pointers.set(e.pointerId, cur);
    const r = slot.getBoundingClientRect();
    if (!Number.isFinite(r.width) || r.width <= 0) return;
    if (pointers.size === 1) {
      const perPx = currentSide() / r.width;
      applyPan(-(cur.x - prev.x) * perPx, -(cur.y - prev.y) * perPx);
    } else if (pointers.size === 2) {
      const d = dist();
      if (pinchDist > 0 && d > 0) {
        const [a, b] = Array.from(pointers.values());
        const f = focal(slot, (a.x + b.x) / 2, (a.y + b.y) / 2);
        applyZoom(root, view.zoom * (d / pinchDist), f.fx, f.fy);
      }
      pinchDist = d;
    }
  });

  const end = (e: PointerEvent): void => {
    pointers.delete(e.pointerId);
    pinchDist = pointers.size === 2 ? dist() : 0;
    if (pointers.size === 0) slot.classList.remove('is-dragging');
  };
  slot.addEventListener('pointerup', end);
  slot.addEventListener('pointercancel', end);

  slot.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      if (isBusy()) return;
      const f = focal(slot, e.clientX, e.clientY);
      applyZoom(root, view.zoom * Math.exp(-e.deltaY * WHEEL_ZOOM_RATE), f.fx, f.fy);
    },
    { passive: false },
  );

  slot.addEventListener('keydown', (e) => {
    if (isBusy() || e.altKey || e.ctrlKey || e.metaKey) return;
    const step = currentSide() * KEY_PAN_STEP;
    switch (e.key) {
      case 'ArrowLeft':
        applyPan(step, 0);
        break;
      case 'ArrowRight':
        applyPan(-step, 0);
        break;
      case 'ArrowUp':
        applyPan(0, step);
        break;
      case 'ArrowDown':
        applyPan(0, -step);
        break;
      case '+':
      case '=':
        applyZoom(root, view.zoom * KEY_ZOOM_STEP, 0.5, 0.5);
        break;
      case '-':
      case '_':
        applyZoom(root, view.zoom / KEY_ZOOM_STEP, 0.5, 0.5);
        break;
      default:
        return;
    }
    e.preventDefault();
  });
}

// ── Size radiogroup (M7) ────────────────────────────────────────────────────

function cards(root: HTMLElement): HTMLButtonElement[] {
  return Array.from(root.querySelectorAll<HTMLButtonElement>('.size-card'));
}

/**
 * Select grid size `n`. With `animate`, plays M7: the card squashes back with `jelly`,
 * the grid preview re-slices (alpha 0 → .9, `pop`) and the portrait wobbles.
 */
function selectSize(root: HTMLElement, ctx: AppContext, n: number, opts: { animate: boolean; focus: boolean }): void {
  const changed = ctx.gridSize !== n;
  ctx.gridSize = n;
  ctx.session = { ...ctx.session, gridSize: n };
  for (const c of cards(root)) {
    const on = Number(c.dataset.size) === n;
    c.setAttribute('aria-checked', String(on));
    c.tabIndex = on ? 0 : -1;
    if (on && opts.focus) c.focus({ preventScroll: true });
    if (on && opts.animate) {
      void anim(c, [{ transform: 'scale(.88)' }, { transform: 'none' }], { ease: 'jelly' });
    }
  }
  const g = drawGrid(n);
  if (opts.animate && changed && g) {
    void anim(g, [{ opacity: 0 }, { opacity: 0.9 }], { ease: 'pop', fill: 'forwards' });
    void anim(getPortraitElement('A'), [{ transform: 'scale(.965)' }, { transform: 'none' }], { ease: 'jelly' });
  }
}

function sizeLabels(n: number): { num: string; sub: string } {
  const t = getStrings();
  if (n === 4) return { num: t.framing_size_4, sub: t.framing_size_4_sub };
  if (n === 8) return { num: t.framing_size_8, sub: t.framing_size_8_sub };
  return { num: t.framing_size_6, sub: t.framing_size_6_sub };
}

function wireRadiogroup(root: HTMLElement, group: HTMLElement, ctx: AppContext): void {
  group.addEventListener('keydown', (e) => {
    if (isBusy()) return;
    const list = cards(root);
    const i = list.findIndex((c) => Number(c.dataset.size) === ctx.gridSize);
    let next = i;
    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        next = (i + 1) % list.length;
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        next = (i - 1 + list.length) % list.length;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = list.length - 1;
        break;
      default:
        return;
    }
    e.preventDefault();
    selectSize(root, ctx, Number(list[next].dataset.size), { animate: true, focus: true });
  });
}

// ── Build ───────────────────────────────────────────────────────────────────

function build(root: HTMLElement, ctx: AppContext): void {
  const t = getStrings();
  const wrap = document.createElement('div');
  wrap.className = 'framing';

  const title = document.createElement('p');
  title.className = 'framing__title';
  title.setAttribute('aria-hidden', 'true'); // the sr-only scene heading carries the title
  title.textContent = t.framing_title;

  const slot = document.createElement('div');
  slot.className = 'framing__slot';
  slot.dataset.slot = 'A';
  slot.tabIndex = 0;
  slot.setAttribute('role', 'group');
  slot.setAttribute('aria-label', t.framing_surface);

  const zoom = document.createElement('input');
  zoom.type = 'range';
  zoom.className = 'framing__zoom';
  zoom.min = String(MIN_ZOOM * 100);
  zoom.max = String(MAX_ZOOM * 100);
  zoom.step = '1';
  zoom.value = String(MIN_ZOOM * 100);
  zoom.setAttribute('aria-label', t.framing_zoom);
  zoom.addEventListener('input', () => {
    if (!isBusy()) applyZoom(root, Number(zoom.value) / 100, 0.5, 0.5);
  });

  const group = document.createElement('div');
  group.className = 'framing__sizes';
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', t.framing_sizes_label);
  for (const n of SIZES) {
    const labels = sizeLabels(n);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'size-card';
    b.dataset.size = String(n);
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', 'false');
    b.tabIndex = -1;
    const num = document.createElement('span');
    num.className = 'size-card__num';
    num.textContent = labels.num;
    const sub = document.createElement('span');
    sub.className = 'size-card__sub';
    sub.textContent = labels.sub;
    b.append(num, sub);
    b.addEventListener('click', () => {
      if (!isBusy()) selectSize(root, ctx, n, { animate: true, focus: false });
    });
    group.append(b);
  }

  const actions = document.createElement('div');
  actions.className = 'framing__actions';
  const begin = document.createElement('button');
  begin.type = 'button';
  begin.className = 'btn btn--primary framing__begin';
  begin.textContent = t.framing_begin;
  squishy(begin);
  begin.addEventListener('click', () => start(ctx));
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'btn btn--ghost framing__back';
  back.textContent = t.offering_back;
  squishy(back);
  back.addEventListener('click', () => {
    if (!isBusy()) void go('offering', ctx);
  });
  actions.append(begin, back);

  wrap.append(title, slot, zoom, group, actions);
  root.append(wrap);
  wireSurface(root, slot);
  wireRadiogroup(root, group, ctx);
}

/** BEGIN → START: store the final crop on the context and move on. Fires once per visit. */
function start(ctx: AppContext): void {
  if (isBusy() || view.starting) return;
  const src = view.src;
  if (!usable(src)) return;
  view.starting = true;
  // Pan/zoom state is in source pixels, so the slot's CSS size never matters here. Untouched
  // state is exactly the centred cover square; anything invalid falls back to it.
  const untouched = view.panX === 0 && view.panY === 0 && view.zoom === MIN_ZOOM;
  ctx.crop = untouched
    ? defaultCrop(src.width, src.height)
    : ensureValidCrop(sourceSquare(src.width, src.height, view.panX, view.panY, view.zoom), src.width, src.height);
  ctx.source = src;
  void go('preparing', ctx);
}

// ── Entrance / departure (task 23 replaces or extends the entrance) ──────────

/** Delays used by the simple entrance (BACK from preparing, `jump('framing')`). */
const SIMPLE_DELAYS: FramingDelays = {
  title: 0,
  sizeCardsBase: 300,
  sizeCardStep: 80,
  begin: 560,
  back: 640,
  zoom: 200,
  grid: 400,
};

function enterTitle(root: HTMLElement, d: FramingDelays): Promise<unknown> {
  const title = q(root, '.framing__title');
  if (!title) return Promise.resolve();
  restoreText(title);
  title.textContent = getStrings().framing_title;
  return dropLetters(title, { stagger: 26, delay: d.title });
}

function enterSizeCards(root: HTMLElement, d: FramingDelays): Promise<unknown>[] {
  return cards(root).map((c, i) => enter(c, cardIn, { ease: 'pop', delay: d.sizeCardsBase + i * d.sizeCardStep }));
}

function enterBegin(root: HTMLElement, d: FramingDelays): Promise<unknown>[] {
  const out: Promise<unknown>[] = [];
  const begin = q(root, '.framing__begin');
  const back = q(root, '.framing__back');
  const zoom = q(root, '.framing__zoom');
  if (begin) out.push(enter(begin, popIn, { ease: 'pop', delay: d.begin }));
  if (back) out.push(enter(back, fadeUp, { ease: 'gentle', delay: d.back }));
  if (zoom) out.push(enter(zoom, fadeUp, { ease: 'gentle', delay: d.zoom }));
  return out;
}

function enterGrid(d: FramingDelays): Promise<unknown>[] {
  const g = gridCanvas;
  return g ? [enter(g, [{ opacity: 0 }, { opacity: 0.9 }], { ease: 'gentle', delay: d.grid })] : [];
}

/** All framing UI entrances (title, size cards, BEGIN/Back/zoom, grid preview) with the given delays. */
function enterUi(root: HTMLElement, d: FramingDelays): Promise<unknown>[] {
  return [enterTitle(root, d), ...enterSizeCards(root, d), ...enterBegin(root, d), ...enterGrid(d)];
}

/** Build the scene DOM (once) before the scene manager measures the portrait slot. */
function prepareContent(ctx: AppContext): void {
  const root = sceneRoot();
  if (!root || root.querySelector('.framing')) return;
  build(root, ctx);
  observeScenes(root.parentElement ?? document); // the new content must trigger relayouts too
}

const framing = {
  prepareContent,

  /** Entrance: title letters, size cards pop, BEGIN pops, grid fades in. */
  async arrive(ep: number, ctx: AppContext): Promise<void> {
    const root = sceneRoot();
    if (!root) return;
    let src = ctx.source;
    if (!usable(src) && window.__app) src = window.__app.fixture();
    if (!usable(src)) {
      // Nothing to frame: go back once this arrival has released the input lock.
      void wait(0).then(() => {
        if (ep === getEpoch()) void go('offering', ctx);
      });
      return;
    }
    ctx.source = src;
    prepareContent(ctx); // idempotent: normally done before the slot was measured

    view.src = src;
    view.panX = 0;
    view.panY = 0;
    view.zoom = MIN_ZOOM;
    view.starting = false;
    syncSlider(root);
    getPortraitCanvas('A').setAttribute('aria-label', getStrings().framing_portrait_label);
    paintPortrait();
    selectSize(root, ctx, SIZES.includes(ctx.gridSize) ? ctx.gridSize : 6, { animate: false, focus: false });

    if (getPreviousScene() === 'offering') {
      // T2: portrait A falls and lands; the UI follows the T2 timeline.
      await offeringLandsArrive(ep, (d) => enterUi(root, d));
    } else {
      await Promise.all(enterUi(root, SIMPLE_DELAYS));
    }
    if (ep !== getEpoch()) return;
  },

  /** T0: elements `outDown` with a 45 ms stagger; the grid preview fades out. */
  async depart(ep: number): Promise<void> {
    const root = sceneRoot();
    if (!root) return;
    const els = Array.from(
      root.querySelectorAll<HTMLElement>('.framing__title, .framing__zoom, .size-card, .framing__begin, .framing__back'),
    );
    const outs: Promise<unknown>[] = els.map((el, i) => leave(el, outDown, { ease: 'out', dur: 300, delay: i * 45 }));
    if (gridCanvas) outs.push(leave(gridCanvas, [{ opacity: 0.9 }, { opacity: 0 }], { ease: 'out', dur: 300 }));
    await Promise.all(outs);
    if (ep !== getEpoch()) return;
    removeGrid();
  },
};

/** Register the framing screen with the scene manager. */
export function registerFraming(): void {
  registerScreen('framing', framing);
  // The preview overlay must never outlive the framing scene (jump, restart, error).
  onSceneChange((scene) => {
    if (scene !== 'framing') removeGrid();
  });
}
