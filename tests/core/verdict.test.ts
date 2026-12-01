import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { ENDINGS, getEnding, type Answer1, type Answer2 } from '../../src/core/endings';
import { replaySearch, seedLine, T6, verdictContent, verdictTimeline } from '../../src/core/verdict';

const A1: readonly Answer1[] = ['yes', 'no'];
const A2: readonly Answer2[] = ['ghost', 'reassembled', 'neither', 'both'];

describe('verdictContent', () => {
  it('matches getEnding for all 8 combinations; only no/neither is wound', () => {
    let wounds = 0;
    for (const a1 of A1) {
      for (const a2 of A2) {
        const v = verdictContent(a1, a2);
        const e = getEnding(a1, a2);
        expect(v.title).toBe(e.title);
        expect(v.body).toBe(e.body);
        expect(v.wound).toBe(e.isWound);
        if (v.wound) {
          wounds++;
          expect(a1 === 'no' && a2 === 'neither').toBe(true);
        }
      }
    }
    expect(wounds).toBe(1);
    expect(ENDINGS).toHaveLength(8);
  });

  it('shows the right portraits per Answer 2', () => {
    expect(verdictContent('yes', 'ghost').portraits).toEqual(['A']);
    expect(verdictContent('yes', 'reassembled').portraits).toEqual(['B']);
    expect(verdictContent('yes', 'neither').portraits).toEqual(['E']);
    expect(verdictContent('yes', 'both').portraits).toEqual(['A', 'B']);
  });
});

describe('verdictTimeline', () => {
  it('starts the title at 500 ms and orders the parts', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 40 }), fc.integer({ min: 1, max: 60 }), fc.integer({ min: 1, max: 4 }), (l, w, n) => {
        const t = verdictTimeline(l, w, n);
        expect(t.titleAt).toBe(T6.TITLE_DELAY_MS);
        expect(t.bodyAt).toBeGreaterThan(t.titleAt);
        expect(t.actionsAt).toHaveLength(n);
        expect(t.actionsAt[0]).toBeGreaterThan(t.bodyAt);
        for (let i = 1; i < n; i++) expect(t.actionsAt[i] - t.actionsAt[i - 1]).toBe(T6.ACTION_STAGGER_MS);
        expect(t.seedAt).toBeGreaterThan(t.actionsAt[n - 1]);
      }),
    );
  });

  it('stays within a few seconds for every ending', () => {
    for (const a1 of A1) {
      for (const a2 of A2) {
        const v = verdictContent(a1, a2);
        expect(verdictTimeline(v.titleLetters, v.bodyWords, 3).seedAt).toBeLessThan(4000);
      }
    }
  });
});

describe('seed line', () => {
  it('formats label and seed', () => {
    expect(seedLine('seed', 1234)).toBe('seed 1234');
  });

  it('builds a replay query that keeps other params', () => {
    expect(replaySearch('?test=1&speed=4&seed=1', 42)).toBe('?test=1&speed=4&seed=42');
    expect(replaySearch('', 7)).toBe('?seed=7');
  });
});
