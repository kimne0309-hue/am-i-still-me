/** 5 ghost effects (pure pixel functions, v2 dark-preserving). No DOM access. */
import { EFFECT_COUNT } from '../core/replacement';

/** Minimal RGBA image, structurally compatible with `ImageData`. */
export interface PixelImage {
  readonly data: Uint8ClampedArray;
  readonly width: number;
  readonly height: number;
}

/** A seeded random source returning floats in [0, 1). */
export type Rng = () => number;

/** An effect: reads `img`, returns a new image, never mutates its input. */
export type EffectFn = (img: PixelImage, rng: Rng) => PixelImage;

/** Rec. 709 luminance of an RGB triple. */
function lum(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Clamp to 0–255, mapping NaN to 0. */
function clamp255(v: number): number {
  return v > 0 ? (v < 255 ? v : 255) : 0;
}

/** Allocate an output image with the input's alpha copied over. */
function makeOut(img: PixelImage): { data: Uint8ClampedArray; out: PixelImage } {
  const data = new Uint8ClampedArray(img.data.length);
  const out: PixelImage = { data, width: img.width, height: img.height };
  return { data, out };
}

/** Spectral: cold, slightly flattened luminance; darks stay dark. */
export function spectral(img: PixelImage): PixelImage {
  const src = img.data;
  const { data, out } = makeOut(img);
  for (let i = 0; i < src.length; i += 4) {
    const l = lum(src[i], src[i + 1], src[i + 2]);
    const lp = Math.min(255, ((l - 128) * 0.85 + 128) * 1.12 + 6);
    data[i] = clamp255(0.66 * lp);
    data[i + 1] = clamp255(0.93 * lp);
    data[i + 2] = clamp255(0.98 * lp);
    data[i + 3] = src[i + 3];
  }
  return out;
}

/** Glitch: horizontal bands shifted sideways with wraparound plus chromatic split. */
export function glitch(img: PixelImage, rng: Rng): PixelImage {
  const { width: w, height: h } = img;
  const src = img.data;
  const { data, out } = makeOut(img);
  const s = w / 512;
  const split = Math.round(3 * s);
  let y = 0;
  while (y < h) {
    const bandH = Math.max(1, Math.round((4 + rng() * 20) * s));
    let shift = 0;
    if (rng() < 0.32) {
      const mag = Math.round((4 + rng() * 16) * s);
      shift = rng() < 0.5 ? -mag : mag;
    }
    const yEnd = Math.min(h, y + bandH);
    for (let yy = y; yy < yEnd; yy++) {
      const row = yy * w;
      for (let x = 0; x < w; x++) {
        const xr = (((x + shift + split) % w) + w) % w;
        const xg = (((x + shift) % w) + w) % w;
        const xb = (((x + shift - split) % w) + w) % w;
        const o = (row + x) * 4;
        data[o] = clamp255(src[(row + xr) * 4]);
        data[o + 1] = clamp255(src[(row + xg) * 4 + 1] * 0.96);
        data[o + 2] = clamp255(src[(row + xb) * 4 + 2] * 1.1);
        data[o + 3] = src[o + 3];
      }
    }
    y = yEnd;
  }
  return out;
}

/** One separable box blur pass (running sum, clamped edges) from `a` into `b`. */
function boxBlur(a: Float32Array, b: Float32Array, w: number, h: number, r: number): void {
  const n = 2 * r + 1;
  // Horizontal: a -> b
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += a[row + Math.min(w - 1, Math.max(0, k))];
    for (let x = 0; x < w; x++) {
      b[row + x] = sum / n;
      sum += a[row + Math.min(w - 1, x + r + 1)] - a[row + Math.max(0, x - r)];
    }
  }
  // Vertical: b -> a
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += b[Math.min(h - 1, Math.max(0, k)) * w + x];
    for (let y = 0; y < h; y++) {
      a[y * w + x] = sum / n;
      sum += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x];
    }
  }
}

/**
 * Negative Blur: invert, blur twice, then darken and tint.
 * Blur and luminance are both linear, so one blurred luminance plane suffices.
 */
