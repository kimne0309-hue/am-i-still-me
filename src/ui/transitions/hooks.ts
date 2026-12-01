/**
 * Plug-in points for effects owned by later tasks: particles (task 27, render/fx.ts)
 * and synthesized sound (task 36, audio/sound.ts). Until they register, both are no-ops.
 */

/** Names of the synthesized voices (design.md §9). */
export type SoundName = 'click' | 'whisper' | 'tick' | 'thud' | 'crack' | 'whoosh' | 'toll';

type DustHook = (x: number, y: number, width: number, count: number) => void;
/** Optional parameters of a sound. */
export interface SoundOptions {
  /** Stereo pan, −1 (left) … 1 (right). */
  pan?: number;
}

type SoundHook = (name: SoundName, options?: SoundOptions) => void;

let dustHook: DustHook | null = null;
let soundHook: SoundHook | null = null;

/** Register the dust emitter (task 27). Pass null to unregister. */
export function setDustHook(hook: DustHook | null): void {
  dustHook = hook;
}

/** Register the sound player (task 36). Pass null to unregister. */
export function setSoundHook(hook: SoundHook | null): void {
  soundHook = hook;
}

/** Emit `count` dust particles along a horizontal edge of `width` centred at (x, y), in viewport pixels. */
export function dust(x: number, y: number, width: number, count: number): void {
  dustHook?.(x, y, width, count);
}

/** Play a synthesized sound (no-op until the audio engine registers). */
export function sound(name: SoundName, options?: SoundOptions): void {
  soundHook?.(name, options);
}
