import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { slotsFor } from '../../src/core/layout-map';
import { ALL_STATES } from '../../src/core/state';

const answers = ['ghost', 'reassembled', 'neither', 'both'] as const;

describe('slotsFor', () => {
  it('shows no portrait on landing/offering', () => {
    expect(slotsFor('landing')).toEqual([]);
    expect(slotsFor('offering')).toEqual([]);
  });

  it('keeps portrait A in its slot while preparing', () => {
    expect(slotsFor('preparing').map((p) => [p.key, p.slot])).toEqual([['A', 'A']]);
  });

  it('shows A and B in separate slots on secondShip', () => {
    expect(slotsFor('secondShip').map((p) => [p.key, p.slot])).toEqual([
      ['A', 'A'],
      ['B', 'B'],
    ]);
  });

  it('maps verdict answers', () => {
    expect(slotsFor('verdict', 'ghost').map((p) => p.key)).toEqual(['A']);
    expect(slotsFor('verdict', 'reassembled').map((p) => p.key)).toEqual(['B']);
    expect(slotsFor('verdict', 'neither').map((p) => p.key)).toEqual(['E']);
    const both = slotsFor('verdict', 'both');
    expect(both.map((p) => p.key)).toEqual(['A', 'B']);
    expect(both[1].opacity).toBe(0.5);
  });

  it('never repeats a key and keeps opacity in (0, 1]', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...ALL_STATES),
        fc.constantFrom(...answers),
        (s, a) => {
          const p = slotsFor(s, a);
          expect(new Set(p.map((x) => x.key)).size).toBe(p.length);
          for (const x of p) {
            expect(x.opacity).toBeGreaterThan(0);
            expect(x.opacity).toBeLessThanOrEqual(1);
          }
        },
      ),
    );
  });
});
