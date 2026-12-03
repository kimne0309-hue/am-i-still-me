import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  MAX_WHISPERS,
  VOICES,
  VoiceCap,
  clampPan,
  envelopeAt,
  envelopeDuration,
  resolveMuted,
  shouldCreateContext,
  shouldHandleMuteKey,
} from '../../src/core/audio-model';

const none = { ctrl: false, meta: false, alt: false, shift: false, repeat: false };
const free = { typing: false, dialogOpen: false };

describe('voice tables (design §9)', () => {
  it('matches the spec numbers', () => {
    expect(VOICES.click.env).toEqual({ peak: 0.045, attack: 0.004, release: 0.06 });
    expect(VOICES.whisper.env.peak).toBe(0.17);
    expect(VOICES.whisper.q).toBe(6);
    expect(VOICES.tick.highpassHz).toBe(3200);
    expect(VOICES.thud.env.peak).toBe(0.22);
    expect(VOICES.crack.env.peak).toBe(0.14);
    expect(VOICES.whoosh.env).toEqual({ peak: 0.12, attack: 0.18, release: 0.45 });
    expect(VOICES.toll.partials.map((p) => p.hz)).toEqual([98, 196, 145.2, 392.4]);
    expect(VOICES.drone.gain).toBe(0.035);
  });
});

describe('envelopeAt', () => {
  it('stays within [0, peak], peaks at the attack end and ends at 0', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0.001, max: 0.5, noNaN: true }),
        fc.double({ min: 0.001, max: 0.5, noNaN: true }),
        fc.double({ min: 0.01, max: 0.3, noNaN: true }),
        fc.double({ min: -1, max: 2, noNaN: true }),
        (attack, release, peak, t) => {
          const e = { peak, attack, release };
          const v = envelopeAt(e, t);
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(peak + 1e-12);
          expect(envelopeAt(e, envelopeDuration(e))).toBe(0);
          expect(envelopeAt(e, attack)).toBeCloseTo(peak, 10);
        },
      ),
    );
  });
});

describe('resolveMuted', () => {
  it('defaults to sound on', () => {
    expect(resolveMuted(null, '')).toBe(false);
    expect(resolveMuted('0', '?test=1')).toBe(false);
  });
  it('honours the stored preference', () => {
    expect(resolveMuted('1', '')).toBe(true);
  });
  it('?sound=0 forces muted even when stored as on', () => {
    expect(resolveMuted('0', '?sound=0')).toBe(true);
    expect(resolveMuted(null, '?a=1&sound=0')).toBe(true);
  });
  it('?sound=1 does not override a stored mute', () => {
    expect(resolveMuted('1', '?sound=1')).toBe(true);
  });
});

describe('shouldHandleMuteKey', () => {
  it('accepts plain m / M', () => {
    expect(shouldHandleMuteKey('m', none, free)).toBe(true);
    expect(shouldHandleMuteKey('M', none, free)).toBe(true);
  });
  it('rejects other keys, modifiers, repeat, typing and open dialog', () => {
    expect(shouldHandleMuteKey('a', none, free)).toBe(false);
    for (const k of ['ctrl', 'meta', 'alt', 'shift', 'repeat'] as const) {
      expect(shouldHandleMuteKey('m', { ...none, [k]: true }, free)).toBe(false);
    }
    expect(shouldHandleMuteKey('m', none, { typing: true, dialogOpen: false })).toBe(false);
    expect(shouldHandleMuteKey('m', none, { typing: false, dialogOpen: true })).toBe(false);
  });
});

describe('clampPan', () => {
  it('keeps pan in [-1, 1] and maps junk to 0', () => {
    expect(clampPan(undefined)).toBe(0);
    expect(clampPan(NaN)).toBe(0);
    fc.assert(
      fc.property(fc.double({ noNaN: true }), (p) => {
        const v = clampPan(p);
        expect(v).toBeGreaterThanOrEqual(-1);
        expect(v).toBeLessThanOrEqual(1);
      }),
    );
  });
});

describe('VoiceCap', () => {
  it('never has more than 6 active whispers over any acquire/release sequence', () => {
    fc.assert(
      fc.property(fc.array(fc.boolean(), { maxLength: 200 }), (ops) => {
        const cap = new VoiceCap(MAX_WHISPERS);
        for (const acquire of ops) {
          if (acquire) cap.acquire();
          else cap.release();
          expect(cap.count).toBeGreaterThanOrEqual(0);
          expect(cap.count).toBeLessThanOrEqual(MAX_WHISPERS);
        }
      }),
    );
  });
  it('refuses the 7th voice', () => {
    const cap = new VoiceCap(MAX_WHISPERS);
    for (let i = 0; i < MAX_WHISPERS; i++) expect(cap.acquire()).toBe(true);
    expect(cap.acquire()).toBe(false);
  });
});

describe('shouldCreateContext', () => {
  it('never creates a context while muted', () => {
    expect(shouldCreateContext(true, false)).toBe(false);
  });
  it('creates one when sound is on and none exists', () => {
    expect(shouldCreateContext(false, false)).toBe(true);
    expect(shouldCreateContext(false, true)).toBe(false);
  });
});
