/**
 * PortraitView (design.md §8.2): tile renderer with per-tile springs.
 *
 * Draws onto a portrait canvas (1024 space) from a PreparedRun: original tiles are cut from the
 * original canvas, ghost tiles from the effect canvas assigned to their piece (same rect, so no
 * seams). Redraws only while something moves; the single Ticker subscription ends when all rests.
 * Never touches pixels (no getImageData); only drawImage from the precomputed canvases.
 */
import { pieceCoord, pieceRect, type Rect } from '../core/grid';
import {
  FLASH_DURATION,
  TILE_PROP_NAMES,
  REST_VALUES,
  drawOrder,
  flashAlpha,
  gridLinePositions,
  isAtRest,
  outlineRect,
  safeScale,
  tileCenterToScreen,
  type TilePropName,
  type TileValues,
} from '../core/portrait-tiles';
import { prefersReducedMotion } from '../motion/animate';
import { PRESETS, Prop, Spring, type SpringParams } from '../motion/spring';
import { subscribe, unsubscribe, type TickFn } from '../motion/ticker';
import type { PreparedRun } from './precompute';

/** Which image a tile shows. */
export type TileFace = 'original' | 'ghost' | 'empty';

/** The animated props of one tile. */
export type TileProps = Record<TilePropName, Prop>;

/** One cell of the portrait. */
export interface Tile {
  /** Slot rect in canvas space (integer edges). */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly row: number;
  readonly col: number;
  /** Piece shown in this slot (identity for A, `session.map[slot]` for B). */
  readonly piece: number;
  /** Current face. */
  face: TileFace;
  /** Ghost effect index of the piece. */
  readonly effect: number;
  /** Draw order; z > 0 is lifted (shadow, drawn last). */
  z: number;
  /** Animated props. */
  readonly props: TileProps;
}

/** Options for {@link createPortraitView}. */
export interface PortraitViewOptions {
  /** slot → piece mapping (default identity). */
  readonly mapping?: readonly number[];
  /** Face every tile starts with (default 'original'). */
  readonly initialFace?: TileFace;
}

/** Shadow of lifted tiles (M13). */
const SHADOW_BLUR = 36;
const SHADOW_Y = 14;
const BACKGROUND = '#0a0b10';
const GHOST_RGB = '159,231,245';
const BONE_RGB = '232,228,218';
const PREVIEW_LINE_WIDTH = 1.5;
const FLASH_LINE_WIDTH = 3;
const FLASH_GLOW = 18;
const OUTLINE_INSET = 3;

/** The view's public surface. */
export interface PortraitView {
  /** Tiles in slot order. */
  readonly tiles: readonly Tile[];
  /** Grid size N. */
  readonly gridSize: number;
  /** Tile `i` (slot index). */
  getTile(i: number): Tile;
  /** Set the face of tile `i` and redraw. */
  setFace(i: number, face: TileFace): void;
  /** Set the z of tile `i` and redraw. */
  setZ(i: number, z: number): void;
  /** Move a prop of tile `i` to `target` (snaps in reduced motion). */
  move(i: number, name: TilePropName, target: number, preset?: SpringParams, vel?: number): void;
  /** Add a velocity impulse to a prop of tile `i` (ignored in reduced motion). */
  kick(i: number, name: TilePropName, vel: number, preset?: SpringParams): void;
  /** Set a prop of tile `i` instantly. */
  setProp(i: number, name: TilePropName, value: number): void;
  /** Kick a prop on every tile; `vel` may depend on the tile. */
  kickAll(name: TilePropName, vel: number | ((tile: Tile, i: number) => number), preset?: SpringParams): void;
  /** Animate the preview grid alpha. */
  setGridAlpha(target: number, preset?: SpringParams): void;
  /** Crack flash: lines at 3 px with glow, alpha 1 → 0 over 560 ms. No-op in reduced motion. */
  flashGrid(): void;
  /** Impulse on the frame wrapper's CSS scale (negative squeezes, then springs back). No-op in reduced motion. */
  wobble(kick: number): void;
  /** Request a redraw (subscribes to the Ticker if it is not running). */
  invalidate(): void;
  /** Client coordinates of the current center of tile `i`. */
  tileScreen(i: number): { x: number; y: number };
  /** Rebuild the tiles for a grid size (and optional slot→piece mapping). */
  setGridSize(n: number, mapping?: readonly number[], face?: TileFace): void;
  /** Stop drawing and unsubscribe. Does not dispose the PreparedRun canvases. */
  destroy(): void;
}

function identityMapping(n: number): number[] {
  return Array.from({ length: n }, (_, i) => i);
}

function makeProps(): TileProps {
  const make = (name: TilePropName): Prop => new Prop(REST_VALUES[name], PRESETS.snappy);
  return {
    ox: make('ox'),
    oy: make('oy'),
    rot: make('rot'),
    sc: make('sc'),
    sy: make('sy'),
    flip: make('flip'),
    alpha: make('alpha'),
  };
}

