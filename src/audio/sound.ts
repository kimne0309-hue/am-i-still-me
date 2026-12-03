/**
 * Synth voices (design §9, R12): click, whisper, tick, thud, crack, whoosh, toll and the drone.
 * Everything is synthesized with Web Audio; there are no audio files. The AudioContext is only
 * created inside a user gesture via {@link unlock}; before that every call is a silent no-op.
 */
import {
  MASTER_GAIN,
  MAX_WHISPERS,
  MUTE_STORAGE_KEY,
  MUTE_TIME_CONSTANT,
  VOICES,
  VoiceCap,
  clampPan,
  resolveMuted,
  shouldCreateContext,
  type Envelope,
} from '../core/audio-model';
import { prefersReducedMotion } from '../motion/animate';
import { setSoundHook, type SoundName, type SoundOptions } from '../ui/transitions/hooks';

declare global {
  interface Window {
    /** Safari < 14.1 constructor. */
    webkitAudioContext?: typeof AudioContext;
  }
}

/** Names accepted by {@link play}. */
export type VoiceName = SoundName;

const FLOOR = 0.0001;
const NOISE_SECONDS = 2;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let muted = initialMuted();
let droneStop: (() => void) | null = null;
const whispers = new VoiceCap(MAX_WHISPERS);
const listeners = new Set<(muted: boolean) => void>();

