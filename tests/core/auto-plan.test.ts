import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  autoPlan,
  autoStep,
  idleHintArmed,
  shouldHandleShortcut,
  type KeyMods,
  type ShortcutState,
} from '../../src/core/auto-plan';
import { autoInterval, firstAutoDelay } from '../../src/core/schedule';

const NO_MODS: KeyMods = { ctrl: false, meta: false, alt: false, shift: false, repeat: false };
const OK: ShortcutState = { scene: 'ritual', busy: false, dialogOpen: false, typing: false };

describe('autoPlan', () => {
  it('starts with 0.6 x interval(0) and matches autoInterval after', () => {
    const plan = autoPlan(5);
    expect(plan[0].delayMs).toBeCloseTo(firstAutoDelay() * 1000, 6);
    expect(plan[0].delayMs).toBeCloseTo(0.6 * autoInterval(0) * 1000, 6);
    expect(plan[3].delayMs).toBeCloseTo(autoInterval(3) * 1000, 6);
  });

  it('property: delays never increase after the first, never below 180 ms, fast exactly from index 8', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 200 }), (count) => {
        const plan = autoPlan(count);
        expect(plan).toHaveLength(count);
        plan.forEach((s, i) => {
          expect(s.delayMs).toBeGreaterThanOrEqual(180 - 1e-9);
          expect(s.fast).toBe(i >= 8);
          if (i >= 2) expect(s.delayMs).toBeLessThanOrEqual(plan[i - 1].delayMs + 1e-9);
        });
      }),
    );
  });

  it('autoStep(8) is the first fast step', () => {
    expect(autoStep(7).fast).toBe(false);
    expect(autoStep(8).fast).toBe(true);
  });
});

describe('shouldHandleShortcut', () => {
  it('maps r/R to replace and a/A to auto', () => {
    expect(shouldHandleShortcut('r', NO_MODS, OK)).toBe('replace');
    expect(shouldHandleShortcut('R', NO_MODS, OK)).toBe('replace');
    expect(shouldHandleShortcut('a', NO_MODS, OK)).toBe('auto');
    expect(shouldHandleShortcut('A', NO_MODS, OK)).toBe('auto');
    expect(shouldHandleShortcut('x', NO_MODS, OK)).toBeNull();
  });

  it('ignores keys when busy, dialog open, typing, wrong scene, modifiers or repeat', () => {
    expect(shouldHandleShortcut('r', NO_MODS, { ...OK, busy: true })).toBeNull();
    expect(shouldHandleShortcut('r', NO_MODS, { ...OK, dialogOpen: true })).toBeNull();
    expect(shouldHandleShortcut('r', NO_MODS, { ...OK, typing: true })).toBeNull();
    expect(shouldHandleShortcut('r', NO_MODS, { ...OK, scene: 'framing' })).toBeNull();
    expect(shouldHandleShortcut('r', { ...NO_MODS, ctrl: true }, OK)).toBeNull();
    expect(shouldHandleShortcut('a', { ...NO_MODS, meta: true }, OK)).toBeNull();
    expect(shouldHandleShortcut('a', { ...NO_MODS, alt: true }, OK)).toBeNull();
    expect(shouldHandleShortcut('a', { ...NO_MODS, repeat: true }, OK)).toBeNull();
  });
});

describe('idleHintArmed', () => {
  it('is armed only in ritual with auto off, pieces left and not completing', () => {
    const base = { scene: 'ritual' as const, autoOn: false, remaining: 3, completing: false };
    expect(idleHintArmed(base)).toBe(true);
    expect(idleHintArmed({ ...base, autoOn: true })).toBe(false);
    expect(idleHintArmed({ ...base, remaining: 0 })).toBe(false);
    expect(idleHintArmed({ ...base, completing: true })).toBe(false);
    expect(idleHintArmed({ ...base, scene: 'question1' })).toBe(false);
  });
});
