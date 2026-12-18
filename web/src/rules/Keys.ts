//
//  Keys.ts
//
//  The web version's keyboard controls. Turns key presses into the same four
//  gestures a finger makes (press, hold, release, swipe), so the run can't
//  tell a keyboard from a touch screen. Only in the web version: iOS and
//  Android are touch only.
//
//  - The action key (Space) is the finger: down presses (an ollie on the
//    ground), kept down holds (a higher ollie, or a long grab in the air), up
//    releases (a tap: a grab in the air, hop off a rail).
//  - The arrow keys are swipes, in their direction: change lanes, flip, switch
//    grinds. An arrow while the action key is down is that finger swiping, so
//    Space then Up straight away takes the ollie back and changes lanes, as a
//    quick swipe up does on a phone, and the action key's release then does
//    nothing, as nothing follows a swipe.
//

import { GestureEvent, SwipeDirection } from './Gestures';
import { Tuning } from './Tuning';

/** The keys the game listens to. GameView.ts maps the keyboard onto these. */
export type GameKey = 'up' | 'down' | 'left' | 'right' | 'action' | 'enter';

export function swipeDirection(key: GameKey): SwipeDirection | undefined {
  switch (key) {
    case 'up':
      return SwipeDirection.Up;
    case 'down':
      return SwipeDirection.Down;
    case 'left':
      return SwipeDirection.Left;
    case 'right':
      return SwipeDirection.Right;
    default:
      return undefined;
  }
}

/** Follows the action key the way GestureReader follows a finger. Times are in seconds. */
export class KeyGestures {
  private downAt?: number;
  private swiped = false;
  private holdSent = false;

  get isDown(): boolean {
    return this.downAt !== undefined;
  }

  /** A key went down. Repeats from a key held down should be dropped before here. */
  keyDown(key: GameKey, time: number): GestureEvent[] {
    if (key === 'action' || key === 'enter') {
      if (this.downAt !== undefined) return [];
      this.downAt = time;
      this.swiped = false;
      this.holdSent = false;
      return [GestureEvent.Press];
    }
    const direction = swipeDirection(key);
    if (direction === undefined) return [];
    // A swipe by the finger that's down ends that touch: nothing else follows it.
    if (this.downAt !== undefined) this.swiped = true;
    return [GestureEvent.Swipe(direction)];
  }

  /** Call every frame so a hold is noticed while the key stays down. */
  tick(time: number): GestureEvent[] {
    if (this.downAt === undefined || this.swiped || this.holdSent || time - this.downAt < Tuning.holdThreshold) return [];
    this.holdSent = true;
    return [GestureEvent.Hold];
  }

  keyUp(key: GameKey, time: number): GestureEvent[] {
    if ((key !== 'action' && key !== 'enter') || this.downAt === undefined) return [];
    const events: GestureEvent[] = [];
    if (!this.swiped) {
      events.push(...this.tick(time));
      events.push(GestureEvent.Release(Math.max(0, time - this.downAt)));
    }
    this.downAt = undefined;
    return events;
  }

  /** The page lost focus with the key down: treat it as a release, as a cancelled touch is. */
  cancelled(time: number): GestureEvent[] {
    if (this.downAt === undefined) return [];
    const events = this.swiped ? [] : [GestureEvent.Release(Math.max(0, time - this.downAt))];
    this.downAt = undefined;
    return events;
  }
}