function valuesOf(props: TileProps): TileValues {
  return {
    ox: props.ox.value,
    oy: props.oy.value,
    rot: props.rot.value,
    sc: props.sc.value,
    sy: props.sy.value,
    flip: props.flip.value,
    alpha: props.alpha.value,
  };
}

/**
 * Create a PortraitView drawing onto `canvas`, scaling the frame `wrapper` for wobble.
 * Draws once so the tiled original (or the chosen initial face) is visible immediately.
 */
export function createPortraitView(
  canvas: HTMLCanvasElement,
  wrapper: HTMLElement,
  run: PreparedRun,
  options: PortraitViewOptions = {},
): PortraitView {
  const g = canvas.getContext('2d');
  if (!g) throw new Error('2d context unavailable');
  const ctx: CanvasRenderingContext2D = g;

  let N = run.session.gridSize;
  let tiles: Tile[] = [];
  const gridAlpha = new Spring(0, PRESETS.pop);
  const wob = new Spring(0, PRESETS.jelly);
  let flashT = -1; // < 0: no flash
  let dirty = true;
  let subscribed = false;
  let destroyed = false;
  let order: number[] = [];
  let orderDirty = true;

  function build(n: number, mapping: readonly number[] | undefined, face: TileFace): void {
    N = n;
    const map = mapping ?? identityMapping(n * n);
    const next: Tile[] = [];
    for (let i = 0; i < n * n; i++) {
      const { row, col } = pieceCoord(n, i);
      const r: Rect = pieceRect(n, canvas.width, row, col);
      const piece = map[i] ?? i;
      next.push({
        x: r.x,
        y: r.y,
        w: r.w,
        h: r.h,
        row,
        col,
        piece,
        face,
        effect: run.session.effectByPiece[piece] ?? 0,
        z: 0,
        props: makeProps(),
      });
    }
    tiles = next;
    orderDirty = true;
  }

  /** Source rect of a piece in the run's own pixel space. */
  function sourceRect(piece: number): Rect {
    const { row, col } = pieceCoord(N, piece);
    return pieceRect(N, run.side, row, col);
  }

  function usable(c: HTMLCanvasElement): boolean {
    return c.width > 0 && c.height > 0;
  }

  function drawFace(t: Tile, dx: number, dy: number, dw: number, dh: number): void {
    if (t.face === 'empty') return;
    const src = t.face === 'ghost' ? (run.effects[t.effect] ?? run.original) : run.original;
    if (!usable(src)) return;
    const s = sourceRect(t.piece);
    ctx.drawImage(src, s.x, s.y, s.w, s.h, dx, dy, dw, dh);
    if (t.face === 'ghost' && usable(run.glowTile)) {
      ctx.drawImage(run.glowTile, 0, 0, run.glowTile.width, run.glowTile.height, dx, dy, dw, dh);
    }
  }

  function drawTile(t: Tile): void {
    const v = valuesOf(t.props);
    if (isAtRest(v, t.z)) {
      drawFace(t, t.x, t.y, t.w, t.h);
      return;
    }
    if (t.face === 'empty') return;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, v.alpha));
    if (t.z > 0) {
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = SHADOW_BLUR;
      ctx.shadowOffsetY = SHADOW_Y;
    }
    ctx.translate(t.x + t.w / 2 + v.ox, t.y + t.h / 2 + v.oy);
    ctx.rotate(v.rot);
    ctx.scale(safeScale(v.sc * v.flip), safeScale(v.sc * v.sy));
    drawFace(t, -t.w / 2, -t.h / 2, t.w, t.h);
    ctx.restore();
  }

  function drawGrid(): void {
    const side = canvas.width;
    const lines = gridLinePositions(N, side);
    const stroke = (alpha: number, width: number, glow: number): void => {
      ctx.save();
      ctx.strokeStyle = `rgba(${GHOST_RGB},${alpha})`;
      ctx.lineWidth = width;
      if (glow > 0) {
        ctx.shadowColor = `rgba(${GHOST_RGB},${alpha})`;
        ctx.shadowBlur = glow;
      }
      ctx.beginPath();
      for (const p of lines) {
        ctx.moveTo(p, 0);
        ctx.lineTo(p, side);
        ctx.moveTo(0, p);
        ctx.lineTo(side, p);
      }
      ctx.stroke();
      ctx.restore();
    };
    const preview = Math.max(0, Math.min(1, gridAlpha.x));
    if (preview > 0.001) stroke(preview * 0.55, PREVIEW_LINE_WIDTH, 0);
    if (flashT >= 0) {
      const a = flashAlpha(flashT);
      if (a > 0.001) stroke(a, FLASH_LINE_WIDTH, FLASH_GLOW);
    }
  }

  function draw(): void {
    const side = canvas.width;
    ctx.fillStyle = BACKGROUND;
    ctx.fillRect(0, 0, side, side);

    // Dashed outlines for empty cells.
    let anyEmpty = false;
    for (const t of tiles) if (t.face === 'empty') anyEmpty = true;
    if (anyEmpty) {
      ctx.save();
      ctx.setLineDash([10, 8]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = `rgba(${BONE_RGB},0.28)`;
      for (const t of tiles) {
        if (t.face !== 'empty') continue;
        const o = outlineRect(t, OUTLINE_INSET);
        ctx.strokeRect(o.x, o.y, o.w, o.h);
      }
      ctx.restore();
    }

    if (orderDirty || order.length !== tiles.length) {
      order = drawOrder(tiles.map((t) => t.z));
      orderDirty = false;
    }
    for (const i of order) drawTile(tiles[i]);

    drawGrid();
    if (usable(run.overlay)) ctx.drawImage(run.overlay, 0, 0, side, side);
  }

  function applyWobble(): void {
    if (wob.done || prefersReducedMotion()) wrapper.style.removeProperty('scale');
    else wrapper.style.scale = String(1 + wob.x);
  }

  /** True when any prop, the grid alpha, the flash or the wobble is still moving. */
  function busy(): boolean {
    if (!wob.done || !gridAlpha.done || flashT >= 0) return true;
    for (const t of tiles) for (const name of TILE_PROP_NAMES) if (!t.props[name].done) return true;
    return false;
  }

  const tick: TickFn = (dt) => {
    if (destroyed) {
      subscribed = false;
      return false;
    }
    let changed = dirty;
    dirty = false;
    for (const t of tiles) {
      for (const name of TILE_PROP_NAMES) {
        const p = t.props[name];
        if (!p.done) {
          p.step(dt);
          changed = true;
        }
      }
    }
    if (!gridAlpha.done) {
      gridAlpha.step(dt);
      changed = true;
    }
    if (flashT >= 0) {
      flashT += dt;
      if (flashT >= FLASH_DURATION) flashT = -1;
      changed = true;
    }
    if (!wob.done) {
      wob.step(dt);
      applyWobble();
    }
    if (changed) {
      orderDirty = true;
      draw();
    }
    if (!busy() && !dirty) {
      subscribed = false;
      return false;
    }
    return true;
  };

  function invalidate(): void {
    if (destroyed) return;
    dirty = true;
    if (!subscribed) {
      subscribed = true;
      subscribe(tick);
    }
  }

  function getTile(i: number): Tile {
    const t = tiles[i];
    if (!t) throw new Error(`No tile ${i}`);
    return t;
  }

  build(N, options.mapping, options.initialFace ?? 'original');
  draw();

  return {
    get tiles(): readonly Tile[] {
      return tiles;
    },
    get gridSize(): number {
      return N;
    },
    getTile,
    setFace(i, face): void {
      getTile(i).face = face;
      invalidate();
    },
    setZ(i, z): void {
      getTile(i).z = z;
      invalidate();
    },
    move(i, name, target, preset, vel): void {
      const p = getTile(i).props[name];
      if (prefersReducedMotion()) p.set(target);
      else p.to(target, preset, vel);
      invalidate();
    },
    kick(i, name, vel, preset): void {
      if (prefersReducedMotion()) return;
      getTile(i).props[name].kick(vel, preset);
      invalidate();
    },
    setProp(i, name, value): void {
      getTile(i).props[name].set(value);
      invalidate();
    },
    kickAll(name, vel, preset): void {
      if (prefersReducedMotion()) return;
      tiles.forEach((t, i) => {
        t.props[name].kick(typeof vel === 'function' ? vel(t, i) : vel, preset);
      });
      invalidate();
    },
    setGridAlpha(target, preset): void {
      if (prefersReducedMotion()) gridAlpha.set(target);
      else gridAlpha.to(target, preset ?? PRESETS.pop);
      invalidate();
    },
    flashGrid(): void {
      if (prefersReducedMotion()) return;
      flashT = 0;
      invalidate();
    },
    wobble(kick): void {
      if (prefersReducedMotion()) return;
      wob.kick(kick, PRESETS.jelly);
      invalidate();
    },
    invalidate,
    tileScreen(i): { x: number; y: number } {
      const t = getTile(i);
      const r = canvas.getBoundingClientRect();
      return tileCenterToScreen(t, t.props.ox.value, t.props.oy.value, r, canvas.width);
    },
    setGridSize(n, mapping, face): void {
      build(n, mapping, face ?? 'original');
      invalidate();
    },
    destroy(): void {
      destroyed = true;
      if (subscribed) unsubscribe(tick);
      subscribed = false;
      wrapper.style.removeProperty('scale');
    },
  };
}
