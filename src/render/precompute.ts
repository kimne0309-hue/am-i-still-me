/**
 * Precompute (R4.4, design.md §5, tech.md performance budget).
 *
 * Draws the final portrait once, reads its pixels back ONCE, builds the run, computes the
 * five ghost effect images, the glow tile and the (cached) overlay. Never touches pixels again
 * during the ritual.
 *
 * Chunking: the main thread yields (one animation frame, or 60 ms when frames are paused)
 * between units of work and whenever a frame budget of {@link FRAME_BUDGET_MS} is used up.
 * - Spectral and Static are per-pixel (Static's row pattern is period-aligned), so they run in
 *   128-row bands. Banded output is identical to a whole pass.
 * - Glitch, Negative Blur and Echo need neighbours or a continuous band sequence, so each is a
 *   single unit followed by a yield.
 */
import { coverDrawArgs, ensureValidCrop, finalPortraitSide, type SourceSquare } from '../core/crop';
import {
  GLOW_EDGE_ALPHA,
  GLOW_FILL_ALPHA,
  GLOW_INSET,
  GLOW_SIDE,
  OVERLAY_SIDE,
  SCANLINE_ALPHA,
  SCANLINE_HEIGHT,
  VIGNETTE_ALPHA,
  VIGNETTE_INNER,
  VIGNETTE_OUTER,
  buildRun,
  effectSeed,
  parseHexColor,
  planChunks,
  scanlineYs,
} from '../core/precompute-plan';
import { EFFECT_COUNT } from '../core/replacement';
import { makeRunSeed, mulberry32 } from '../core/rng';
import { sessionReducer, type SessionData } from '../core/state';
import { EFFECTS, staticRowStep, type PixelImage } from './effects';
import { disposeCanvas } from './image';

/** Everything PortraitView needs to draw the ritual without computing pixels again. */
export interface PreparedRun {
  /** Side of the final portrait in px (512–1024). */
  readonly side: number;
  /** The original portrait. */
  readonly original: HTMLCanvasElement;
  /** RGBA pixels of the original, read back once. */
  readonly pixels: Uint8ClampedArray;
  /** One canvas per ghost effect (index = effect index), same size as `original`. */
  readonly effects: readonly HTMLCanvasElement[];
  /** 256² glow tile for ghost tiles. */
  readonly glowTile: HTMLCanvasElement;
  /** Shared 1024² scanline + vignette overlay (cached across runs, not disposed with a run). */
  readonly overlay: HTMLCanvasElement;
  /** Session with the run's order, effects and reassembly map. */
  readonly session: SessionData;
}

/** Input for {@link precompute}. */
export interface PrecomputeInput {
  /** The source image canvas. */
  readonly source: HTMLCanvasElement;
  /** The crop chosen on the framing screen (source pixels). */
  readonly crop: SourceSquare | null;
  /** Grid size N (4, 6 or 8). */
  readonly gridSize: number;
  /** Base seed of the run. */
  readonly baseSeed: number;
  /** Current session (the new one is returned in the result). */
  readonly session: SessionData;
}

/** Rows per band for per-pixel effects. */
const BAND_ROWS = 128;
/** Work time after which the loop yields to the browser. */
const FRAME_BUDGET_MS = 12;
/** Longest wait for an animation frame (frames pause in hidden tabs). */
const FRAME_FALLBACK_MS = 60;

let overlayCache: HTMLCanvasElement | null = null;

/** Resolve on the next animation frame, or after a short timeout when frames are paused. */
function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (): void => {
      if (done) return;
      done = true;
      resolve();
    };
    requestAnimationFrame(finish);
    setTimeout(finish, FRAME_FALLBACK_MS);
  });
}

/** Create a canvas with a 2D context, or throw (allocation failure surfaces as PREPARE_ERROR). */
function makeCanvas(
  w: number,
  h: number,
  made: HTMLCanvasElement[],
  opts?: CanvasRenderingContext2DSettings,
): { canvas: HTMLCanvasElement; g: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  made.push(canvas);
  const g = canvas.getContext('2d', opts);
  if (!g || canvas.width !== w || canvas.height !== h) throw new Error('canvas unavailable');
  return { canvas, g };
}

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** Draw the 256² glow tile: faint fill plus 16 px inset cyan edge gradients (30% → 0). */
function drawGlowTile(g: CanvasRenderingContext2D): void {
  const [r, gr, b] = parseHexColor(token('--ghost'), [159, 231, 245]);
  const rgba = (a: number): string => `rgba(${r},${gr},${b},${a})`;
  const S = GLOW_SIDE;
  const I = GLOW_INSET;
  g.fillStyle = rgba(GLOW_FILL_ALPHA);
  g.fillRect(0, 0, S, S);
  const edge = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number): void => {
    const grad = g.createLinearGradient(x0, y0, x1, y1);
    grad.addColorStop(0, rgba(GLOW_EDGE_ALPHA));
    grad.addColorStop(1, rgba(0));
    g.fillStyle = grad;
    g.fillRect(rx, ry, rw, rh);
  };
  edge(0, 0, 0, I, 0, 0, S, I); // top
  edge(0, S, 0, S - I, 0, S - I, S, I); // bottom
  edge(0, 0, I, 0, 0, 0, I, S); // left
  edge(S, 0, S - I, 0, S - I, 0, I, S); // right
}

