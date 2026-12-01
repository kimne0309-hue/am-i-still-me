/** Pure scene → portrait-slot mapping (no DOM). */

import type { AppState } from './state';

/** Portrait wrapper keys: A = main/ghost, B = reassembled, E = empty fog frame. */
export type PortraitKey = 'A' | 'B' | 'E';

/** Slot placeholder names a scene can provide. */
export type SlotName = 'A' | 'B';

/** One visible portrait: which wrapper, which slot it sits in, and its opacity. */
export interface PortraitPlacement {
  readonly key: PortraitKey;
  readonly slot: SlotName;
  readonly opacity: number;
}

/** All wrapper keys, in stacking order (bottom → top). */
export const PORTRAIT_KEYS: readonly PortraitKey[] = ['E', 'A', 'B'];

/** Answer 2 values, as stored in the session. */
export type LayoutAnswer2 = 'ghost' | 'reassembled' | 'neither' | 'both';

/**
 * Which portraits are visible for a scene, in which slot, and at what opacity.
 * Scenes not listed (landing, offering) show no portrait; preparing keeps portrait A in its slot.
 * Verdict uses the single slot A: ghost → A, reassembled → B, both → A plus B at 50%,
 * neither → the empty fog frame E.
 */
export function slotsFor(scene: AppState, answer2?: LayoutAnswer2): readonly PortraitPlacement[] {
  switch (scene) {
    case 'framing':
    case 'preparing':
    case 'ritual':
    case 'question1':
    case 'restoring':
    case 'restored':
      return [{ key: 'A', slot: 'A', opacity: 1 }];
    case 'secondShip':
      return [
        { key: 'A', slot: 'A', opacity: 1 },
        { key: 'B', slot: 'B', opacity: 1 },
      ];
    case 'verdict':
      switch (answer2) {
        case 'reassembled':
          return [{ key: 'B', slot: 'A', opacity: 1 }];
        case 'both':
          return [
            { key: 'A', slot: 'A', opacity: 1 },
            { key: 'B', slot: 'A', opacity: 0.5 },
          ];
        case 'neither':
          return [{ key: 'E', slot: 'A', opacity: 1 }];
        case 'ghost':
        default:
          return [{ key: 'A', slot: 'A', opacity: 1 }];
      }
    default:
      return [];
  }
}
