/**
 * Downloadable 1080×1350 PNG certificate (R10, design-system.md "Certificate", design.md §8.5).
 *
 * The portrait is copied with `drawImage` from the live portrait canvases (never `getImageData`).
 * Paper noise is cosmetic: it uses `Math.random`, so the certificate grain differs per download.
 * Letter-spaced labels are always drawn glyph by glyph with manual tracking, which behaves the same in
 * every browser (no reliance on `ctx.letterSpacing`).
 */
import {
  CERT_BORDER_INNER,
  CERT_BORDER_OUTER,
  CERT_FILENAME,
  CERT_HEIGHT,
  CERT_WIDTH,
  certificateLayout,
  certificateLines,
  type CertBlock,
} from '../core/certificate-layout';
import { getEnding, type Answer1, type Answer2 } from '../core/endings';
import { getStrings, type Strings } from '../core/i18n';
import { showToast } from '../motion/micro';

/** Everything the certificate needs. */
export interface CertificateInput {
  readonly answer1: Answer1;
  readonly answer2: Answer2;
  /** N of the N×N grid. */
  readonly gridSize: number;
  /** Live canvas of the ghost portrait (A), or null when unavailable. */
  readonly portraitA: CanvasImageSource | null;
  /** Live canvas of the reassembled portrait (B), or null when unavailable. */
  readonly portraitB: CanvasImageSource | null;
  /** Date shown on the certificate. Defaults to now. */
  readonly date?: Date;
  /** Locale for the date and strings. Defaults to 'en'. */
  readonly locale?: string;
}

interface Palette {
  readonly void: string;
  readonly bone: string;
  readonly ash: string;
  readonly ghost: string;
  readonly mist2: string;
  readonly woundLit: string;
}

function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const get = (name: string, fallback: string): string => css.getPropertyValue(name).trim() || fallback;
  return {
    void: get('--void', '#07070b'),
    bone: get('--bone', '#e8e4da'),
    ash: get('--ash', '#a7a397'),
    ghost: get('--ghost', '#9fe7f5'),
    mist2: get('--mist-2', '#2b2d3c'),
    woundLit: get('--wound-lit', '#c24a5a'),
  };
}

const DISPLAY = '"Cormorant Garamond", Georgia, serif';
const UI = 'Inter, system-ui, sans-serif';

/** Wait until the fonts the certificate uses are ready. Failures are ignored (system fallbacks draw instead). */
async function ensureFonts(): Promise<void> {
  try {
    await Promise.all([
      document.fonts.load(`300 40px ${DISPLAY}`),
      document.fonts.load(`italic 300 40px ${DISPLAY}`),
      document.fonts.load(`500 20px ${UI}`),
    ]);
    await document.fonts.ready;
  } catch {
    /* fall back to whatever is installed */
  }
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is unavailable');
  return ctx;
}

/** Draw dark paper: flat void, a tiled noise grain and a radial vignette. */
function drawPaper(ctx: CanvasRenderingContext2D, p: Palette): void {
  ctx.fillStyle = p.void;
  ctx.fillRect(0, 0, CERT_WIDTH, CERT_HEIGHT);

  const tile = makeCanvas(128, 128);
  const tctx = context2d(tile);
  const img = tctx.createImageData(128, 128);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 150 + Math.floor(Math.random() * 90);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v + 6;
    img.data[i + 3] = Math.floor(Math.random() * 26);
  }
  tctx.putImageData(img, 0, 0);
  const pattern = ctx.createPattern(tile, 'repeat');
  if (pattern) {
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, CERT_WIDTH, CERT_HEIGHT);
  }
  tile.width = 0;
  tile.height = 0;

  const vg = ctx.createRadialGradient(
    CERT_WIDTH / 2,
    CERT_HEIGHT / 2,
    CERT_HEIGHT * 0.28,
    CERT_WIDTH / 2,
    CERT_HEIGHT / 2,
    CERT_HEIGHT * 0.78,
  );
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.6)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, CERT_WIDTH, CERT_HEIGHT);
}

/** Thin double border in bone at 60%. */
function drawBorder(ctx: CanvasRenderingContext2D, p: Palette): void {
  ctx.save();
  ctx.globalAlpha = 0.6;
  ctx.strokeStyle = p.bone;
  ctx.lineWidth = 2;
  const o = CERT_BORDER_OUTER;
  ctx.strokeRect(o, o, CERT_WIDTH - o * 2, CERT_HEIGHT - o * 2);
  ctx.lineWidth = 1;
  const i = CERT_BORDER_INNER;
  ctx.strokeRect(i, i, CERT_WIDTH - i * 2, CERT_HEIGHT - i * 2);
  ctx.restore();
}

/** Width of `text` drawn glyph by glyph with `tracking` px between glyphs. */
function trackedWidth(ctx: CanvasRenderingContext2D, text: string, tracking: number): number {
  const glyphs = Array.from(text);
  let w = 0;
  for (const g of glyphs) w += ctx.measureText(g).width;
  return w + tracking * Math.max(0, glyphs.length - 1);
}

/**
 * Draw `text` centered in `block` at its vertical middle, shrinking the font size until it fits the block width.
 * `tracking` is in em of the final font size.
 */
function drawCentered(
  ctx: CanvasRenderingContext2D,
  text: string,
  block: CertBlock,
  fontOf: (px: number) => string,
  size: number,
  trackingEm: number,
  color: string,
): void {
  let px = size;
  ctx.font = fontOf(px);
  while (px > 12 && trackedWidth(ctx, text, trackingEm * px) > block.w) {
    px -= 1;
    ctx.font = fontOf(px);
  }
  const tracking = trackingEm * px;
  const total = trackedWidth(ctx, text, tracking);
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let x = block.x + (block.w - total) / 2;
  const y = block.y + block.h / 2;
  for (const g of Array.from(text)) {
    ctx.fillText(g, x, y);
    x += ctx.measureText(g).width + tracking;
  }
}

