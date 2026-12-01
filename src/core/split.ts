/** Pure plan and timing of T5 The Split and the fly-back (motion.md T5, §6). No DOM access. */

import { FLY_DURATION_MS, flyStagger } from './fx-math';

/** Question letters fly up and fade: duration of one letter. */
export const QUESTION_OUT_MS = 240;
/** Stagger between the leaving question letters. */
export const QUESTION_OUT_STAGGER_MS = 7;
/** Intro letters start dropping this long after the screen arrives. */
export const INTRO_AT_MS = 300;
/** Stagger between intro letters. */
export const INTRO_STAGGER_MS = 22;
/** Portrait B pops in after this delay. */
export const B_POP_DELAY_MS = 380;
/** The fly-back starts this long after the screen arrives. */
export const FLY_AT_MS = 1200;
/** Stagger between the two captions. */
export const CAPTION_STAGGER_MS = 120;
/** Stagger between the question letters. */
export const QUESTION_STAGGER_MS = 30;
/** Stagger between the four answers. */
export const ANSWER_STAGGER_MS = 90;
/** Pause after the captions before the question drops. */
export const QUESTION_GAP_MS = 200;
/** Pause between the last question letter landing and the first answer. */
export const ANSWERS_GAP_MS = 120;
/** Default duration of a `pop` entrance. */
export const POP_LAND_MS = 558;

/** One tile of the fly-back. */
export interface FlyBackStep {
  /** Piece being flown. */
  readonly piece: number;
  /** Tile index in portrait A the copy takes off from (identity: the piece index). */
  readonly fromIndex: number;
  /** Slot of portrait B the copy lands in (`inverseMap[piece]`). */
  readonly toSlot: number;
  /** Take-off delay in ms from the start of the fly-back. */
  readonly delayMs: number;
}

/**
 * The fly-back plan: pieces in replacement order, each from its own tile in A to
 * `inverseMap[piece]` in B, with take-off delays `k · flyStagger(N)`.
 */
export function flyBackPlan(
  order: readonly number[],
  inverseMap: readonly number[],
  n: number,
): FlyBackStep[] {
  const stagger = flyStagger(n);
  return order.map((piece, k) => ({
    piece,
    fromIndex: piece,
    toSlot: inverseMap[piece] ?? piece,
    delayMs: k * stagger,
  }));
}

/** Time from the start of the fly-back until the last tile has landed. */
export function flyBackDuration(pieceCount: number, n: number): number {
  return Math.max(0, pieceCount - 1) * flyStagger(n) + FLY_DURATION_MS;
}

/** Timing table of T5, in ms. */
export interface SplitTimeline {
  /** Intro letters start (from arrival). */
  readonly introAt: number;
  /** Fly-back starts (from arrival). */
  readonly flyAt: number;
  /** Start of each caption, relative to the moment the last tile landed. */
  readonly captionsAt: readonly number[];
  /** First question letter, relative to the last landing. */
  readonly questionAt: number;
  /** Start of each answer, relative to the last landing. */
  readonly answersAt: readonly number[];
  /** Last answer has landed: input unlocks (relative to the last landing). */
  readonly unlockAt: number;
}

/**
 * The T5 timing table. Captions pop (stagger 120) once everything has landed, then the question
 * letters drop (stagger 30), then the answers pop (stagger 90). Input unlocks after the last answer.
 */
export function splitTimeline(
  captionCount: number,
  questionLetters: number,
  answerCount: number,
  landMs = POP_LAND_MS,
): SplitTimeline {
  const captions = Math.max(0, Math.floor(captionCount));
  const letters = Math.max(0, Math.floor(questionLetters));
  const answers = Math.max(0, Math.floor(answerCount));
  const captionsAt = Array.from({ length: captions }, (_, i) => i * CAPTION_STAGGER_MS);
  const lastCaption = captions > 0 ? (captionsAt[captions - 1] ?? 0) : 0;
  const questionAt = lastCaption + QUESTION_GAP_MS;
  const lettersEnd = questionAt + Math.max(0, letters - 1) * QUESTION_STAGGER_MS + landMs;
  const first = lettersEnd + ANSWERS_GAP_MS;
  const answersAt = Array.from({ length: answers }, (_, i) => first + i * ANSWER_STAGGER_MS);
  const last = answers > 0 ? (answersAt[answers - 1] ?? first) : first;
  return { introAt: INTRO_AT_MS, flyAt: FLY_AT_MS, captionsAt, questionAt, answersAt, unlockAt: last + landMs };
}
