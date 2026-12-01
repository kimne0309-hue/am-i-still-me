/**
 * FX layer: one full-screen canvas for particles (spark/dust/smoke) and flying tiles
 * (design.md §8.3, motion.md §6–§7). Driven by the shared Ticker only while something is alive.
 */
import {
  FLY_DURATION_MS,
  PARTICLE_CAP,
  bezierPoint,
  capPush,
  easeInOutCubic,
  flyControlPoint,
  flyPose,
  isDead,
  lerp,
  particleAlpha,
  spawnParticle,
  stepParticle,
  type Particle,
  type ParticleKind,
} from '../core/fx-math';
import { dustXs } from '../core/offering-lands';
import { prefersReducedMotion } from '../motion/animate';
import { subscribe, unsubscribe } from '../motion/ticker';
import { setDustHook } from '../ui/transitions/hooks';

/** Description of one flying tile. Coordinates are CSS px in screen space. */
export interface FlySpec {
  /** Source image (the original portrait / prepared canvas). */
  image: CanvasImageSource;
  /** Source rect of the tile inside `image`. */
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  /** Start centre and square size. */
  x0: number;
  y0: number;
  size0: number;
  /** End centre and square size. */
  x1: number;
  y1: number;
  size1: number;
  /** Flight duration in ms (default 620). */
  duration?: number;
  /** Delay before take-off in ms (Ticker time). */
  delay?: number;
  /** Called once when the tile lands. */
  onLand?: () => void;
}

interface Flyer {
  spec: FlySpec;
  /** Elapsed Ticker time in seconds, including the delay. */
  elapsed: number;
  delay: number;
  duration: number;
  cx: number;
  cy: number;
  resolve: () => void;
}

const sprites = new Map<ParticleKind, HTMLCanvasElement>();
let canvas: HTMLCanvasElement | null = null;
let g: CanvasRenderingContext2D | null = null;
let dpr = 1;
let ghostColor = '#9fe7f5';
let particles: Particle[] = [];
let flyers: Flyer[] = [];
let subscribed = false;

function makeSprite(radius: number, color: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = radius * 2;
  const s = c.getContext('2d');
  if (!s) return c;
  s.fillStyle = color;
  s.fillRect(0, 0, c.width, c.height);
  const mask = s.createRadialGradient(radius, radius, 0, radius, radius, radius);
  mask.addColorStop(0, 'rgba(0,0,0,1)');
  mask.addColorStop(1, 'rgba(0,0,0,0)');
  s.globalCompositeOperation = 'destination-in';
  s.fillStyle = mask;
  s.fillRect(0, 0, c.width, c.height);
  return c;
}

function token(style: CSSStyleDeclaration, name: string, fallback: string): string {
  const v = style.getPropertyValue(name).trim();
  return v || fallback;
}

