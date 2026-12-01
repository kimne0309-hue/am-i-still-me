/** Pure logic of the Verdict screen and transition T6 Fog Swallow (no DOM). */

import { getEnding, type Answer1, type Answer2 } from './endings';
import type { PortraitKey } from './layout-map';
import { slotsFor } from './layout-map';
import { countLetters } from './snuff';

/** Fixed T6 timings in milliseconds (motion.md T6). */
export const T6 = {
  /** Ship UI fade duration. */
  SHIP_FADE_MS: 300,
  /** Stagger between ship UI elements. */
  SHIP_STAGGER_MS: 30,
  /** Mist wall fade-in (opacity 0→1, scale 1.15→1). */
  MIST_IN_MS: 800,
  /** The verdict is laid out under the mist this long after T6 starts. */
  LAYOUT_AT_MS: 720,
  /** Mist lift (opacity 1→0, scale 1→1.12). */
  MIST_OUT_MS: 1300,
  /** Title letters start this long after the mist starts lifting. */
  TITLE_DELAY_MS: 500,
  /** Stagger between title letters. */
  TITLE_STAGGER_MS: 34,
  /** Stagger between body words. */
  BODY_STAGGER_MS: 40,
  /** Stagger between action buttons. */
  ACTION_STAGGER_MS: 100,
} as const;

/** Start times (ms after the mist starts lifting) of each part of the verdict entrance. */
export interface VerdictTimeline {
  readonly titleAt: number;
  readonly bodyAt: number;
  /** One start time per action button. */
  readonly actionsAt: readonly number[];
  readonly seedAt: number;
}

/**
 * Entrance timeline after the mist starts lifting: title at 500 ms, the body overlaps the second
 * half of the title, the actions overlap the second half of the body, the seed line follows the
 * last action. Every part starts no earlier than the previous one.
 */
export function verdictTimeline(titleLetters: number, bodyWords: number, actionCount: number): VerdictTimeline {
  const letters = Math.max(0, titleLetters);
  const words = Math.max(0, bodyWords);
  const count = Math.max(0, actionCount);
  const titleAt = T6.TITLE_DELAY_MS;
  const titleSpan = Math.max(0, letters - 1) * T6.TITLE_STAGGER_MS;
  const bodyAt = titleAt + Math.round(titleSpan * 0.5) + 300;
  const bodySpan = Math.max(0, words - 1) * T6.BODY_STAGGER_MS;
  const actionsBase = bodyAt + Math.round(bodySpan * 0.6) + 250;
  const actionsAt = Array.from({ length: count }, (_, i) => actionsBase + i * T6.ACTION_STAGGER_MS);
  const lastAction = actionsAt.length > 0 ? actionsAt[actionsAt.length - 1] : actionsBase;
  return { titleAt, bodyAt, actionsAt, seedAt: lastAction + 200 };
}

/** What the Verdict screen shows for an answer pair. */
export interface VerdictContent {
  readonly title: string;
  readonly body: string;
  /** True only for "Nobody in the Mirror" (the `--wound` accent). */
  readonly wound: boolean;
  /** Portrait wrappers that are visible (and float) for Answer 2. */
  readonly portraits: readonly PortraitKey[];
  /** Number of animated title letters. */
  readonly titleLetters: number;
  /** Number of body words. */
  readonly bodyWords: number;
}

/** Title, body, wound flag and visible portraits for (Answer 1, Answer 2). */
export function verdictContent(a1: Answer1, a2: Answer2): VerdictContent {
  const e = getEnding(a1, a2);
  return {
    title: e.title,
    body: e.body,
    wound: e.isWound,
    portraits: slotsFor('verdict', a2).map((p) => p.key),
    titleLetters: countLetters(e.title),
    bodyWords: e.body.split(' ').filter((w) => w !== '').length,
  };
}

/** The tiny seed line, e.g. "seed 1234" (the label comes from i18n). */
export function seedLine(label: string, seed: number): string {
  return `${label} ${seed >>> 0}`;
}

/**
 * Query string that replays the run: the current query with `seed` set to `seed`
 * (other parameters such as `speed` or `test` are kept).
 */
export function replaySearch(currentSearch: string, seed: number): string {
  const params = new URLSearchParams(currentSearch);
  params.set('seed', String(seed >>> 0));
  return `?${params.toString()}`;
}
