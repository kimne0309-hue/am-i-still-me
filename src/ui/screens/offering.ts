/**
 * Offering screen (R2): upload card, drag-and-drop, validation toasts, Back (T0).
 * The webcam card opens the webcam panel through `setWebcamHook`.
 * The decoded image lives in memory only (ctx.source); it is never stored or logged.
 */
import { dragHasFiles } from '../../core/image-math';
import { getStrings } from '../../core/i18n';
import { decodeImage, disposeCanvas, ImageError } from '../../render/image';
import { enter, cardIn, fadeUp, leave, outDown } from '../../motion/animate';
import { showToast, squishy, tilt } from '../../motion/micro';
import { dropLetters, restoreText } from '../../motion/text';
import { getEpoch, getScene, go, isBusy, registerScreen, type AppContext, type DepartContext } from '../scenes';
import { offeringLandsDepart } from '../transitions/offering-lands';

let webcamHook: ((ctx: AppContext) => void) | null = null;
let loading = false;

/** Where the accepted image came from; T2 animates the matching card away. */
export type ImageOrigin = 'upload' | 'webcam';
let lastOrigin: ImageOrigin = 'upload';

/** Task 21 hook: called when the "Look into the mirror" card is activated. */
export function setWebcamHook(hook: ((ctx: AppContext) => void) | null): void {
  webcamHook = hook;
}

function sceneRoot(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-scene="offering"]');
}

const ICON_UPLOAD =
  '<svg viewBox="0 0 48 48" width="40" height="40" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M24 33V10"/><path d="M15 18l9-9 9 9"/><path d="M8 31v7h32v-7"/></svg>';
const ICON_MIRROR =
  '<svg viewBox="0 0 48 48" width="40" height="40" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="24" cy="21" rx="12" ry="16"/><path d="M18 14c2-2 4-3 7-3"/><path d="M24 37v7"/><path d="M17 44h14"/></svg>';

function makeCard(icon: string, title: string, desc: string, cls: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `offer-card ${cls}`;
  const ic = document.createElement('span');
  ic.className = 'offer-card__icon';
  ic.innerHTML = icon; // static, trusted constant
  const text = document.createElement('span');
  text.className = 'offer-card__text';
  const h = document.createElement('span');
  h.className = 'offer-card__title';
  h.textContent = title;
  const d = document.createElement('span');
  d.className = 'offer-card__desc';
  d.textContent = desc;
  text.append(h, d);
  b.append(ic, text);
  return b;
}

/**
 * Shared success path for upload and webcam: store the canvas as `ctx.source` and go to framing.
 * Disposes the canvas instead when the epoch or scene changed meanwhile.
 */
export async function acceptCanvas(
  canvas: HTMLCanvasElement,
  ctx: AppContext,
  ep: number,
  origin: ImageOrigin = 'upload',
): Promise<void> {
  if (ep !== getEpoch() || getScene() !== 'offering') {
    disposeCanvas(canvas);
    return;
  }
  lastOrigin = origin;
  const prev = ctx.source;
  ctx.source = canvas;
  // Under ?test=1 the previous source is the shared fixture; keep it alive.
  if (prev && prev !== canvas && !window.__app) disposeCanvas(prev);
  await go('framing', ctx);
}

/** Decode a chosen/dropped file; on success store it and go to framing, on failure toast. */
async function handleFile(file: File, ctx: AppContext): Promise<void> {
  if (loading || isBusy() || getScene() !== 'offering') return;
  loading = true;
  const ep = getEpoch();
  const t = getStrings();
  try {
    const img = await decodeImage(file);
    loading = false;
    await acceptCanvas(img.canvas, ctx, ep);
  } catch (e) {
    if (ep !== getEpoch()) return;
    showToast(e instanceof ImageError && e.kind === 'too-large' ? t.error_too_large : t.error_bad_file);
  } finally {
    loading = false;
  }
}

