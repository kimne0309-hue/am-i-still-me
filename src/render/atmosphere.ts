/**
 * Atmosphere: fog (z 0), vignette (z 2), candle glow (z 5), grain (z 9).
 * Everything per-frame runs on the shared Ticker. Pauses when the tab is
 * hidden and is static (fog) or hidden (candle, grain jitter) in reduced motion.
 */
import { FOG_MAX_ALPHA, fogAlpha, fogDensity, makeLattice } from '../core/fog-noise';
import { prefersReducedMotion } from '../motion/animate';
import { PRESETS, Spring } from '../motion/spring';
import { subscribe, unsubscribe, type TickFn } from '../motion/ticker';

const FOG_W = 160;
const FOG_H = 90;
const FOG_STEP = 1 / 20;
const GRAIN_SIZE = 128;
const CANDLE_SIZE = 620;
const FOG_RGB = [150, 176, 184] as const;

/** Handle returned by {@link mountAtmosphere}. */
export interface Atmosphere {
  /** Remove all layers, listeners and ticker subscriptions; free canvases. */
  destroy(): void;
}

function makeLayer(className: string): HTMLDivElement {
  const el = document.createElement('div');
  el.className = className;
  el.setAttribute('aria-hidden', 'true');
  return el;
}

/** Build the 128² grain tile once and return it as a data URL ('' on failure). */
function makeGrainUrl(): string {
  const c = document.createElement('canvas');
  c.width = GRAIN_SIZE;
  c.height = GRAIN_SIZE;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  const img = ctx.createImageData(GRAIN_SIZE, GRAIN_SIZE);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255;
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const url = c.toDataURL('image/png');
  c.width = 0;
  c.height = 0;
  return url;
}

/**
 * Mount the background atmosphere layers into `root` (appended once).
 * Call once at startup; call `destroy()` to tear down.
 */
export function mountAtmosphere(root: HTMLElement): Atmosphere {
  const reduced = prefersReducedMotion();

  // ── Fog ────────────────────────────────────────────────────────
  const fogCanvas = document.createElement('canvas');
  fogCanvas.className = 'atmo-fog';
  fogCanvas.width = FOG_W;
  fogCanvas.height = FOG_H;
  fogCanvas.setAttribute('aria-hidden', 'true');
  const fogCtx = fogCanvas.getContext('2d');
  const fogImage = fogCtx ? fogCtx.createImageData(FOG_W, FOG_H) : null;
  const lattice = makeLattice(1337);
  let fogTime = 0;
  let fogAcc = 0;

  const drawFog = (t: number): void => {
    if (!fogCtx || !fogImage) return;
    const data = fogImage.data;
    let i = 0;
    for (let y = 0; y < FOG_H; y++) {
      for (let x = 0; x < FOG_W; x++) {
        const a = fogAlpha(fogDensity(lattice, x, y, t), y, FOG_H);
        data[i] = FOG_RGB[0];
        data[i + 1] = FOG_RGB[1];
        data[i + 2] = FOG_RGB[2];
        data[i + 3] = Math.min(FOG_MAX_ALPHA, a);
        i += 4;
      }
    }
    fogCtx.putImageData(fogImage, 0, 0);
  };

  const fogTick: TickFn = (dt) => {
    fogTime += dt;
    fogAcc += dt;
    if (fogAcc < FOG_STEP) return;
    fogAcc = 0;
    drawFog(fogTime);
  };

  // ── Vignette ───────────────────────────────────────────────────
  const vignette = makeLayer('atmo-vignette');

  // ── Candle ─────────────────────────────────────────────────────
  const candle = makeLayer('atmo-candle');
  const sx = new Spring(0, PRESETS.follow);
  const sy = new Spring(0, PRESETS.follow);
  let candleTime = 0;
  let candleActive = false; // a mouse/pen pointer has been seen
  let candleSubscribed = false;

  const candleTick: TickFn = (dt) => {
    candleTime += dt;
    sx.step(dt);
    sy.step(dt);
    const t = candleTime;
    const flicker = 1 + 0.035 * Math.sin(13.1 * t) + 0.02 * Math.sin(29.7 * t + 1.3);
    candle.style.transform = `translate3d(${sx.x - CANDLE_SIZE / 2}px, ${
      sy.x - CANDLE_SIZE / 2
    }px, 0) scale(${flicker})`;
  };

  const startCandle = (): void => {
    if (candleSubscribed || !candleActive || reduced || document.hidden) return;
    candleSubscribed = true;
    subscribe(candleTick);
  };
  const stopCandle = (): void => {
    if (!candleSubscribed) return;
    candleSubscribed = false;
    unsubscribe(candleTick);
  };

  const onPointerMove = (e: PointerEvent): void => {
    if (reduced || e.pointerType === 'touch') return;
    if (!candleActive) {
      candleActive = true;
      sx.set(e.clientX);
      sy.set(e.clientY);
      candle.classList.add('atmo-candle--on');
    } else {
      sx.to(e.clientX, PRESETS.follow);
      sy.to(e.clientY, PRESETS.follow);
    }
    startCandle();
  };

  const onPointerDown = (e: PointerEvent): void => {
    if (reduced || e.pointerType !== 'touch') return;
    const tap = makeLayer('atmo-candle atmo-candle--tap atmo-candle--on');
    tap.style.transform = `translate3d(${e.clientX - CANDLE_SIZE / 2}px, ${
      e.clientY - CANDLE_SIZE / 2
    }px, 0)`;
    root.appendChild(tap);
    const a = tap.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 700,
      easing: 'ease-out',
      fill: 'forwards',
    });
    const remove = (): void => tap.remove();
    a.onfinish = remove;
    a.oncancel = remove;
  };

  // ── Grain ──────────────────────────────────────────────────────
  const grain = makeLayer('atmo-grain');
  const grainUrl = makeGrainUrl();
  if (grainUrl) grain.style.backgroundImage = `url("${grainUrl}")`;
  if (!reduced) grain.classList.add('atmo-grain--animated');

  // ── Mount ──────────────────────────────────────────────────────
  root.append(fogCanvas, vignette, candle, grain);

  // ── Visibility / lifecycle ─────────────────────────────────────
  let fogSubscribed = false;
  const startFog = (): void => {
    if (fogSubscribed || reduced || document.hidden) return;
    fogSubscribed = true;
    subscribe(fogTick);
  };
  const stopFog = (): void => {
    if (!fogSubscribed) return;
    fogSubscribed = false;
    unsubscribe(fogTick);
  };

  const onVisibility = (): void => {
    if (document.hidden) {
      stopFog();
      stopCandle();
      grain.classList.add('atmo-grain--paused');
    } else {
      grain.classList.remove('atmo-grain--paused');
      startFog();
      startCandle();
    }
  };

  drawFog(0);
  startFog();
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerdown', onPointerDown, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);
  if (document.hidden) onVisibility();

  return {
    destroy(): void {
      stopFog();
      stopCandle();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('visibilitychange', onVisibility);
      fogCanvas.width = 0;
      fogCanvas.height = 0;
      root.querySelectorAll('.atmo-candle--tap').forEach((n) => n.remove());
      fogCanvas.remove();
      vignette.remove();
      candle.remove();
      grain.remove();
    },
  };
}