export function negativeBlur(img: PixelImage): PixelImage {
  const { width: w, height: h } = img;
  const src = img.data;
  const { data, out } = makeOut(img);
  const count = w * h;
  const a = new Float32Array(count);
  const b = new Float32Array(count);
  for (let p = 0; p < count; p++) {
    const i = p * 4;
    a[p] = 255 - lum(src[i], src[i + 1], src[i + 2]);
  }
  const r = Math.max(1, Math.round(3 * (w / 512)));
  boxBlur(a, b, w, h, r);
  boxBlur(a, b, w, h, r);
  for (let p = 0; p < count; p++) {
    const l2 = 0.42 * a[p];
    const i = p * 4;
    data[i] = clamp255(0.72 * l2);
    data[i + 1] = clamp255(0.95 * l2);
    data[i + 2] = clamp255(l2 + 8);
    data[i + 3] = src[i + 3];
  }
  return out;
}

/** Period (in rows) of the darkened scanline rows of the Static effect for an image `w` wide. */
export function staticRowStep(w: number): number {
  return Math.max(2, Math.round(3 * (w / 512)));
}

/** Static: luminance-weighted noise with darkened scanline rows. */
export function staticNoise(img: PixelImage, rng: Rng): PixelImage {
  const { width: w, height: h } = img;
  const src = img.data;
  const { data, out } = makeOut(img);
  const rowStep = staticRowStep(w);
  for (let y = 0; y < h; y++) {
    const rowMul = y % rowStep === 0 ? 0.72 : 1;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const r = src[i];
      const g = src[i + 1];
      const b = src[i + 2];
      const l = lum(r, g, b);
      const amp = 44 * ((1 - l / 255) * 0.6 + 0.4);
      const n = (rng() * 2 - 1) * amp;
      data[i] = clamp255((0.8 * r + 0.2 * l + n) * rowMul);
      data[i + 1] = clamp255((0.8 * g + 0.2 * l + n) * rowMul);
      data[i + 2] = clamp255((0.8 * b + 0.2 * l + n) * rowMul);
      data[i + 3] = src[i + 3];
    }
  }
  return out;
}

/** Echo: blend with an offset copy, desaturate, and cool-tint. */
export function echo(img: PixelImage): PixelImage {
  const { width: w, height: h } = img;
  const src = img.data;
  const { data, out } = makeOut(img);
  const s = w / 512;
  const dx = Math.round(6 * s);
  const dy = Math.round(-4 * s);
  for (let y = 0; y < h; y++) {
    const sy = Math.min(h - 1, Math.max(0, y - dy));
    for (let x = 0; x < w; x++) {
      const sx = Math.min(w - 1, Math.max(0, x - dx));
      const i = (y * w + x) * 4;
      const j = (sy * w + sx) * 4;
      const r = 0.6 * src[i] + 0.4 * src[j];
      const g = 0.6 * src[i + 1] + 0.4 * src[j + 1];
      const b = 0.6 * src[i + 2] + 0.4 * src[j + 2];
      const l = lum(r, g, b);
      data[i] = clamp255((r + (l - r) * 0.45) * 0.82);
      data[i + 1] = clamp255((g + (l - g) * 0.45) * 0.96);
      data[i + 2] = clamp255((b + (l - b) * 0.45) * 1.04);
      data[i + 3] = src[i + 3];
    }
  }
  return out;
}

/** The five effects, indexed to match `EFFECT_COUNT` in core/replacement. */
export const EFFECTS: readonly EffectFn[] = [spectral, glitch, negativeBlur, staticNoise, echo];

/** Effect names, same order as `EFFECTS`. */
export const EFFECT_NAMES: readonly string[] = [
  'Spectral',
  'Glitch',
  'Negative Blur',
  'Static',
  'Echo',
];

/** Apply effect `index` (0–4) to `img`, returning a new image. */
export function applyEffect(index: number, img: PixelImage, rng: Rng): PixelImage {
  if (!Number.isInteger(index) || index < 0 || index >= EFFECT_COUNT) {
    throw new RangeError(`applyEffect: invalid effect index ${index}`);
  }
  return EFFECTS[index](img, rng);
}
