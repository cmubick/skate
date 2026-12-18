//
//  keys.test.ts
//
//  The web version's keyboard controls: Space and the arrow keys make the same
//  gestures a finger does, so a keyboard plays the same game.
//

import { describe, expect, test } from 'vitest';
import { GestureEvent, SwipeDirection } from '../src/rules/Gestures';
import { KeyGestures } from '../src/rules/Keys';
import { Tuning } from '../src/rules/Tuning';
import { Level } from '../src/rules/Level';
import { Run, SkaterState } from '../src/rules/Run';
import type { GameKey } from '../src/rules/Keys';

describe('KeyGestures', () => {
  test('space down presses, and up straight away is a tap', () => {
    const keys = new KeyGestures();
    expect(keys.keyDown('action', 1)).toEqual([GestureEvent.Press]);
    const events = keys.keyUp('action', 1.05);
    expect(events).toHaveLength(1);
    expect(events[0].kind).toBe('release');
    expect(events[0].kind === 'release' && events[0].held).toBeCloseTo(0.05, 9);
    expect(keys.isDown).toBe(false);
  });

  test('space kept down past the hold threshold holds, once', () => {
    const keys = new KeyGestures();
    keys.keyDown('action', 0);
    expect(keys.tick(Tuning.holdThreshold / 2)).toEqual([]);
    expect(keys.tick(Tuning.holdThreshold)).toEqual([GestureEvent.Hold]);
    expect(keys.tick(1)).toEqual([]);
    expect(keys.keyUp('action', 1)).toEqual([GestureEvent.Release(1)]);
  });

  test('a release noticed late still sends the hold first, as a finger does', () => {
    const keys = new KeyGestures();
    keys.keyDown('action', 0);
    expect(keys.keyUp('action', 0.5)).toEqual([GestureEvent.Hold, GestureEvent.Release(0.5)]);
  });

  test('arrows are swipes in their direction', () => {
    const keys = new KeyGestures();
    expect(keys.keyDown('up', 0)).toEqual([GestureEvent.Swipe(SwipeDirection.Up)]);
    expect(keys.keyDown('down', 0)).toEqual([GestureEvent.Swipe(SwipeDirection.Down)]);
    expect(keys.keyDown('left', 0)).toEqual([GestureEvent.Swipe(SwipeDirection.Left)]);
    expect(keys.keyDown('right', 0)).toEqual([GestureEvent.Swipe(SwipeDirection.Right)]);
    expect(keys.keyUp('left', 0.1)).toEqual([]);
  });

  test('an arrow while space is down is that finger swiping: nothing follows it', () => {
    const keys = new KeyGestures();
    keys.keyDown('action', 0);
    expect(keys.keyDown('up', 0.05)).toEqual([GestureEvent.Swipe(SwipeDirection.Up)]);
    expect(keys.tick(1)).toEqual([]);
    expect(keys.keyUp('action', 1)).toEqual([]);
    // The next press starts afresh.
    expect(keys.keyDown('action', 2)).toEqual([GestureEvent.Press]);
  });

  test('a second press while space is down is ignored', () => {
    const keys = new KeyGestures();
    keys.keyDown('action', 0);
    expect(keys.keyDown('enter', 0.01)).toEqual([]);
  });

  test('losing focus with space down releases it', () => {
    const keys = new KeyGestures();
    keys.keyDown('action', 0);
    expect(keys.cancelled(0.3)).toEqual([GestureEvent.Release(0.3)]);
    expect(keys.cancelled(0.4)).toEqual([]);
  });
});

describe('keys drive a run as a finger does', () => {
  const step = 1 / 120;

  /** A run on the tutorial street, rolling, with its keys. */
  function start() {
    const run = new Run(Level.tutorial);
    const keys = new KeyGestures();
    let time = 0;
    const roll = (seconds: number) => {
      for (let t = 0; t < seconds; t += step) {
        time += step;
        for (const g of keys.tick(time)) run.handle(g);
        run.step(step);
      }
    };
    const down = (key: GameKey) => keys.keyDown(key, time).forEach((g) => run.handle(g));
    const up = (key: GameKey) => keys.keyUp(key, time).forEach((g) => run.handle(g));
    return { run, roll, down, up };
  }

  test('a tap of space ollies; holding it goes higher', () => {
    const tapped = start();
    tapped.down('action');
    tapped.roll(step);
    tapped.up('action');
    let tapTop = 0;
    for (let i = 0; i < 120; i++) {
      tapped.roll(step);
      tapTop = Math.max(tapTop, tapped.run.height);
    }
    const held = start();
    held.down('action');
    let heldTop = 0;
    for (let i = 0; i < 120; i++) {
      held.roll(step);
      heldTop = Math.max(heldTop, held.run.height);
    }
    held.up('action');
    expect(tapTop).toBeGreaterThan(Tuning.ollieHeight * 0.8);
    expect(heldTop).toBeGreaterThan(tapTop + 10);
  });

  test('an arrow on the ground changes lanes without an ollie', () => {
    const { run, roll, down } = start();
    const before = run.lane;
    const target = before.up ?? before.down!;
    down(target === before.up ? 'up' : 'down');
    roll(0.5);
    expect(run.lane).toBe(target);
    expect(run.state).toBe(SkaterState.Rolling);
  });

  test('space then up straight away takes the ollie back and changes lanes', () => {
    const { run, roll, down, up } = start();
    const before = run.lane;
    const goingUp = before.up !== undefined;
    down('action');
    roll(0.05);
    down(goingUp ? 'up' : 'down');
    up('action');
    roll(0.5);
    expect(run.lane).toBe(goingUp ? before.up : before.down);
    expect(run.state).toBe(SkaterState.Rolling);
  });

  test('left on the ground ollies straight into a kickflip', () => {
    const { run, roll, down } = start();
    down('left');
    roll(step);
    expect(run.state).toBe(SkaterState.Airborne);
    expect(run.airTrick?.trick.displayName).toBe('KICKFLIP');
  });
});
