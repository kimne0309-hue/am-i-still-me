/** Pure audio model (R12, design §9): voice parameter tables, mute resolution, key handling, voice cap. No DOM, no Web Audio. */

/** localStorage key of the persisted mute preference ("1" muted, "0" sound on). */
export const MUTE_STORAGE_KEY = 'asm.muted';

/** Master gain when sound is on (design §9). */
export const MASTER_GAIN = 0.75;
/** Time constant (s) of the master gain ramp when muting/unmuting. */
export const MUTE_TIME_CONSTANT = 0.06;
/** Maximum simultaneous whisper voices. */
export const MAX_WHISPERS = 6;

/** Attack/release envelope: linear attack to `peak`, exponential release. Times in seconds. */
export interface Envelope {
  peak: number;
  attack: number;
  release: number;
}

/** Design §9 parameter tables. */
export const VOICES = {
  click: { fromHz: 880, toHz: 560, dur: 0.05, env: { peak: 0.045, attack: 0.004, release: 0.06 } },
  whisper: {
    bandLowHz: 1200,
    bandHighHz: 2400,
    q: 6,
    env: { peak: 0.17, attack: 0.04, release: 0.34 },
  },
  tick: { highpassHz: 3200, env: { peak: 0.06, attack: 0.002, release: 0.03 } },
  thud: { fromHz: 120, toHz: 48, dur: 0.18, env: { peak: 0.22, attack: 0.003, release: 0.18 } },
  crack: { highpassHz: 1800, env: { peak: 0.14, attack: 0.002, release: 0.18 } },
  whoosh: { q: 1.4, fromHz: 300, toHz: 2600, dur: 0.55, env: { peak: 0.12, attack: 0.18, release: 0.45 } },
  toll: {
    decay: 4.2,
    partials: [
      { hz: 98, gain: 0.22 },
      { hz: 196, gain: 0.07 },
      { hz: 145.2, gain: 0.05 },
      { hz: 392.4, gain: 0.025 },
    ],
  },
  drone: {
    sines: [55, 55.4],
    triangleHz: 110,
    lowpassHz: 420,
    lfoHz: 0.05,
    lfoDepthHz: 160,
    gain: 0.035,
    fadeIn: 4,
  },
} as const;

/** Total duration (s) of an envelope. */
export function envelopeDuration(e: Envelope): number {
  return e.attack + e.release;
}

/** Envelope level (0…peak) at time `t` seconds: linear rise, then exponential-like fall to ~0 at the end. */
export function envelopeAt(e: Envelope, t: number): number {
  if (t <= 0 || t >= e.attack + e.release) return 0;
  if (t < e.attack) return e.peak * (t / e.attack);
  const r = (t - e.attack) / e.release;
  if (r >= 1) return 0;
  return e.peak * (1 - r) ** 3;
}

/** Clamp a pan value to the StereoPanner range. Non-finite → 0. */
export function clampPan(pan: number | undefined): number {
  if (pan === undefined || !Number.isFinite(pan)) return 0;
  return Math.min(1, Math.max(-1, pan));
}

/**
 * Resolve the initial mute state. `?sound=0` forces muted for this load. Otherwise the
 * stored preference applies ("1" muted); anything else means sound on (the default).
 */
export function resolveMuted(stored: string | null, search: string): boolean {
  if (new URLSearchParams(search).get('sound') === '0') return true;
  return stored === '1';
}

/** True when an AudioContext may be created: sound is on and no context exists yet. */
export function shouldCreateContext(isMuted: boolean, hasContext: boolean): boolean {
  return !isMuted && !hasContext;
}

/** Modifier keys of a keyboard event. */
export interface MuteKeyMods {
  ctrl: boolean;
  meta: boolean;
  alt: boolean;
  shift: boolean;
  repeat: boolean;
}

/**
 * True when a keydown should toggle mute: plain M (either case via the key value), no modifiers,
 * not auto-repeat, not while typing, and not while the Leave dialog is open (it is modal).
 */
export function shouldHandleMuteKey(
  key: string,
  mods: MuteKeyMods,
  state: { typing: boolean; dialogOpen: boolean },
): boolean {
  if (key !== 'm' && key !== 'M') return false;
  if (mods.ctrl || mods.meta || mods.alt || mods.shift || mods.repeat) return false;
  return !state.typing && !state.dialogOpen;
}

/** Bookkeeping for simultaneous whisper voices: at most `max` active at once. */
export class VoiceCap {
  private active = 0;
  constructor(private readonly max: number) {}

  /** Try to take a slot. Returns false (and changes nothing) when full. */
  acquire(): boolean {
    if (this.active >= this.max) return false;
    this.active++;
    return true;
  }

  /** Free a slot (never below zero). */
  release(): void {
    if (this.active > 0) this.active--;
  }

  /** Currently active voices. */
  get count(): number {
    return this.active;
  }
}
