/** Pure timing and geometry of T4 Candle Snuff (motion.md T4). No DOM access. */

/** Smoke puffs start at these times (ms from the start of the transition). */
export const SMOKE_AT_MS: readonly number[] = [0, 180, 380];
/** The question letters start dropping at this time. */
export const LETTERS_AT_MS = 700;
/** Stagger between question letters. */
export const LETTER_STAGGER_MS = 24;
/** Pause between the last letter landing and the first answer. */
export const ANSWERS_GAP_MS = 150;
/** Stagger between answers. */
export const ANSWER_STAGGER_MS = 110;
/** Default duration of a `pop` entrance (letters and answers), from motion.md §1. */
export const POP_LAND_MS = 558;

/** Timing table of T4, in ms from the start of the transition. */
export interface SnuffTimeline {
  /** Start of each smoke puff. */
  readonly smokeAt: readonly number[];
  /** First letter starts dropping. */
  readonly lettersAt: number;
  /** Last letter has landed. */
  readonly lettersEnd: number;
  /** Start of each answer's pop. */
  readonly answersAt: readonly number[];
  /** Last answer has landed: input unlocks here. */
  readonly unlockAt: number;
}

/** Count the letters `dropLetters` animates (every non-space character). */
export function countLetters(text: string): number {
  let n = 0;
  for (const ch of text) if (ch.trim() !== '') n++;
  return n;
}

/**
 * The T4 timing table: letters at 700 ms (stagger 24), answers `ANSWERS_GAP_MS` after the last
 * letter has landed (stagger 110), unlock when the last answer has landed.
 */
export function snuffTimeline(letterCount: number, answerCount = 2, landMs = POP_LAND_MS): SnuffTimeline {
  const letters = Math.max(0, Math.floor(letterCount));
  const answers = Math.max(0, Math.floor(answerCount));
  const lettersEnd = LETTERS_AT_MS + Math.max(0, letters - 1) * LETTER_STAGGER_MS + landMs;
  const first = lettersEnd + ANSWERS_GAP_MS;
  const answersAt = Array.from({ length: answers }, (_, i) => first + i * ANSWER_STAGGER_MS);
  const lastAt = answersAt.length > 0 ? (answersAt[answersAt.length - 1] ?? first) : first;
  return { smokeAt: SMOKE_AT_MS, lettersAt: LETTERS_AT_MS, lettersEnd, answersAt, unlockAt: lastAt + landMs };
}

/** Minimal rectangle. */
export interface SmokeRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Where a smoke puff spawns: the middle of the portrait's upper fifth, with a spawn area of half its width. */
export function smokeSpawn(rect: SmokeRect): { x: number; y: number; size: number } {
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height * 0.1,
    size: rect.width * 0.5,
  };
}