function readStored(): string | null {
  try {
    return localStorage.getItem(MUTE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function initialMuted(): boolean {
  return resolveMuted(readStored(), typeof location === 'undefined' ? '' : location.search);
}

/** True when sound is muted. */
export function isMuted(): boolean {
  return muted;
}

/** Subscribe to mute changes. Returns an unsubscribe function. */
export function onMuteChange(cb: (muted: boolean) => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** Mute or unmute, persist the choice (try/catch), and ramp the master gain. */
export function setMuted(value: boolean): void {
  muted = value;
  try {
    localStorage.setItem(MUTE_STORAGE_KEY, value ? '1' : '0');
  } catch {
    /* storage unavailable: the choice lasts for this page only */
  }
  applyMasterGain();
  if (!value) {
    // Unmuting is itself a user gesture (button or M key): create the context now if needed.
    if (!ctx) unlock();
    else resumeIfVisible();
  }
  listeners.forEach((cb) => cb(muted));
}

/** Toggle mute and return the new state. */
export function toggleMuted(): boolean {
  setMuted(!muted);
  return muted;
}

function applyMasterGain(): void {
  if (!ctx || !master) return;
  master.gain.setTargetAtTime(muted ? 0 : MASTER_GAIN, ctx.currentTime, MUTE_TIME_CONSTANT);
}

function resumeIfVisible(): void {
  if (!ctx || document.hidden || muted) return;
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
}

/**
 * Create (or resume) the AudioContext. Call inside a user gesture (the BEGIN click).
 * Starts the drone unless reduced motion is on.
 */
export function unlock(): void {
  try {
    if (!ctx) {
      if (!shouldCreateContext(muted, false)) return;
      const Ctor = window.AudioContext ?? window.webkitAudioContext;
      if (!Ctor) return;
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : MASTER_GAIN;
      master.connect(ctx.destination);
      noise = makeNoise(ctx);
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    startDrone();
  } catch {
    /* audio is optional: never break the ritual */
  }
}

function makeNoise(c: AudioContext): AudioBuffer {
  const len = Math.floor(c.sampleRate * NOISE_SECONDS);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

/** Envelope node: 0 → peak (linear attack) → ~0 (exponential release), starting at `t`. */
function envelope(c: AudioContext, env: Envelope, t: number): GainNode {
  const g = c.createGain();
  g.gain.setValueAtTime(FLOOR, t);
  g.gain.linearRampToValueAtTime(env.peak, t + env.attack);
  g.gain.exponentialRampToValueAtTime(FLOOR, t + env.attack + env.release);
  return g;
}

/** Disconnect every node once `src` ends. */
function cleanup(src: AudioScheduledSourceNode, nodes: readonly AudioNode[], extra?: () => void): void {
  src.onended = () => {
    nodes.forEach((n) => n.disconnect());
    src.disconnect();
    extra?.();
  };
}

/** Optional panner → master; returns the node to connect into. */
function outputFor(c: AudioContext, m: GainNode, pan: number | undefined, nodes: AudioNode[]): AudioNode {
  if (pan === undefined || typeof c.createStereoPanner !== 'function') return m;
  const p = c.createStereoPanner();
  p.pan.value = clampPan(pan);
  p.connect(m);
  nodes.push(p);
  return p;
}

function noiseSource(c: AudioContext, buf: AudioBuffer, t: number, dur: number): AudioBufferSourceNode {
  const s = c.createBufferSource();
  s.buffer = buf;
  s.start(t, Math.random() * (NOISE_SECONDS - dur - 0.05));
  s.stop(t + dur + 0.05);
  return s;
}

function sweepOsc(c: AudioContext, from: number, to: number, dur: number, t: number): OscillatorNode {
  const o = c.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + dur);
  return o;
}

function playTone(c: AudioContext, m: GainNode, v: typeof VOICES.click | typeof VOICES.thud, t: number): void {
  const o = sweepOsc(c, v.fromHz, v.toHz, v.dur, t);
  const g = envelope(c, v.env, t);
  o.connect(g);
  g.connect(m);
  o.start(t);
  o.stop(t + v.env.attack + v.env.release + 0.02);
  cleanup(o, [g]);
}

function playNoiseFilter(
  c: AudioContext,
  m: GainNode,
  buf: AudioBuffer,
  t: number,
  type: BiquadFilterType,
  freq: number,
  env: Envelope,
  q = 1,
  out?: AudioNode,
  nodes: AudioNode[] = [],
  extra?: () => void,
): BiquadFilterNode {
  const dur = env.attack + env.release;
  const s = noiseSource(c, buf, t, dur);
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = envelope(c, env, t);
  s.connect(f);
  f.connect(g);
  g.connect(out ?? m);
  cleanup(s, [f, g, ...nodes], extra);
  return f;
}

/** Play one voice. No-op before {@link unlock}, while muted, or while the context is not running. */
export function play(name: VoiceName, opts: SoundOptions = {}): void {
  const c = ctx;
  const m = master;
  const buf = noise;
  if (!c || !m || !buf || muted || c.state !== 'running') return;
  try {
    const t = c.currentTime;
    switch (name) {
      case 'click':
        playTone(c, m, VOICES.click, t);
        break;
      case 'thud':
        playTone(c, m, VOICES.thud, t);
        break;
      case 'tick':
        playNoiseFilter(c, m, buf, t, 'highpass', VOICES.tick.highpassHz, VOICES.tick.env);
        break;
      case 'crack':
        playNoiseFilter(c, m, buf, t, 'highpass', VOICES.crack.highpassHz, VOICES.crack.env);
        playTone(c, m, VOICES.thud, t);
        break;
      case 'whisper': {
        if (!whispers.acquire()) return;
        const v = VOICES.whisper;
        const nodes: AudioNode[] = [];
        const out = outputFor(c, m, opts.pan, nodes);
        const hz = v.bandLowHz + Math.random() * (v.bandHighHz - v.bandLowHz);
        playNoiseFilter(c, m, buf, t, 'bandpass', hz, v.env, v.q, out, nodes, () => whispers.release());
        break;
      }
      case 'whoosh': {
        const v = VOICES.whoosh;
        const f = playNoiseFilter(c, m, buf, t, 'bandpass', v.fromHz, v.env, v.q);
        f.frequency.setValueAtTime(v.fromHz, t);
        f.frequency.exponentialRampToValueAtTime(v.toHz, t + v.dur);
        break;
      }
      case 'toll':
        playToll(c, m, t);
        break;
    }
  } catch {
    /* a failed voice must never break the ritual */
  }
}

function playToll(c: AudioContext, m: GainNode, t: number): void {
  const v = VOICES.toll;
  for (const p of v.partials) {
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.value = p.hz;
    const g = c.createGain();
    g.gain.setValueAtTime(p.gain, t);
    g.gain.exponentialRampToValueAtTime(FLOOR, t + v.decay);
    o.connect(g);
    g.connect(m);
    o.start(t);
    o.stop(t + v.decay + 0.05);
    cleanup(o, [g]);
  }
}

/** Start the ambient drone (idempotent). Does nothing before unlock or in reduced motion. */
export function startDrone(): void {
  const c = ctx;
  const m = master;
  if (!c || !m || droneStop || prefersReducedMotion()) return;
  const d = VOICES.drone;
  const t = c.currentTime;
  const oscs: OscillatorNode[] = d.sines.map((hz) => {
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.value = hz;
    return o;
  });
  const tri = c.createOscillator();
  tri.type = 'triangle';
  tri.frequency.value = d.triangleHz;
  oscs.push(tri);
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = d.lowpassHz;
  const lfo = c.createOscillator();
  lfo.frequency.value = d.lfoHz;
  const lfoGain = c.createGain();
  lfoGain.gain.value = d.lfoDepthHz;
  lfo.connect(lfoGain);
  lfoGain.connect(lp.frequency);
  const g = c.createGain();
  g.gain.setValueAtTime(FLOOR, t);
  g.gain.linearRampToValueAtTime(d.gain, t + d.fadeIn);
  oscs.forEach((o) => {
    o.connect(lp);
    o.start(t);
  });
  lfo.start(t);
  lp.connect(g);
  g.connect(m);
  droneStop = () => {
    const now = c.currentTime;
    g.gain.cancelScheduledValues(now);
    g.gain.setTargetAtTime(0, now, 0.15);
    const end = now + 1;
    [...oscs, lfo].forEach((o) => o.stop(end));
    cleanup(lfo, [lp, g, lfoGain, ...oscs]);
  };
}

/** Fade out and stop the drone. */
export function stopDrone(): void {
  droneStop?.();
  droneStop = null;
}

/**
 * Wire the engine: register the sound hook and the visibility handler (suspend when hidden,
 * resume when visible unless muted). Returns the BEGIN-click unlock function for the landing screen.
 */
export function installSound(): () => void {
  setSoundHook((name, options) => play(name, options));
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) {
      if (ctx.state === 'running') void ctx.suspend().catch(() => undefined);
    } else {
      resumeIfVisible();
    }
  });
  return unlock;
}
