//
//  Tutorial.ts
//
//  The tutorial: one move at a time on a practice street. Each step waits until
//  you've done it, then moves on to the next. Ported from android/rules/.../Tutorial.kt
//  (itself from skate/Rules/Tutorial.swift).
//

import { Feature, Lane, Level, Theme } from './Level';
import type { Run, RunEvent } from './Run';
import { Trick } from './Tricks';

/** What a step waits for (Kotlin: `TutorialStep.Check`, also reachable as `TutorialStep.Check`). */
export type TutorialCheck =
  /** Pop an ollie and land it. */
  | { readonly kind: 'ollie' }
  /** Get the board this high off the ground. */
  | { readonly kind: 'height'; readonly height: number }
  | { readonly kind: 'laneSwitch' }
  /** Land a kickflip or heelflip. */
  | { readonly kind: 'flip' }
  | { readonly kind: 'grab' }
  /** Land a shove-it or 360 flip. */
  | { readonly kind: 'spin' }
  | { readonly kind: 'grind' }
  /** Switch a grind into a boardslide. */
  | { readonly kind: 'boardslide' }
  | { readonly kind: 'hopOff' }
  /** Get the combo multiplier this high. */
  | { readonly kind: 'combo'; readonly multiplier: number }
  /** Get all the way over something. */
  | { readonly kind: 'clear' };

export const TutorialCheck = {
  Ollie: { kind: 'ollie' } as TutorialCheck,
  Height: (height: number): TutorialCheck => ({ kind: 'height', height }),
  LaneSwitch: { kind: 'laneSwitch' } as TutorialCheck,
  Flip: { kind: 'flip' } as TutorialCheck,
  Grab: { kind: 'grab' } as TutorialCheck,
  Spin: { kind: 'spin' } as TutorialCheck,
  Grind: { kind: 'grind' } as TutorialCheck,
  Boardslide: { kind: 'boardslide' } as TutorialCheck,
  HopOff: { kind: 'hopOff' } as TutorialCheck,
  Combo: (multiplier: number): TutorialCheck => ({ kind: 'combo', multiplier }),
  Clear: { kind: 'clear' } as TutorialCheck,
};

export class TutorialStep {
  static readonly Check = TutorialCheck;
  constructor(readonly text: string, readonly check: TutorialCheck) {}
}

export declare namespace TutorialStep {
  type Check = TutorialCheck;
}

export class Tutorial {
  private _index = 0;
  get index(): number { return this._index; }
  private poppedThisJump = false;

  get current(): TutorialStep | undefined { return Tutorial.steps[this._index]; }
  get isDone(): boolean { return this._index >= Tutorial.steps.length; }

  /** Call with everything the run reports. Returns the step just done, if one was. */
  update(run: Run, events: readonly RunEvent[]): TutorialStep | undefined {
    const step = this.current;
    if (step === undefined) return undefined;
    let done = false;
    for (const event of events) {
      switch (step.check.kind) {
        case 'ollie':
          if (event.kind === 'ollie') this.poppedThisJump = true;
          else if (event.kind === 'landed') done = done || this.poppedThisJump;
          break;
        case 'laneSwitch': if (event.kind === 'laneSwitch') done = true; break;
        case 'flip':
          if (event.kind === 'landedTrick') {
            done = done || event.trick === Trick.Kickflip || event.trick === Trick.Heelflip;
          }
          break;
        case 'grab': if (event.kind === 'landedTrick') done = done || event.trick === Trick.Grab; break;
        case 'spin':
          if (event.kind === 'landedTrick') {
            done = done || event.trick === Trick.ShoveIt || event.trick === Trick.ThreeSixtyFlip;
          }
          break;
        case 'grind': if (event.kind === 'grindStarted') done = true; break;
        case 'boardslide':
          if (event.kind === 'grindSwitched' && event.trick === Trick.Boardslide) done = true;
          break;
        case 'hopOff': if (event.kind === 'popOff') done = true; break;
        case 'clear': if (event.kind === 'cleared') done = true; break;
        default: break;
      }
    }
    const check = step.check;
    switch (check.kind) {
      case 'height': done = run.isAirborne && run.height >= check.height; break;
      case 'combo': done = done || run.combo.multiplier >= check.multiplier; break;
      default: break;
    }
    if (!done) return undefined;
    this._index += 1;
    this.poppedThisJump = false;
    return step;
  }

  static readonly steps: readonly TutorialStep[] = [
    new TutorialStep('TAP TO OLLIE', TutorialCheck.Ollie),
    new TutorialStep('HOLD TO OLLIE HIGHER', TutorialCheck.Height(30.0)),
    new TutorialStep('SWIPE UP OR DOWN: LANES', TutorialCheck.LaneSwitch),
    new TutorialStep('SWIPE SIDEWAYS: KICKFLIP', TutorialCheck.Flip),
    new TutorialStep('OLLIE, TAP IN AIR: GRAB', TutorialCheck.Grab),
    new TutorialStep('AIR SWIPE UP/DOWN: SPIN', TutorialCheck.Spin),
    new TutorialStep('BACK LANE: LAND ON A RAIL', TutorialCheck.Grind),
    new TutorialStep('ON RAIL, SWIPE DOWN: SLIDE', TutorialCheck.Boardslide),
    new TutorialStep('ON A RAIL, TAP: HOP OFF', TutorialCheck.HopOff),
    new TutorialStep('TRICK AGAIN SOON: COMBO X3', TutorialCheck.Combo(3)),
    new TutorialStep('FRONT LANE: JUMP A CONE', TutorialCheck.Clear),
  ];
}

let practiceStreet: Level | undefined;

/** Builds `Level.tutorial` (Kotlin: an extension val on `Level.Companion`). Use `Level.tutorial`. */
export const TutorialStreet = {
  /** The practice street: nothing in the middle lane, rails along the back lane and
   *  cones along the front, over and over, so there's always one coming. */
  tutorial(): Level {
    if (practiceStreet !== undefined) return practiceStreet;
    const features: Feature[] = [];
    for (let repeatIndex = 0; repeatIndex < 40; repeatIndex++) {
      const x = 700 + repeatIndex * 360;
      features.push(Feature.rail(Lane.Back, x, 90.0));
      features.push(Feature.cone(Lane.Front, x + 180));
    }
    practiceStreet = new Level({ id: 'tutorial', name: 'TUTORIAL', theme: Theme.Downtown, length: 15_500.0, features });
    return practiceStreet;
  },
};
