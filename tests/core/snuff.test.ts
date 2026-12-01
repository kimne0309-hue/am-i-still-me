import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { countLetters, smokeSpawn, snuffTimeline } from '../../src/core/snuff';

describe('snuffTimeline', () => {
  it('matches the T4 table for the real question text', () => {
    const n = countLetters('Every part of you has been replaced. Are you still you?');
    const tl = snuffTimeline(n);
    expect(tl.smokeAt).toEqual([0, 180, 380]);
    expect(tl.lettersAt).toBe(700);
    expect(tl.lettersEnd).toBe(700 + (n - 1) * 24 + 558);
    expect(tl.answersAt[0]).toBe(tl.lettersEnd + 150);
    expect(tl.answersAt[1]).toBe(tl.lettersEnd + 150 + 110);
    expect(tl.unlockAt).toBe((tl.answersAt[1] ?? 0) + 558);
  });

  it('counts letters without spaces', () => {
    expect(countLetters('a b  c')).toBe(3);
    expect(countLetters('')).toBe(0);
  });

  it('answers always follow the letters, in order (property)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 200 }), fc.integer({ min: 1, max: 6 }), (letters, answers) => {
        const tl = snuffTimeline(letters, answers);
        expect(tl.answersAt).toHaveLength(answers);
        expect(tl.answersAt[0]).toBeGreaterThanOrEqual(tl.lettersEnd + 150);
        for (let i = 1; i < tl.answersAt.length; i++) {
          expect((tl.answersAt[i] ?? 0) - (tl.answersAt[i - 1] ?? 0)).toBe(110);
        }
        expect(tl.unlockAt).toBeGreaterThan(tl.answersAt[answers - 1] ?? 0);
      }),
    );
  });
});

describe('smokeSpawn', () => {
  it('spawns inside the upper fifth, horizontally centered', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -500, max: 500 }),
        fc.integer({ min: -500, max: 500 }),
        fc.integer({ min: 1, max: 1000 }),
        (left, top, size) => {
          const p = smokeSpawn({ left, top, width: size, height: size });
          expect(p.x).toBeCloseTo(left + size / 2);
          expect(p.y).toBeGreaterThanOrEqual(top);
          expect(p.y).toBeLessThanOrEqual(top + size / 5);
        },
      ),
    );
  });
});