function build(root: HTMLElement, ctx: AppContext): void {
  const t = getStrings();
  const wrap = document.createElement('div');
  wrap.className = 'offering';

  const title = document.createElement('p');
  title.className = 'offering__title';
  title.setAttribute('aria-hidden', 'true'); // the sr-only scene heading carries the title
  title.textContent = t.offering_title;

  const cards = document.createElement('div');
  cards.className = 'offering__cards';

  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.hidden = true;
  input.tabIndex = -1;
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    input.value = ''; // selecting the same file again must fire `change`
    if (file) void handleFile(file, ctx);
  });

  const upload = makeCard(ICON_UPLOAD, t.offering_upload_title, t.offering_upload_desc, 'offer-card--upload');
  upload.addEventListener('click', () => {
    if (!isBusy()) input.click();
  });
  const webcam = makeCard(ICON_MIRROR, t.offering_webcam_title, t.offering_webcam_desc, 'offer-card--webcam');
  webcam.addEventListener('click', () => {
    if (!isBusy()) webcamHook?.(ctx);
  });

  const mouse = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  for (const c of [upload, webcam]) {
    squishy(c);
    if (mouse) tilt(c);
  }
  cards.append(upload, webcam, input);

  const hint = document.createElement('p');
  hint.className = 'offering__hint';
  hint.textContent = t.offering_drop_hint;

  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'btn btn--ghost offering__back';
  back.textContent = t.offering_back;
  squishy(back);
  back.addEventListener('click', () => {
    if (!isBusy()) void go('landing', ctx);
  });

  const privacy = document.createElement('p');
  privacy.className = 'landing__privacy offering__privacy';
  const dot = document.createElement('span');
  dot.className = 'landing__dot';
  dot.setAttribute('aria-hidden', 'true');
  privacy.append(dot, document.createTextNode(t.landing_privacy));

  wrap.append(title, cards, hint, back, privacy);
  root.append(wrap);

  // Drag-and-drop over the whole offering scene, with a visible highlight.
  let depth = 0;
  root.addEventListener('dragenter', (e) => {
    if (!e.dataTransfer || !dragHasFiles(Array.from(e.dataTransfer.types))) return;
    e.preventDefault();
    depth++;
    root.classList.add('is-dragover');
  });
  root.addEventListener('dragover', (e) => {
    if (!e.dataTransfer || !dragHasFiles(Array.from(e.dataTransfer.types))) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  });
  root.addEventListener('dragleave', () => {
    depth = Math.max(0, depth - 1);
    if (depth === 0) root.classList.remove('is-dragover');
  });
  root.addEventListener('drop', (e) => {
    e.preventDefault();
    depth = 0;
    root.classList.remove('is-dragover');
    const file = e.dataTransfer?.files[0];
    if (file) void handleFile(file, ctx);
  });
}

function parts(root: HTMLElement): HTMLElement[] | null {
  const sel = ['.offering__cards .offer-card--upload', '.offering__cards .offer-card--webcam', '.offering__hint', '.offering__back', '.offering__privacy'];
  const out: HTMLElement[] = [];
  for (const s of sel) {
    const el = root.querySelector<HTMLElement>(s);
    if (!el) return null;
    out.push(el);
  }
  return out;
}

const offering = {
  /** Entrance: title letters, cards rise, hint / Back / privacy fade up. Never touches the root's clip-path. */
  async arrive(ep: number, ctx: AppContext): Promise<void> {
    const root = sceneRoot();
    if (!root) return;
    if (!root.querySelector('.offering')) build(root, ctx);
    const title = root.querySelector<HTMLElement>('.offering__title');
    const p = parts(root);
    if (!title || !p) return;
    const t = getStrings();
    root.classList.remove('is-dragover');
    restoreText(title);
    title.textContent = t.offering_title;

    const titleIn = dropLetters(title, { stagger: 30, delay: 0 });
    const ins: Promise<unknown>[] = [titleIn];
    const [up, cam, hint, back, privacy] = p;
    ins.push(enter(up, cardIn, { ease: 'pop', delay: 450 }));
    ins.push(enter(cam, cardIn, { ease: 'pop', delay: 560 }));
    ins.push(enter(hint, fadeUp, { ease: 'gentle', delay: 800 }));
    ins.push(enter(back, fadeUp, { ease: 'gentle', delay: 900 }));
    ins.push(enter(privacy, fadeUp, { ease: 'gentle', delay: 1000 }));
    await Promise.all(ins);
    if (ep !== getEpoch()) return;
  },

  /** T0: elements `outDown` with a 40 ms stagger. To framing: T2 (the chosen card shrinks away). */
  async depart(ep: number, ctx: DepartContext): Promise<void> {
    const root = sceneRoot();
    if (!root) return;
    if (ctx.to === 'framing') {
      const chosen = root.querySelector<HTMLElement>(
        lastOrigin === 'webcam' ? '.offer-card--webcam' : '.offer-card--upload',
      );
      await offeringLandsDepart(ep, root, chosen);
      return;
    }
    const els = Array.from(
      root.querySelectorAll<HTMLElement>('.offering__title, .offer-card, .offering__hint, .offering__back, .offering__privacy'),
    );
    const outs = els.map((el, i) => leave(el, outDown, { ease: 'out', dur: 300, delay: i * 40 }));
    await Promise.all(outs);
    if (ep !== getEpoch()) return;
  },
};

/** Register the offering screen and guard the page against stray file drops on other scenes. */
export function registerOffering(): void {
  registerScreen('offering', offering);
  const stray = (e: DragEvent): void => {
    if (getScene() === 'offering') return;
    if (e.dataTransfer && dragHasFiles(Array.from(e.dataTransfer.types))) e.preventDefault();
  };
  window.addEventListener('dragover', stray);
  window.addEventListener('drop', stray);
}
