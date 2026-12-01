/** Pure helpers for the Leave flow and URL query parameters (R15, R17.3, R18). */
import type { AppState } from './state';

/** Scenes in which the Leave button is shown: the middle of the ritual, not landing or the end screens. */
const LEAVE_SCENES: readonly AppState[] = [
  'offering',
  'framing',
  'preparing',
  'ritual',
  'question1',
  'secondShip',
];

/** True when the Leave button (and the Escape dialog) is available in `scene`. */
export function leaveVisibleIn(scene: AppState): boolean {
  return LEAVE_SCENES.includes(scene);
}

/** True when the Escape key may open the leave dialog (every scene except landing). */
export function escapeOpensDialogIn(scene: AppState): boolean {
  return scene !== 'landing';
}

/** Parsed URL parameters relevant to bootstrapping. */
export interface QueryParams {
  /** `?test=1` was present. */
  test: boolean;
  /** Fixed seed from `?seed=<int>`, or null. */
  seed: number | null;
}

/**
 * Parse `?test=1` and `?seed=<int>` from a search string.
 * A seed must be an integer literal; it is normalised to an unsigned 32-bit value.
 */
export function parseQuery(search: string): QueryParams {
  const p = new URLSearchParams(search);
  const raw = p.get('seed');
  let seed: number | null = null;
  if (raw !== null && /^-?\d{1,15}$/.test(raw.trim())) {
    seed = Number(raw.trim()) >>> 0;
  }
  return { test: p.get('test') === '1', seed };
}
