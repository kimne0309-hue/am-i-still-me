/** Pure logic of T8 Restore, T7 Rewind and the new-run seed (motion.md T7/T8, R11). No DOM. */
import { restoreOrder } from './replacement';

/** Pause after the Restore screen appears before the first piece flips back (ms). */
export const RESTORE_START_DELAY_MS = 900;
/** Pause after the last piece is back before the closing line appears (ms). */
export const RESTORE_DONE_DELAY_MS = 700;
/** Interval between flips: `max(70, 380·0.9^j)` ms. */
const RESTORE_BASE_MS = 380;
const RESTORE_MIN_MS = 70;
const RESTORE_DECAY = 0.9;
/** Every n-th restored piece also gets extra sparks. */
export const RESTORE_SPARK_EVERY = 3;
/** Stagger of the closing letters (ms). */
export const RESTORE_LETTER_STAGGER_MS = 30;

/** Rewind (T7) numbers: UI elements and portraits. */
export const REWIND_UI = { durMs: 440, staggerMs: 45, rotateDeg: 8, midScale: 1.06, midOffset: 0.25 } as const;
/** Rewind (T7) numbers for the portraits (rotate −10°, 480 ms). */
export const REWIND_PORTRAIT = { durMs: 480, rotateDeg: -10 } as const;

/** Interval (ms) between the j-th and the (j+1)-th restored piece (j starts at 0). Never below 70. */
export function restoreIntervalMs(j: number): number {
  return Math.max(RESTORE_MIN_MS, RESTORE_BASE_MS * Math.pow(RESTORE_DECAY, Math.max(0, j)));
}

/** The first `count` restore intervals, in order (non-increasing, each ≥ 70 ms). */
export function restoreIntervals(count: number): number[] {
  return Array.from({ length: Math.max(0, Math.floor(count)) }, (_, j) => restoreIntervalMs(j));
}

/** One step of the restore sequence. */
export interface RestoreStep {
  /** Piece (slot index of portrait A) to flip back to its original face. */
  readonly piece: number;
  /** Pause after this flip before the next one (ms). */
  readonly waitMs: number;
  /** Extra sparks on this step (every 3rd). */
  readonly spark: boolean;
  /** Pieces restored once this step has started (the counter value). */
  readonly count: number;
}

/** Plan the restore: pieces in REVERSE replacement order, intervals as above, sparks on every 3rd. */
export function restorePlan(order: readonly number[]): RestoreStep[] {
  return restoreOrder(order.slice()).map((piece, j) => ({
    piece,
    waitMs: restoreIntervalMs(j),
    spark: (j + 1) % RESTORE_SPARK_EVERY === 0,
    count: j + 1,
  }));
}

/** Start delays (ms) of `count` rewinding UI elements and the total time until everything has gone. */
export function rewindSchedule(count: number): { delays: number[]; totalMs: number } {
  const n = Math.max(0, Math.floor(count));
  const delays = Array.from({ length: n }, (_, i) => i * REWIND_UI.staggerMs);
  const totalMs = n === 0 ? 0 : (n - 1) * REWIND_UI.staggerMs + REWIND_UI.durMs;
  return { delays, totalMs };
}

/**
 * A new run seed: never 0 and never equal to `previous`. `entropy` is any 32-bit number
 * (clock, Math.random); the loop only runs when it collides.
 */
export function freshSeed(previous: number, entropy: number): number {
  let s = (entropy >>> 0) || 1;
  if (s === (previous >>> 0)) s = ((s + 0x9e3779b9) >>> 0) || 1;
  return s;
}
