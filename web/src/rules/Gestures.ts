//
//  Gestures.ts
//
//  Turns one finger's touches into the game's four inputs: press, hold,
//  release and swipe. Knows nothing about skating. Ported from
//  android/rules/.../Gestures.kt (itself from skate/Rules/Gestures.swift).
//

import { Tuning } from './Tuning';

export class SwipeDirection {
  static readonly Up = new SwipeDirection('Up', 0);
  static readonly Down = new SwipeDirection('Down', 1);
  static readonly Left = new SwipeDirection('Left', 2);
  static readonly Right = new SwipeDirection('Right', 3);
  static readonly entries: readonly SwipeDirection[] = [
    SwipeDirection.Up, SwipeDirection.Down, SwipeDirection.Left, SwipeDirection.Right,
  ];
  private constructor(readonly name: string, readonly ordinal: number) {}
  toString(): string { return this.name; }
}

export type GestureEvent =
  /** A finger went down. It may turn into a tap, a hold or a swipe. */
  | { readonly kind: 'press' }
  /** The finger has stayed down past the hold threshold without swiping. */
  | { readonly kind: 'hold' }
  /** The finger came up without swiping. `held` is how long it was down. */
  | { readonly kind: 'release'; readonly held: number }
  /** The finger moved far enough to be a swipe. It fires as soon as the finger has
   *  moved far enough, not when it comes up, and nothing else follows for that touch. */
  | { readonly kind: 'swipe'; readonly direction: SwipeDirection };

export const GestureEvent = {
  Press: { kind: 'press' } as GestureEvent,
  Hold: { kind: 'hold' } as GestureEvent,
  Release: (held: number): GestureEvent => ({ kind: 'release', held }),
  Swipe: (direction: SwipeDirection): GestureEvent => ({ kind: 'swipe', direction }),
};

/** A point on the screen. Gestures use points (CSS pixels on the web), with y growing downward. */
export class Point {
  constructor(readonly x: number, readonly y: number) {}
  equals(other: Point): boolean { return this.x === other.x && this.y === other.y; }
}

/** Follows one touch at a time. Times are in seconds. */
export class GestureReader {
  private start: Point | undefined = undefined;
  private startTime = 0.0;
  private swiped = false;
  private holdSent = false;

  get isTouching(): boolean { return this.start !== undefined; }

  began(point: Point, time: number): GestureEvent[] {
    this.start = point;
    this.startTime = time;
    this.swiped = false;
    this.holdSent = false;
    return [GestureEvent.Press];
  }

  moved(point: Point, time: number): GestureEvent[] {
    void time;
    const start = this.start;
    if (start === undefined) return [];
    if (this.swiped) return [];
    const dx = point.x - start.x;
    const dy = point.y - start.y;
    if (Math.sqrt(dx * dx + dy * dy) < Tuning.swipeDistance) return [];
    this.swiped = true;
    if (Math.abs(dx) > Math.abs(dy)) {
      return [GestureEvent.Swipe(dx > 0 ? SwipeDirection.Right : SwipeDirection.Left)];
    }
    return [GestureEvent.Swipe(dy < 0 ? SwipeDirection.Up : SwipeDirection.Down)];
  }

  /** Call every frame so a hold is noticed while the finger stays still. */
  tick(time: number): GestureEvent[] {
    if (this.start === undefined || this.swiped || this.holdSent || time - this.startTime < Tuning.holdThreshold) return [];
    this.holdSent = true;
    return [GestureEvent.Hold];
  }

  ended(point: Point, time: number): GestureEvent[] {
    if (this.start === undefined) return [];
    const events = this.moved(point, time);
    if (!this.swiped) {
      events.push(...this.tick(time));
      events.push(GestureEvent.Release(Math.max(0.0, time - this.startTime)));
    }
    this.start = undefined;
    return events;
  }

  /** The system took the touch away (the tab lost focus, say). Treat it as a release. */
  cancelled(time: number): GestureEvent[] {
    if (this.start === undefined) return [];
    const events = this.swiped ? [] : [GestureEvent.Release(Math.max(0.0, time - this.startTime))];
    this.start = undefined;
    return events;
  }
}
