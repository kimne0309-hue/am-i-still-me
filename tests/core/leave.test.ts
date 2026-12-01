import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { leaveVisibleIn, escapeOpensDialogIn, parseQuery } from '../../src/core/leave';
import { ALL_STATES, transition } from '../../src/core/state';

describe('leave helpers', () => {
  it('shows Leave in scenes offering..secondShip only', () => {
    const shown = ALL_STATES.filter(leaveVisibleIn);
    expect(shown).toEqual(['offering', 'framing', 'preparing', 'ritual', 'question1', 'secondShip']);
  });

  it('Escape opens the dialog everywhere except landing', () => {
    expect(escapeOpensDialogIn('landing')).toBe(false);
    expect(escapeOpensDialogIn('ritual')).toBe(true);
  });

  it('every scene with a Leave button reaches landing via RESTART', () => {
    for (const s of ALL_STATES.filter(leaveVisibleIn)) {
      expect(transition(s, 'RESTART')).toBe('landing');
    }
  });

  it('parses test and seed', () => {
    expect(parseQuery('')).toEqual({ test: false, seed: null });
    expect(parseQuery('?test=1&seed=1234')).toEqual({ test: true, seed: 1234 });
    expect(parseQuery('?test=0&seed=abc').seed).toBeNull();
    expect(parseQuery('?seed=1.5').seed).toBeNull();
  });

  it('seed round-trips for any unsigned 32-bit integer', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 0xffffffff }), (n) => {
        expect(parseQuery(`?seed=${n}`).seed).toBe(n);
      }),
    );
  });
});