/** The shared overlay: scanlines every 4 px (11% black) plus a radial vignette. Built once. */
function getOverlay(): HTMLCanvasElement {
  if (overlayCache && overlayCache.width === OVERLAY_SIDE) return overlayCache;
  const made: HTMLCanvasElement[] = [];
  try {
    const { canvas, g } = makeCanvas(OVERLAY_SIDE, OVERLAY_SIDE, made);
    g.fillStyle = `rgba(0,0,0,${SCANLINE_ALPHA})`;
    for (const y of scanlineYs(OVERLAY_SIDE)) g.fillRect(0, y, OVERLAY_SIDE, SCANLINE_HEIGHT);
    const c = OVERLAY_SIDE / 2;
    const grad = g.createRadialGradient(c, c, VIGNETTE_INNER, c, c, VIGNETTE_OUTER);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${VIGNETTE_ALPHA})`);
    g.fillStyle = grad;
    g.fillRect(0, 0, OVERLAY_SIDE, OVERLAY_SIDE);
    overlayCache = canvas;
    return canvas;
  } catch (e) {
    made.forEach(disposeCanvas);
    throw e;
  }
}

/** Free a run's canvases (set to 0×0). The shared overlay is kept. */
export function disposeRun(run: PreparedRun): void {
  disposeCanvas(run.original);
  run.effects.forEach(disposeCanvas);
  disposeCanvas(run.glowTile);
}

/**
 * Prepare a run. Resolves with the run, or with null when `isCurrent()` turned false
 * (restart, leave): everything created so far is disposed. Rejects on any real failure
 * (canvas allocation, getImageData…), also after disposing partial canvases.
 * Image data is never stored or logged.
 */
export async function precompute(input: PrecomputeInput, isCurrent: () => boolean): Promise<PreparedRun | null> {
  const made: HTMLCanvasElement[] = [];
  const abort = (): null => {
    made.forEach(disposeCanvas);
    return null;
  };
  try {
    const { source, gridSize, baseSeed } = input;
    const crop = ensureValidCrop(input.crop, source.width, source.height);
    const side = finalPortraitSide(crop.sSize);

    // 1. Final portrait, one readback.
    const orig = makeCanvas(side, side, made, { willReadFrequently: true });
    orig.g.fillStyle = token('--void') || '#07070b';
    orig.g.fillRect(0, 0, side, side);
    orig.g.imageSmoothingQuality = 'high';
    const d = coverDrawArgs(crop, side);
    orig.g.drawImage(source, d.sx, d.sy, d.sw, d.sh, d.dx, d.dy, d.dw, d.dh);
    const base = orig.g.getImageData(0, 0, side, side);
    const full: PixelImage = { data: base.data, width: side, height: side };

    // 2. The run.
    const plan = buildRun(baseSeed, gridSize);
    const session = sessionReducer(input.session, {
      type: 'INIT',
      seed: plan.seed,
      gridSize: plan.gridSize,
      replacementOrder: plan.replacementOrder,
      effectByPiece: plan.effectByPiece,
      map: plan.map,
      inverseMap: plan.inverseMap,
    });
    const runSeed = makeRunSeed(baseSeed, gridSize);

    // 3. Effect images, chunked.
    await nextFrame();
    if (!isCurrent()) return abort();
    const effects: HTMLCanvasElement[] = [];
    let sliceStart = performance.now();
    const maybeYield = async (): Promise<boolean> => {
      if (performance.now() - sliceStart < FRAME_BUDGET_MS) return true;
      await nextFrame();
      sliceStart = performance.now();
      return isCurrent();
    };
    for (let i = 0; i < EFFECT_COUNT; i++) {
      const { canvas, g } = makeCanvas(side, side, made);
      effects.push(canvas);
      const rng = mulberry32(effectSeed(runSeed, i));
      const banded = i === 0 || i === 3; // spectral, static
      if (banded) {
        const align = i === 3 ? staticRowStep(side) : 1;
        for (const band of planChunks(side, BAND_ROWS, align)) {
          const rows = band.y1 - band.y0;
          const sub: PixelImage = {
            data: full.data.subarray(band.y0 * side * 4, band.y1 * side * 4),
            width: side,
            height: rows,
          };
          const out = EFFECTS[i](sub, rng);
          const id = g.createImageData(side, rows);
          id.data.set(out.data);
          g.putImageData(id, 0, band.y0);
          if (!(await maybeYield())) return abort();
        }
      } else {
        const out = EFFECTS[i](full, rng);
        const id = g.createImageData(side, side);
        id.data.set(out.data);
        g.putImageData(id, 0, 0);
        await nextFrame();
        sliceStart = performance.now();
        if (!isCurrent()) return abort();
      }
    }

    // 4. Glow tile and overlay.
    const glow = makeCanvas(GLOW_SIDE, GLOW_SIDE, made);
    drawGlowTile(glow.g);
    const overlay = getOverlay();

    if (!isCurrent()) return abort();
    return {
      side,
      original: orig.canvas,
      pixels: base.data,
      effects,
      glowTile: glow.canvas,
      overlay,
      session,
    };
  } catch (e) {
    made.forEach(disposeCanvas);
    throw e;
  }
}
