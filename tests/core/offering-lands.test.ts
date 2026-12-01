import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { T2, T2_KEEP_MS, arriveDelay, dustXs, framingDelays, landingEdge, landingTime } from '../../src/core/offering-lands';

describe('T2 Offering Lands timing', () => {
  it('lands at 340 + 60 + 520 = 920 ms', () => {
    expect(landingTime()).toBe(920);
  });

  it('framing entrance follows motion.md on the T2 clock', () => {
    const d = framingDelays();
    // Delays are relative to arrive (T2 + 340 ms).
    expect(d.sizeCardsBase + T2.fallStart).toBe(700);
    expect(d.begin + T2.fallStart).toBe(1000);
    expect(d.grid + T2.fallStart).toBe(950);
    expect(d.grid + T2.fallStart).toBeGreaterThan(landingTime());
    expect(d.sizeCardsBase + T2.sizeCardStep * 2).toBeLessThan(d.begin);
  });

  it('keeps the offering scene long enough for its slowest exit', () => {
    const slowestOther = T2.exitDur + 4 * T2.exitStagger;
    expect(T2.fallStart + T2_KEEP_MS).toBeGreaterThanOrEqual(Math.max(slowestOther, T2.cardDur));
  });

  it('property: arriveDelay is never negative and shifts by the fall start', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 5000 }), (t) => {
        const a = arriveDelay(t);
        expect(a).toBeGreaterThanOrEqual(0);
        if (t >= T2.fallStart) expect(a).toBe(t - T2.fallStart);
      }),
    );
  });
});

describe('T2 landing geometry', () => {
  it('landing edge is the bottom centre of the rect', () => {
    expect(landingEdge({ left: 100, top: 50, width: 200, height: 200 })).toEqual({ x: 200, y: 250, width: 200 });
  });

  it('property: dust xs are count distinct, sorted positions inside the edge', () => {
    fc.assert(
      fc.property(fc.integer({ min: -500, max: 500 }), fc.integer({ min: 1, max: 800 }), fc.integer({ min: 1, max: 64 }), (x, w, n) => {
        const xs = dustXs(x, w, n);
        expect(xs).toHaveLength(n);
        for (let i = 0; i < n; i++) {
          expect(xs[i]).toBeGreaterThan(x - w / 2);
          expect(xs[i]).toBeLessThan(x + w / 2);
          if (i > 0) expect(xs[i]).toBeGreaterThan(xs[i - 1]);
        }
      }),
    );
  });

  it('28 dust particles by default', () => {
    expect(dustXs(0, 400, T2.dustCount)).toHaveLength(28);
  });
});