/** Fog-like empty frame, used for the "Neither" answer. */
function drawEmptyFrame(ctx: CanvasRenderingContext2D, b: CertBlock, p: Palette): void {
  ctx.fillStyle = '#0a0b10';
  ctx.fillRect(b.x, b.y, b.w, b.h);
  const g = ctx.createRadialGradient(b.x + b.w * 0.5, b.y + b.h * 0.82, 20, b.x + b.w * 0.5, b.y + b.h * 0.7, b.w * 0.7);
  g.addColorStop(0, 'rgba(150,176,184,0.30)');
  g.addColorStop(0.55, 'rgba(150,176,184,0.10)');
  g.addColorStop(1, 'rgba(150,176,184,0)');
  ctx.fillStyle = g;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.save();
  ctx.strokeStyle = p.ghost;
  ctx.globalAlpha = 0.25;
  ctx.setLineDash([10, 10]);
  ctx.lineWidth = 2;
  ctx.strokeRect(b.x + 24, b.y + 24, b.w - 48, b.h - 48);
  ctx.restore();
}

/**
 * Draw the portrait area. Ghost: A. Reassembled: B. Both: A with B overlaid at 50% (same as the verdict screen).
 * Neither: an empty fog frame.
 */
function drawPortrait(ctx: CanvasRenderingContext2D, b: CertBlock, input: CertificateInput, p: Palette): void {
  const draw = (src: CanvasImageSource | null, alpha: number): boolean => {
    if (!src) return false;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(src, b.x, b.y, b.w, b.h);
    ctx.restore();
    return true;
  };
  let drawn = false;
  switch (input.answer2) {
    case 'ghost':
      drawn = draw(input.portraitA, 1);
      break;
    case 'reassembled':
      drawn = draw(input.portraitB, 1);
      break;
    case 'both': {
      const a = draw(input.portraitA, 1);
      const bb = draw(input.portraitB, a ? 0.5 : 1);
      drawn = a || bb;
      break;
    }
    case 'neither':
      drawn = false;
      break;
  }
  if (!drawn) drawEmptyFrame(ctx, b, p);
  ctx.save();
  ctx.strokeStyle = p.mist2;
  ctx.lineWidth = 2;
  ctx.strokeRect(b.x - 6, b.y - 6, b.w + 12, b.h + 12);
  ctx.strokeStyle = p.bone;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 1;
  ctx.strokeRect(b.x - 1, b.y - 1, b.w + 2, b.h + 2);
  ctx.restore();
}

/**
 * Render the certificate at exactly 1080×1350. Waits for the fonts first.
 * The caller owns the returned canvas and should set it to 0×0 when done.
 */
export async function renderCertificate(input: CertificateInput): Promise<HTMLCanvasElement> {
  await ensureFonts();
  const locale = input.locale ?? 'en';
  const strings: Strings = getStrings(locale);
  const ending = getEnding(input.answer1, input.answer2);
  const dateText = new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(input.date ?? new Date());
  const lines = certificateLines(strings, input.answer1, input.answer2, input.gridSize, ending.title, dateText);
  const p = readPalette();

  const canvas = makeCanvas(CERT_WIDTH, CERT_HEIGHT);
  const ctx = context2d(canvas);
  drawPaper(ctx, p);
  drawBorder(ctx, p);

  const blocks = certificateLayout();
  const at = (id: CertBlock['id']): CertBlock => {
    const b = blocks.find((x) => x.id === id);
    if (!b) throw new Error(`Missing certificate block ${id}`);
    return b;
  };

  const label = (px: number): string => `500 ${px}px ${UI}`;
  drawCentered(ctx, lines.heading, at('heading'), label, 26, 0.34, p.bone);
  drawPortrait(ctx, at('portrait'), input, p);
  drawCentered(ctx, lines.remaining, at('remaining'), (px) => `300 ${px}px ${DISPLAY}`, 28, 0.04, p.ash);
  drawCentered(ctx, lines.answers, at('answers'), label, 17, 0.2, p.bone);
  drawCentered(
    ctx,
    lines.title,
    at('title'),
    (px) => `italic 300 ${px}px ${DISPLAY}`,
    56,
    0.01,
    ending.isWound ? p.woundLit : p.bone,
  );
  drawCentered(ctx, lines.date, at('date'), (px) => `300 ${px}px ${DISPLAY}`, 26, 0.04, p.ash);
  drawCentered(ctx, lines.footer, at('footer'), label, 15, 0.26, p.ash);
  return canvas;
}

/**
 * Render the certificate and download it as `am-i-still-me-certificate.png`.
 * If the blob cannot be made, or the anchor download is unsupported or throws, the image opens in a new tab
 * together with the "Long-press to save." toast. The canvas is disposed and the object URL revoked afterwards.
 */
export async function downloadCertificate(input: CertificateInput): Promise<void> {
  const strings = getStrings(input.locale ?? 'en');
  const canvas = await renderCertificate(input);
  try {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) {
      showToast(strings.error_ritual);
      return;
    }
    const url = URL.createObjectURL(blob);
    let downloaded = false;
    try {
      const a = document.createElement('a');
      if ('download' in a) {
        a.href = url;
        a.download = CERT_FILENAME;
        a.rel = 'noopener';
        a.style.display = 'none';
        document.body.append(a);
        a.click();
        a.remove();
        downloaded = true;
      }
    } catch {
      downloaded = false;
    }
    if (!downloaded) {
      window.open(url, '_blank');
      showToast(strings.error_download);
    }
    window.setTimeout(() => URL.revokeObjectURL(url), downloaded ? 4000 : 60000);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
