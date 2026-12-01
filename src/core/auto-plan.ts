/**
 * Pure logic for ritual auto mode (R6.3), the idle hint (M11) and the R / A shortcuts (R14).
 * No DOM access. Timing numbers come from `schedule.ts`, which is not changed here.
 */
import { autoInterval, firstAutoDelay } from './schedule';
import type { AppState } from './state';

/** One planned auto replacement. */
export interface AutoStep {
  /** Milliseconds to wait before this replacement (at speed 1). */
  delayMs: number;
  /** True when the fast swap variant is used (from the 9th auto replacement on). */
  fast: boolean;
}

/** Number of auto replacements that use the normal swap before the fast variant starts. */
export const AUTO_FAST_AFTER = 8;

/** Idle hint delay (M11): ritual, auto off, no replacement for this long → REPLACE wiggles. */
export const IDLE_HINT_MS = 5000;

/** Lock time after the last piece is replaced, before T4 starts (R6.5). */
export const COMPLETE_LOCK_MS = 1500;

/**
 * The i-th auto replacement (0-based): index 0 waits `firstAutoDelay()`, index i ≥ 1 waits
 * `autoInterval(i)`. The fast swap is used when `i >= 8`.
 */
export function autoStep(i: number): AutoStep {
  const seconds = i <= 0 ? firstAutoDelay() : autoInterval(i);
  return { delayMs: seconds * 1000, fast: i >= AUTO_FAST_AFTER };
}

/** The first `count` auto steps, in order. */
export function autoPlan(count: number): AutoStep[] {
  const out: AutoStep[] = [];
  for (let i = 0; i < count; i++) out.push(autoStep(i));
  return out;
}

/** Action requested by a keyboard shortcut. */
export type ShortcutAction = 'replace' | 'auto';

/** Modifier and repeat flags of a key event. */
export interface KeyMods {
  ctrl: boolean;
  meta: boolean;
  alt: boolean;
  shift: boolean;
  /** True for auto-repeat events from a held key. */
  repeat: boolean;
}

/** Situation in which a key was pressed. */
export interface ShortcutState {
  scene: AppState;
  /** True during a transition or the completion lock. */
  busy: boolean;
  /** True while the Leave dialog is open. */
  dialogOpen: boolean;
  /** True when focus is in a text input. */
  typing: boolean;
}

/**
 * Maps a key press to a ritual shortcut action, or null when it must be ignored.
 * R = replace a piece, A = toggle auto (case-insensitive). Ignored outside the ritual,
 * while busy, while the Leave dialog is open, with Ctrl/Meta/Alt/Shift, on key repeat,
 * or while typing.
 */
export function shouldHandleShortcut(key: string, mods: KeyMods, state: ShortcutState): ShortcutAction | null {
  if (state.scene !== 'ritual' || state.busy || state.dialogOpen || state.typing) return null;
  if (mods.ctrl || mods.meta || mods.alt || mods.shift || mods.repeat) return null;
  const k = key.toLowerCase();
  if (k === 'r') return 'replace';
  if (k === 'a') return 'auto';
  return null;
}

/** True when the idle hint should be armed: ritual, auto off, pieces left, not completing. */
export function idleHintArmed(s: { scene: AppState; autoOn: boolean; remaining: number; completing: boolean }): boolean {
  return s.scene === 'ritual' && !s.autoOn && s.remaining > 0 && !s.completing;
}
