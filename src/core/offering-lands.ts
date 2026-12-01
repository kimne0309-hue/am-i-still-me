/**
 * Pure timing and geometry for T2 "Offering Lands" (motion.md §4). No DOM access.
 * All times are milliseconds measured from the start of T2 unless noted.
 */

/** T2 timeline constants. */
export const T2 = {
  /** Non-chosen offering elements: `outDown` duration and stagger. */
  exitDur: 300,
  exitStagger: 40,
  /** Chosen card exit duration. */
  cardDur: 380,
  /** The portrait fall is launched this long after T2 starts. */
  fallStart: 340,
  /** Extra delay and duration of the fall itself. */
  fallDelay: 60,
  fallDur: 520,
  /** Landing effects. */
  dustCount: 28,
  shakeAmplitude: 4,
  shakeDuration: 260,
  /** Framing entrance, measured from T2 start. */
  titleAt: 400,
  sizeCardsAt: 700,
  sizeCardStep: 90,
  beginAt: 1000,
  gridAt: 950,
} as const;

/** How long the offering scene stays visible (inert) after framing is shown, so exits can finish. */
export const T2_KEEP_MS = 200;

/** T2 time at which the portrait lands: fall start + fall delay + fall duration (920 ms). */
export function landingTime(): number {
  return T2.fallStart + T2.fallDelay + T2.fallDur;
}

/**
 * Convert a T2-relative time into a delay for the framing `arrive`, which starts
 * once the offering `depart` has waited `T2.fallStart` ms. Never negative.
 */
export function arriveDelay(t2Time: number): number {
  return Math.max(0, t2Time - T2.fallStart);
}

/** Delays (ms, relative to the start of framing's `arrive`) for each framing entrance group. */
export interface FramingDelays {
  readonly title: number;
  readonly sizeCardsBase: number;
  readonly sizeCardStep: number;
  readonly begin: number;
  readonly back: number;
  readonly zoom: number;
  readonly grid: number;
}

/** Framing entrance delays for T2. The Back link follows BEGIN by 80 ms; the zoom slider rides with the cards. */
export function framingDelays(): FramingDelays {
  return {
    title: arriveDelay(T2.titleAt),
    sizeCardsBase: arriveDelay(T2.sizeCardsAt),
    sizeCardStep: T2.sizeCardStep,
    begin: arriveDelay(T2.beginAt),
    back: arriveDelay(T2.beginAt + 80),
    zoom: arriveDelay(T2.sizeCardsAt),
    grid: arriveDelay(T2.gridAt),
  };
}

/** The point where the portrait lands: horizontal centre and bottom edge, plus the edge width. */
export interface LandingEdge {
  readonly x: number;
  readonly y: number;
  readonly width: number;
}

/** Geometry of the portrait's bottom edge for a rectangle. */
export function landingEdge(rect: { left: number; top: number; width: number; height: number }): LandingEdge {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height, width: rect.width };
}

/**
 * X positions of `count` dust particles spread evenly along an edge of `width` centred at `x`.
 * Each particle sits in the middle of its own equal-width cell.
 */
export function dustXs(x: number, width: number, count: number): number[] {
  const n = Math.max(0, Math.floor(count));
  const left = x - width / 2;
  return Array.from({ length: n }, (_, i) => left + (width * (i + 0.5)) / n);
}
