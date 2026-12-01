import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  PARTICLE_CAP,
  bezierPoint,
  capPush,
  easeInOutCubic,
  flyControlPoint,
  flyPose,
  flyStagger,
  isDead,
  particleAlpha,
  spawnParticle,
  stepParticle,
  type ParticleKind,
} from '../../src/core/fx-math';
import { mulberry32 } from '../../src/core/rng';

const kinds: ParticleKind[] = ['spark', 'dust', 'smoke'];

describe('fly math', () => {
  it('easeInOutCubic hits 0, .5 and 1', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5, 10);
    expect(easeInOutCubic(1)).toBe(1);
  });

  it('bezierPoint returns the end points', () => {
    expect(bezierPoint(3, 99, 7, 0)).toBe(3);
    expect(bezierPoint(3, 99, 7, 1)).toBe(7);
  });

  it('flyStagger: 4x4 → 70, 6x6 ≈ 42, 8x8 ≈ 23', () => {
    expect(flyStagger(4)).toBe(70);
    expect(flyStagger(6)).toBeCloseTo(41.67, 1);
    expect(flyStagger(8)).toBeCloseTo(23.44, 1);
  });

  it('flyPose peaks mid-flight and rotates toward the travel direction', () => {
    expect(flyPose(0.5, 10).bulge).toBeCloseTo(1.22, 10);
    expect(flyPose(0.5, 10).rotation).toBeGreaterThan(0);
    expect(flyPose(0.5, -10).rotation).toBeLessThan(0);
    expect(flyPose(0, 1).glow).toBeCloseTo(0, 10);
  });

  it('property: control point is above both endpoints and within ±35 px of the midpoint', () => {
    const n = fc.double({ min: -2000, max: 2000, noNaN: true });
    fc.assert(
      fc.property(n, n, n, n, fc.double({ min: -1, max: 1, noNaN: true }), (x0, y0, x1, y1, j) => {
        const c = flyControlPoint(x0, y0, x1, y1, j);
        expect(c.y).toBeLessThanOrEqual(Math.min(y0, y1) - 20);
        expect(Math.abs(c.x - (x0 + x1) / 2)).toBeLessThanOrEqual(35 + 1e-9);
      }),
    );
  });
});

describe('particles', () => {
  it('property: spawn ranges follow motion.md §7', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 1e6 }), fc.constantFrom(...kinds), (seed, kind) => {
        const p = spawnParticle(kind, 100, 100, 0, mulberry32(seed));
        expect(p.x).toBe(100);
        if (kind === 'spark') {
          expect(Math.abs(p.vx)).toBeLessThanOrEqual(35);
          expect(p.vy).toBeGreaterThanOrEqual(-160);
          expect(p.vy).toBeLessThanOrEqual(-50);
          expect(p.life).toBeGreaterThanOrEqual(0.7);
          expect(p.life).toBeLessThanOrEqual(1.5);
        } else if (kind === 'dust') {
          expect(Math.abs(p.vx)).toBeLessThanOrEqual(85);
          expect(p.vy).toBeGreaterThanOrEqual(-140);
          expect(p.life).toBeGreaterThanOrEqual(0.45);
          expect(p.life).toBeLessThanOrEqual(0.95);
        } else {
          expect(p.vy).toBeGreaterThanOrEqual(-52);
          expect(p.vy).toBeLessThanOrEqual(-22);
          expect(p.life).toBeGreaterThanOrEqual(2.2);
          expect(p.life).toBeLessThanOrEqual(3.8);
        }
      }),
    );
  });

  it('spread offsets the spawn position within ±size/2', () => {
    const p = spawnParticle('spark', 0, 0, 40, () => 0);
    expect(p.x).toBe(-20);
    expect(p.y).toBe(-20);
  });

  it('dust falls under gravity, smoke grows, and everything dies at its lifetime', () => {
    const dust = spawnParticle('dust', 0, 0, 0, () => 0.5);
    const vy0 = dust.vy;
    stepParticle(dust, 0.1);
    expect(dust.vy).toBeCloseTo(vy0 + 26, 10);
    const smoke = spawnParticle('smoke', 0, 0, 0, () => 0.5);
    const r0 = smoke.r;
    stepParticle(smoke, 1);
    expect(smoke.r).toBeCloseTo(r0 + 16, 10);
    stepParticle(smoke, smoke.life);
    expect(isDead(smoke)).toBe(true);
  });

  it('alpha curves: spark 1→0, dust 0.8→0, smoke 0→peak 0.45→0', () => {
    const s = spawnParticle('spark', 0, 0, 0, () => 0.5);
    expect(particleAlpha(s)).toBe(1);
    const d = spawnParticle('dust', 0, 0, 0, () => 0.5);
    expect(particleAlpha(d)).toBeCloseTo(0.8, 10);
    const m = spawnParticle('smoke', 0, 0, 0, () => 0.5);
    expect(particleAlpha(m)).toBeCloseTo(0, 10);
    m.age = m.life / 2;
    expect(particleAlpha(m)).toBeCloseTo(0.45, 10);
    m.age = m.life;
    expect(particleAlpha(m)).toBeCloseTo(0, 10);
  });
});

describe('capPush', () => {
  it('property: never exceeds the cap and keeps the newest', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer(), { maxLength: 400 }),
        fc.array(fc.integer(), { maxLength: 400 }),
        (a, b) => {
          const before = [...a];
          const out = capPush(a, b);
          expect(out.length).toBeLessThanOrEqual(PARTICLE_CAP);
          expect(a).toEqual(before);
          const all = a.concat(b);
          expect(out).toEqual(all.slice(Math.max(0, all.length - PARTICLE_CAP)));
        },
      ),
    );
  });
});
