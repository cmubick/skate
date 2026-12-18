//
//  Haptics.ts
//
//  A tap on every pop, a snap on every landing, a buzz along every grind and a
//  thud on every bail. Ported from android/.../haptics/Haptics.kt (itself from
//  skate/UI/Haptics.swift).
//
//  Web: uses `navigator.vibrate`, which only some browsers have (Chrome on
//  Android). Everywhere else (iPhone Safari, desktops) every call does nothing.
//  The web can't set a strength, so each kind of tap is a short buzz of its own
//  length, and the double taps are little patterns. Browsers refuse to vibrate
//  before the player has touched or pressed something, so nothing is tried until then.
//

/** Whether the page has had a tap, click or key press yet (where the browser can't say itself). */
let activated = false;

let grinding = false;
let grindTimer: ReturnType<typeof setTimeout> | undefined;

/** The grind buzz: a knock, then short pulses, re-sent while the grind lasts. */
const grindPattern: number[] = [25, 40];
for (let index = 0; index < 100; index++) grindPattern.push(10, 40);

function canVibrate(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
  const activation = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  return activation ? activation.hasBeenActive : activated;
}

function vibrate(pattern: number | number[]): void {
  if (!canVibrate()) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // A browser that refuses to vibrate plays without it.
  }
}

/** One tap, or a tap and a second one after a gap. While the grind buzz is on,
 *  a tap would cancel it: the buzz says enough. */
function tap(pattern: number | number[]): void {
  if (grinding) return;
  vibrate(pattern);
}

export const Haptics = {
  /** Android sets up the motor here. Web: nothing to set up. */
  setUp(): void {},

  /** Web: the page has had a tap, click or key press, so the browser will let it vibrate. */
  userActivated(): void {
    activated = true;
  },

  /** Call when a run starts. (Nothing to warm up.) */
  prepare(): void {},

  /** The board popping off the ground. */
  pop(charged: boolean): void {
    tap(charged ? 12 : 8);
  },

  /** Switching lanes or grind type. */
  tick(): void {
    tap(6);
  },

  /** Wheels back on the ground. A perfect landing hits harder. */
  land(perfect: boolean): void {
    tap(perfect ? [15, 55, 10] : 12);
  },

  bail(): void {
    tap([30, 80, 20]);
  },

  finish(): void {
    tap([12, 98, 15]);
  },

  /** A steady buzz for as long as you're on a rail. */
  startGrind(): void {
    if (grinding) return;
    grinding = true;
    if (!canVibrate()) return;
    const buzz = (): void => {
      if (!grinding) return;
      vibrate(grindPattern);
      // The pattern lasts about five seconds; send it again before it runs out.
      grindTimer = setTimeout(buzz, 4500);
    };
    buzz();
  },

  /** Safe to call any time, even when nothing is buzzing. */
  stopGrind(): void {
    if (!grinding) return;
    grinding = false;
    if (grindTimer !== undefined) clearTimeout(grindTimer);
    grindTimer = undefined;
    vibrate(0);
  },
};