function resize(): void {
  if (!canvas || !g) return;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function clearCanvas(): void {
  if (!canvas || !g) return;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function idle(): boolean {
  return particles.length === 0 && flyers.length === 0;
}

function ensureRunning(): void {
  if (subscribed) return;
  subscribed = true;
  subscribe(tick);
}

function drawParticle(ctx: CanvasRenderingContext2D, p: Particle): void {
  const sprite = sprites.get(p.kind);
  if (!sprite) return;
  ctx.globalAlpha = Math.max(0, particleAlpha(p));
  ctx.globalCompositeOperation = p.kind === 'smoke' ? 'source-over' : 'lighter';
  ctx.drawImage(sprite, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
}

function drawFlyer(ctx: CanvasRenderingContext2D, f: Flyer): void {
  const { spec } = f;
  const raw = (f.elapsed - f.delay) / f.duration;
  const t = Math.min(1, Math.max(0, raw));
  const e = easeInOutCubic(t);
  const x = bezierPoint(spec.x0, f.cx, spec.x1, e);
  const y = bezierPoint(spec.y0, f.cy, spec.y1, e);
  const pose = flyPose(e, spec.x1 - spec.x0);
  const size = lerp(spec.size0, spec.size1, e) * pose.bulge;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.shadowColor = ghostColor;
  ctx.shadowBlur = pose.glow;
  ctx.translate(x, y);
  ctx.rotate(pose.rotation);
  ctx.drawImage(spec.image, spec.sx, spec.sy, spec.sw, spec.sh, -size / 2, -size / 2, size, size);
  ctx.restore();
}

function tick(dt: number): boolean {
  const ctx = g;
  if (!ctx || !canvas) {
    subscribed = false;
    return false;
  }
  for (const p of particles) stepParticle(p, dt);
  particles = particles.filter((p) => !isDead(p));

  const landed: Flyer[] = [];
  for (const f of flyers) {
    f.elapsed += dt;
    if (f.elapsed >= f.delay + f.duration) landed.push(f);
  }
  if (landed.length > 0) {
    flyers = flyers.filter((f) => !landed.includes(f));
    for (const f of landed) {
      f.spec.onLand?.();
      f.resolve();
    }
  }

  clearCanvas();
  for (const p of particles) drawParticle(ctx, p);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  for (const f of flyers) if (f.elapsed >= f.delay) drawFlyer(ctx, f);

  if (idle()) {
    subscribed = false;
    return false;
  }
  return true;
}

/**
 * Mount the full-screen FX canvas (layer 4, pointer-events none) and register the dust hook.
 * Idempotent.
 */
export function mountFx(parent: HTMLElement = document.body): void {
  if (canvas) return;
  const style = getComputedStyle(document.documentElement);
  ghostColor = token(style, '--ghost', '#9fe7f5');
  const bone = token(style, '--bone', '#e8e4da');
  sprites.set('spark', makeSprite(16, ghostColor));
  sprites.set('dust', makeSprite(12, bone));
  sprites.set('smoke', makeSprite(48, 'rgb(150,160,170)'));

  const c = document.createElement('canvas');
  c.className = 'fx-canvas';
  c.setAttribute('aria-hidden', 'true');
  c.style.cssText =
    'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:var(--z-fx, 4);';
  parent.append(c);
  canvas = c;
  g = c.getContext('2d');
  resize();
  window.addEventListener('resize', resize);
  setDustHook((x, y, width, count) => {
    for (const px of dustXs(x, width, count)) burst('dust', px, y, 0, 1);
  });
}

/**
 * Emit `count` particles of `type`. (x, y) is the spawn centre and `size` the width/height in CSS px
 * of the square spawn area around it (0 = exact point). No-op in reduced motion.
 */
export function burst(type: ParticleKind, x: number, y: number, size: number, count: number): void {
  if (!canvas || prefersReducedMotion() || count <= 0) return;
  const fresh: Particle[] = [];
  for (let i = 0; i < count; i++) fresh.push(spawnParticle(type, x, y, size, Math.random));
  particles = capPush(particles, fresh, PARTICLE_CAP);
  ensureRunning();
}

/**
 * Fly a tile along the arc of motion.md §6. Resolves when it lands (after `onLand`).
 * In reduced motion it lands immediately and draws nothing.
 */
export function fly(spec: FlySpec): Promise<void> {
  if (!canvas || prefersReducedMotion()) {
    spec.onLand?.();
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    const cp = flyControlPoint(spec.x0, spec.y0, spec.x1, spec.y1, Math.random() * 2 - 1);
    flyers.push({
      spec,
      elapsed: 0,
      delay: Math.max(0, spec.delay ?? 0) / 1000,
      duration: Math.max(1, spec.duration ?? FLY_DURATION_MS) / 1000,
      cx: cp.x,
      cy: cp.y,
      resolve,
    });
    ensureRunning();
  });
}

/** Remove every particle and flyer, resolve all pending flyer promises (without `onLand`), and blank the canvas. */
export function clear(): void {
  const pending = flyers;
  particles = [];
  flyers = [];
  if (subscribed) {
    unsubscribe(tick);
    subscribed = false;
  }
  clearCanvas();
  for (const f of pending) f.resolve();
}
