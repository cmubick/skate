//
//  rules.test.ts
//
//  The rules' tests, ported from android/rules/src/test/.../SkateTests.kt (itself
//  from skateTests/skateTests.swift): the same suites, the same tests, the same
//  numbers. Tests of the drawing and sound are in their own files.
//

import { isDeepStrictEqual } from 'node:util';
import { describe, expect, test } from 'vitest';
import { ColorChoice, Outfit, SkaterKind } from '../src/rules/Characters';
import { City } from '../src/rules/Cities';
import { GestureEvent, GestureReader, Point, SwipeDirection } from '../src/rules/Gestures';
import { Goal, GoalTracker } from '../src/rules/Goals';
import { Feature, FeatureStyle, Gap, Lane, Level, LetterPickup, Theme } from '../src/rules/Level';
import { PixelFont } from '../src/rules/PixelFont';
import { PixelLayout, Size } from '../src/rules/PixelLayout';
import { MemoryStore, Progress } from '../src/rules/Progress';
import { BailReason, Run, RunEvent, SkaterState } from '../src/rules/Run';
import { rounded, strideDoubles, toInt } from '../src/rules/SwiftMath';
import { Combo, Trick } from '../src/rules/Tricks';
import { Tuning } from '../src/rules/Tuning';
import { Tutorial } from '../src/rules/Tutorial';

const step = 1.0 / 120;

/** An empty street, or one with just the features (and letters) given. */
function street(options: {
  features?: readonly Feature[];
  letters?: readonly LetterPickup[];
  length?: number;
  acceleration?: number;
  maxSpeed?: number;
} = {}): Level {
  return new Level({
    id: 'test', name: 'TEST', theme: Theme.Downtown, length: options.length ?? 5000.0,
    features: options.features ?? [], letters: options.letters ?? [],
    startX: 0.0, startLane: Lane.Middle, acceleration: options.acceleration ?? 0.0,
    maxSpeed: options.maxSpeed ?? Tuning.maxSpeed,
  });
}

/** Steps the run until `done` is true, collecting what happened. Gives up after `limit` seconds. */
function play(
  run: Run,
  done: (run: Run) => boolean,
  options: { limit?: number; onStep?: (run: Run, time: number) => void } = {},
): RunEvent[] {
  const limit = options.limit ?? 5.0;
  const events: RunEvent[] = [];
  let time = 0.0;
  while (!done(run) && time < limit) {
    events.push(...run.step(step));
    time += step;
    options.onStep?.(run, time);
  }
  return events;
}

/** Where a tapped ollie from x = 0 reaches its peak, so tests can put things just past it. */
function ollieTopX(): number {
  const liftOff = Math.sqrt(2 * Tuning.gravity * Tuning.ollieHeight);
  return rounded(Tuning.startSpeed * liftOff / Tuning.gravity);
}

function tap(run: Run): RunEvent[] {
  return [...run.handle(GestureEvent.Press), ...run.handle(GestureEvent.Release(0.05))];
}

/** Plays on until the skater is rolling and the combo has banked. */
function rollUntilBanked(run: Run): RunEvent[] {
  return play(run, (it) => it.state === SkaterState.Rolling && it.comboLinkLeft === undefined);
}

function banked(events: readonly RunEvent[]): number[] {
  return events.flatMap((it) => (it.kind === 'banked' ? [it.points] : []));
}

function isBail(event: RunEvent): boolean { return event.kind === 'bail'; }

function isBailedNow(run: Run): boolean { return run.state.kind === 'bailed'; }

function swipe(direction: SwipeDirection): GestureEvent { return GestureEvent.Swipe(direction); }

/** Kotlin's `x in list` and `list.indexOf(x)` for data classes: equal by value. */
function has(events: readonly RunEvent[], event: RunEvent): boolean {
  return events.some((it) => isDeepStrictEqual(it, event));
}

function indexOf(events: readonly RunEvent[], event: RunEvent): number {
  return events.findIndex((it) => isDeepStrictEqual(it, event));
}

describe('GestureTests', () => {
  test('quickTapIsPressThenRelease', () => {
    const reader = new GestureReader();
    expect(reader.began(new Point(0.0, 0.0), 0.0)).toEqual([GestureEvent.Press]);
    expect(reader.tick(0.05)).toEqual([]);
    expect(reader.ended(new Point(3.0, 2.0), 0.08)).toEqual([GestureEvent.Release(0.08)]);
  });

  test('holdingStillSendsHoldOnce', () => {
    const reader = new GestureReader();
    reader.began(new Point(0.0, 0.0), 0.0);
    expect(reader.tick(0.2)).toEqual([GestureEvent.Hold]);
    expect(reader.tick(0.3)).toEqual([]);
    expect(reader.ended(new Point(0.0, 0.0), 0.4)).toEqual([GestureEvent.Release(0.4)]);
  });

  test('swipesFireOnceAndUseScreenDirections', () => {
    const reader = new GestureReader();
    reader.began(new Point(100.0, 100.0), 0.0);
    expect(reader.moved(new Point(100.0, 90.0), 0.02)).toEqual([]);
    // The screen's y grows downward, so moving the finger up the screen is a swipe up.
    expect(reader.moved(new Point(102.0, 60.0), 0.04)).toEqual([swipe(SwipeDirection.Up)]);
    expect(reader.moved(new Point(102.0, 20.0), 0.06)).toEqual([]);
    expect(reader.ended(new Point(102.0, 20.0), 0.08)).toEqual([]);

    reader.began(new Point(100.0, 100.0), 1.0);
    expect(reader.moved(new Point(60.0, 110.0), 1.03)).toEqual([swipe(SwipeDirection.Left)]);
  });

  test('pixelLayoutUsesWholePixels', () => {
    // An iPhone on its side: 874 x 402 points at 3x.
    const phone = new PixelLayout(new Size(874.0, 402.0), 3.0);
    expect(phone.scale).toBe(12);
    expect(phone.gameSize.equals(new Size(218.0, 100.0))).toBe(true);
    expect(phone.frame.width * 3).toBe(phone.gameSize.width * 12);

    // An iPad is squarer, so it shows more sky rather than less street.
    const pad = new PixelLayout(new Size(1376.0, 1032.0), 2.0);
    expect(pad.gameSize.width >= PixelLayout.minimumSize.width).toBe(true);
    expect(pad.gameSize.height > PixelLayout.minimumSize.height).toBe(true);

    // An Android phone on its side, measured in screen pixels.
    const android = new PixelLayout(new Size(2400.0, 1080.0), 1.0);
    expect(android.scale).toBe(11);
    expect(android.gameSize.equals(new Size(218.0, 98.0))).toBe(true);
  });
});

describe('ComboTests', () => {
  test('multiplierCountsTricks', () => {
    const combo = new Combo();
    combo.add(Trick.Ollie);
    combo.add(Trick.Kickflip);
    expect(combo.multiplier).toBe(2);
    expect(combo.total).toBe((50 + 150) * 2);
    expect(combo.text()).toBe('OLLIE + KICKFLIP');
  });

  test('longCombosShowTheLatestTricks', () => {
    const combo = new Combo();
    [Trick.Ollie, Trick.Kickflip, Trick.FiftyFifty, Trick.Heelflip].forEach((it) => combo.add(it));
    expect(combo.text()).toBe('... + KICKFLIP + 50-50 + HEELFLIP');
  });
});

describe('RunTests', () => {
  test('tapOllieLandsCleanAndBanks', () => {
    const run = new Run(street());
    expect(tap(run)).toEqual([RunEvent.Ollie(false)]);
    expect(run.isAirborne).toBe(true);
    const events = rollUntilBanked(run);
    expect(has(events, RunEvent.Landed(false))).toBe(true);
    expect(banked(events)).toEqual([50]);
    expect(run.score).toBe(50);
    expect(run.speed > Tuning.startSpeed).toBe(true);
  });

  test('theOlliePopsTheMomentTheFingerGoesDown', () => {
    const run = new Run(street());
    expect(run.handle(GestureEvent.Press)).toEqual([RunEvent.Ollie(false)]);
    expect(run.isAirborne).toBe(true);
  });

  test('keepingTheFingerDownGoesHigher', () => {
    function peak(held: number): number {
      const run = new Run(street());
      run.handle(GestureEvent.Press);
      let highest = 0.0;
      let released = false;
      play(run, (r) => {
        highest = Math.max(highest, r.height);
        return r.state === SkaterState.Rolling;
      }, {
        onStep: (r, time) => {
          if (!released && time >= held) {
            released = true;
            r.handle(GestureEvent.Release(held));
          }
        },
      });
      return highest;
    }
    const tapped = peak(0.0);
    const half = peak(0.2);
    const full = peak(1.0);
    expect(Math.abs(tapped - Tuning.ollieHeight) < 2).toBe(true);
    expect(half > tapped + 5 && half < full - 5).toBe(true);
    expect(Math.abs(full - Tuning.chargedOllieHeight) < 2).toBe(true);
  });

  test('aQuickUpSwipeChangesLanesInsteadOfOllieing', () => {
    const run = new Run(street());
    run.handle(GestureEvent.Press);
    run.step(0.05);
    expect(run.handle(swipe(SwipeDirection.Up))).toEqual([RunEvent.LaneSwitch(Lane.Back)]);
    expect(run.combo.isEmpty).toBe(true);
    const events = play(run, (it) => it.state === SkaterState.Rolling);
    expect(run.lane).toBe(Lane.Back);
    expect(run.score).toBe(0);
    expect(run.speed).toBe(Tuning.startSpeed);
    expect(banked(events)).toEqual([]);
  });

  test('aLateUpSwipeIsAFlipNotALaneChange', () => {
    const run = new Run(street());
    run.handle(GestureEvent.Press);
    run.step(0.3);
    expect(run.handle(swipe(SwipeDirection.Up))).toEqual([RunEvent.TrickStarted(Trick.flip(SwipeDirection.Up))]);
    expect(run.lane).toBe(Lane.Middle);
  });

  test('pressingJustBeforeTouchdownPopsAgainOnLanding', () => {
    const run = new Run(street());
    tap(run);
    play(run, (it) => it.verticalSpeed < 0 && it.height < 3);
    run.handle(GestureEvent.Press);
    const events = play(run, (it) => it.verticalSpeed > 0 && it.height > 1);
    const landed = indexOf(events, RunEvent.Landed(false));
    const popped = indexOf(events, RunEvent.Ollie(false));
    expect(landed >= 0 && popped >= 0 && landed < popped).toBe(true);
    expect(run.isAirborne).toBe(true);
  });

  test('theRunRemembersItsBestCombo', () => {
    const run = new Run(street());
    run.handle(swipe(SwipeDirection.Left));
    rollUntilBanked(run);
    const kickflipCombo = run.bestCombo;
    expect(kickflipCombo).toBe((50 + 150) * 2);
    expect(run.bestComboTricks).toBe('OLLIE + KICKFLIP');
    // A smaller one after doesn't replace it.
    tap(run);
    rollUntilBanked(run);
    expect(run.score).toBe(kickflipCombo + 50);
    expect(run.bestCombo).toBe(kickflipCombo);
    expect(run.bestComboTricks).toBe('OLLIE + KICKFLIP');
  });

  test('kickflipLandedCleanScoresTheCombo', () => {
    const run = new Run(street());
    tap(run);
    run.step(0.02);
    expect([...run.handle(GestureEvent.Press), ...run.handle(swipe(SwipeDirection.Left))])
      .toEqual([RunEvent.TrickStarted(Trick.Kickflip)]);
    const events = play(run, (it) => it.state === SkaterState.Rolling);
    expect((banked([...events, ...rollUntilBanked(run)])[0] ?? 0) >= 400).toBe(true);
  });

  test('flippingTooLateIsABail', () => {
    const run = new Run(street());
    tap(run);
    // Wait until just before touchdown, then flip.
    play(run, (it) => it.verticalSpeed < 0 && it.height < 3);
    run.handle(GestureEvent.Press);
    run.handle(swipe(SwipeDirection.Up));
    const events = play(run, (it) => it.state !== SkaterState.Airborne);
    expect(has(events, RunEvent.Bail(BailReason.MidTrick))).toBe(true);
    expect(run.score).toBe(0);
    expect(run.combo.isEmpty).toBe(true);
  });

  test('holdingAGrabThroughLandingIsABail', () => {
    const run = new Run(street());
    tap(run);
    run.handle(GestureEvent.Press);
    run.handle(GestureEvent.Hold);
    expect(run.isHoldingGrab).toBe(true);
    const events = play(run, (it) => it.state !== SkaterState.Airborne);
    expect(has(events, RunEvent.Bail(BailReason.HoldingGrab))).toBe(true);
  });

  test('rollingIntoAConeIsABail', () => {
    const run = new Run(street({ features: [Feature.cone(Lane.Middle, 60.0)] }));
    const events = play(run, isBailedNow);
    expect(has(events, RunEvent.Bail(BailReason.Crashed))).toBe(true);
    // Gets back up past the cone.
    play(run, (it) => it.state === SkaterState.Rolling);
    expect(run.state).toBe(SkaterState.Rolling);
    expect(run.x > 60 + 7).toBe(true);
  });

  test('conesInOtherLanesDontMatter', () => {
    const run = new Run(street({ features: [Feature.cone(Lane.Front, 60.0), Feature.cone(Lane.Back, 80.0)] }));
    const events = play(run, (it) => it.x > 200, { limit: 2.0 });
    expect(events.some(isBail)).toBe(false);
  });

  test('switchingLanesStopsAtTheEdges', () => {
    const run = new Run(street());
    expect(run.handle(swipe(SwipeDirection.Down))).toEqual([RunEvent.LaneSwitch(Lane.Front)]);
    expect(run.handle(swipe(SwipeDirection.Down))).toEqual([]);
    expect(run.lane).toBe(Lane.Front);
    run.handle(swipe(SwipeDirection.Up));
    run.handle(swipe(SwipeDirection.Up));
    expect(run.lane).toBe(Lane.Back);
    play(run, (it) => it.drawnLane === 0.0, { limit: 1.0 });
    expect(run.drawnLane).toBe(0.0);
  });

  test('landingOnARailGrindsAndRunningOffTheEndBanks', () => {
    // A rail that starts just past the top of the ollie, so the board comes down on it.
    const run = new Run(street({ features: [Feature.rail(Lane.Middle, ollieTopX() + Tuning.skaterHalfWidth, 100.0)] }));
    tap(run);
    const toRail = play(run, (it) => it.isGrinding);
    expect(has(toRail, RunEvent.GrindStarted(Trick.FiftyFifty))).toBe(true);
    const rest = rollUntilBanked(run);
    expect(has(rest, RunEvent.GrindEnded)).toBe(true);
    // Ollie plus the grind's base and per-second points, times two.
    expect((banked(rest)[0] ?? 0) > (50 + 100) * 2).toBe(true);
  });

  test('swipingDownOnARailSwitchesToABoardslideAndBack', () => {
    const run = new Run(street({ features: [Feature.rail(Lane.Middle, ollieTopX() + Tuning.skaterHalfWidth, 300.0)] }));
    tap(run);
    play(run, (it) => it.isGrinding);
    expect(run.handle(swipe(SwipeDirection.Down))).toEqual([RunEvent.GrindSwitched(Trick.Boardslide)]);
    expect(run.state).toEqual(SkaterState.Grinding(0, Trick.Boardslide));
    expect(run.handle(swipe(SwipeDirection.Down))).toEqual([RunEvent.GrindSwitched(Trick.FiftyFifty)]);
  });

  test('tappingOnARailPopsOffAndKeepsTheCombo', () => {
    const run = new Run(street({ features: [Feature.rail(Lane.Middle, ollieTopX() + Tuning.skaterHalfWidth, 300.0)] }));
    tap(run);
    play(run, (it) => it.isGrinding);
    // Hopping off ends the grind, so the rumble and grind sound stop.
    expect(tap(run)).toEqual([RunEvent.GrindEnded, RunEvent.PopOff]);
    expect(run.isAirborne).toBe(true);
    expect(run.combo.multiplier).toBe(2);
  });

  test('comingDownOnAPlanterIsABail', () => {
    // Low enough to clear on the way up, right where the ollie comes down.
    const run = new Run(street({ features: [Feature.planter(Lane.Middle, ollieTopX(), 60.0, Tuning.ollieHeight - 6)] }));
    tap(run);
    const events = play(run, (it) => it.state !== SkaterState.Airborne);
    expect(has(events, RunEvent.Bail(BailReason.LandedOnBlock))).toBe(true);
  });

  test('crossingTheFinishEndsTheRun', () => {
    const run = new Run(street({ length: 100.0 }));
    const events = play(run, (it) => it.isFinished);
    expect(has(events, RunEvent.Finished(0))).toBe(true);
    expect(run.step(step)).toEqual([]);
    expect(tap(run)).toEqual([]);
  });

  test('swipingSidewaysOnTheGroundKickflips', () => {
    const run = new Run(street());
    expect([...run.handle(GestureEvent.Press), ...run.handle(swipe(SwipeDirection.Left))])
      .toEqual([RunEvent.Ollie(false), RunEvent.TrickStarted(Trick.Kickflip)]);
    const events = rollUntilBanked(run);
    expect(banked(events)).toEqual([(50 + 150) * 2]);

    const other = new Run(street());
    expect(other.handle(swipe(SwipeDirection.Right)))
      .toEqual([RunEvent.Ollie(false), RunEvent.TrickStarted(Trick.Heelflip)]);
  });

  // Clearing things

  test('ollieingOverAConeEarnsItsPoints', () => {
    const cone = Feature.cone(Lane.Middle, 20.0);
    const run = new Run(street({ features: [cone] }));
    tap(run);
    const events = rollUntilBanked(run);
    expect(has(events, RunEvent.Cleared(FeatureStyle.Cone, 1.0, toInt(cone.clearPoints)))).toBe(true);
    expect(run.score).toBe(50 + toInt(cone.clearPoints));
  });

  test('biggerAndMovingThingsAndHarderTricksAreWorthMore', () => {
    const cone = Feature.cone(Lane.Middle, 0.0);
    const planter = Feature.planter(Lane.Middle, 0.0);
    const walker = Feature.pedestrian(Lane.Middle, 0.0);
    const car = Feature.car(Lane.Middle, 0.0);
    const parkedCar = Feature.brokenCar(Lane.Middle, 0.0);
    expect(planter.clearPoints > cone.clearPoints).toBe(true);
    expect(walker.clearPoints > planter.clearPoints).toBe(true);
    expect(car.clearPoints > parkedCar.clearPoints * 1.5).toBe(true);
    expect(Trick.Grab.clearStyle > Trick.Ollie.clearStyle).toBe(true);
    expect(Trick.Kickflip.clearStyle > Trick.Grab.clearStyle).toBe(true);
    expect(Trick.ThreeSixtyFlip.clearStyle > Trick.Kickflip.clearStyle).toBe(true);
    // Low curbs and tracks aren't worth anything; manholes are, a little.
    expect(Feature.curb(Lane.Middle, 0.0, 50.0).clearPoints).toBe(0.0);
    expect(Feature.hole(Lane.Middle, 0.0).clearPoints > 0).toBe(true);
    expect(Feature.hole(Lane.Middle, 0.0).clearPoints < cone.clearPoints).toBe(true);
  });

  test('aFlipOverSomethingDoublesItsPoints', () => {
    const cone = Feature.cone(Lane.Middle, 20.0);
    const run = new Run(street({ features: [cone] }));
    const events = [...run.handle(swipe(SwipeDirection.Left)), ...play(run, (it) => it.state !== SkaterState.Airborne)];
    expect(has(events, RunEvent.Cleared(FeatureStyle.Cone, 2.0, toInt(cone.clearPoints * 2)))).toBe(true);
  });

  test('bailingLosesTheClearPoints', () => {
    // Clear a cone, then come down on a planter.
    const run = new Run(street({ features: [Feature.cone(Lane.Middle, 14.0), Feature.planter(Lane.Middle, 44.0, 40.0)] }));
    tap(run);
    const events = play(run, isBailedNow);
    expect(events.some((it) => it.kind === 'cleared')).toBe(true);
    expect(run.score).toBe(0);
  });

  // Combo meter

  test('anotherTrickSoonAfterLandingKeepsTheComboGoing', () => {
    const run = new Run(street());
    run.handle(swipe(SwipeDirection.Left));
    play(run, (it) => it.state === SkaterState.Rolling);
    expect(run.comboLinkLeft).toBeDefined();
    run.step(0.3);
    // An ollie on its own doesn't add to the combo; the kickflip does.
    run.handle(swipe(SwipeDirection.Left));
    const events = rollUntilBanked(run);
    expect(banked(events)).toEqual([(50 + 150 + 150) * 3]);
  });

  test('theComboBanksWhenTheMeterRunsOut', () => {
    const run = new Run(street());
    run.handle(swipe(SwipeDirection.Left));
    play(run, (it) => it.state === SkaterState.Rolling);
    const waiting = play(run, () => false, { limit: Tuning.comboLinkTime - 0.1 });
    expect(banked(waiting)).toEqual([]);
    const after = play(run, () => false, { limit: 0.2 });
    expect(banked(after)).toEqual([400]);
  });

  test('bailingWhileTheMeterRunsLosesTheCombo', () => {
    const run = new Run(street({ features: [Feature.cone(Lane.Middle, 120.0)] }));
    run.handle(swipe(SwipeDirection.Left));
    play(run, (it) => it.state === SkaterState.Rolling);
    const events = play(run, isBailedNow);
    expect(has(events, RunEvent.Bail(BailReason.Crashed))).toBe(true);
    expect(run.score).toBe(0);
  });

  // Gaps and quarter pipes

  test('clearingBothConesInOneJumpIsTheGap', () => {
    const gap = new Gap('TEST GAP', 300, Gap.Kind.Over(Lane.Middle, 15.0, 23.0));
    const level = street({ features: [Feature.cone(Lane.Middle, 15.0), Feature.cone(Lane.Middle, 23.0)] }).copy({ gaps: [gap] });
    const run = new Run(level);
    tap(run);
    const events = rollUntilBanked(run);
    expect(has(events, RunEvent.GapDone('TEST GAP', 300))).toBe(true);
    expect((banked(events)[0] ?? 0) > 300).toBe(true);
  });

  test('grindingFromOneRailOntoTheNextIsTheGap', () => {
    const first = ollieTopX() + Tuning.skaterHalfWidth;
    const second = first + 60 + 10;
    const level = street({ features: [Feature.rail(Lane.Middle, first, 60.0), Feature.rail(Lane.Middle, second, 60.0)] })
      .copy({ gaps: [new Gap('RAIL GAP', 500, Gap.Kind.Transfer(Lane.Middle, first, second))] });
    const run = new Run(level);
    tap(run);
    const events = rollUntilBanked(run);
    expect(has(events, RunEvent.GapDone('RAIL GAP', 500))).toBe(true);
  });

  test('aQuarterPipeLaunchesYouHigh', () => {
    const run = new Run(street({ features: [Feature.quarterPipe(Lane.Middle, 20.0)] }));
    let highest = 0.0;
    const events = play(run, (it) => {
      highest = Math.max(highest, it.height);
      return !it.isAirborne && it.x > 100;
    });
    expect(has(events, RunEvent.Launched)).toBe(true);
    expect(Math.abs(highest - Tuning.quarterPipeAir) < 2).toBe(true);
    expect(events.some(isBail)).toBe(false);
  });

  // Spots

  test('pickingUpALetter', () => {
    const high = new LetterPickup(0, 'P', Lane.Middle, ollieTopX(), 26.0);
    const low = new LetterPickup(1, 'O', Lane.Middle, 300.0, 4.0);
    const run = new Run(street({ letters: [high, low] }));
    // Rolling under a high letter misses it...
    let events = play(run, (it) => it.x > ollieTopX() + 20);
    expect(has(events, RunEvent.Letter(0, 'P'))).toBe(false);
    // ...rolling through a low one gets it, and its points.
    events = play(run, (it) => it.x > 320);
    expect(has(events, RunEvent.Letter(1, 'O'))).toBe(true);
    expect(run.score).toBe(Tuning.letterPoints);

    // An ollie reaches the high one.
    const jumper = new Run(street({ letters: [high] }));
    tap(jumper);
    events = play(jumper, (it) => it.state === SkaterState.Rolling);
    expect(has(events, RunEvent.Letter(0, 'P'))).toBe(true);
    expect(jumper.lettersFound).toEqual(new Set([0]));
  });

  test('rollingIntoAHoleIsAFallButOllieingClearsIt', () => {
    const run = new Run(street({ features: [Feature.hole(Lane.Middle, 60.0)] }));
    let events = play(run, isBailedNow);
    expect(has(events, RunEvent.Bail(BailReason.Fell))).toBe(true);
    // Doesn't get up until past the hole.
    play(run, (it) => it.state === SkaterState.Rolling);
    expect(run.x > 60 + 28 - 3).toBe(true);

    const jumper = new Run(street({ features: [Feature.hole(Lane.Middle, 20.0, 28.0)] }));
    tap(jumper);
    events = play(jumper, (it) => it.x > 200, { limit: 3.0 });
    expect(events.some(isBail)).toBe(false);
  });

  test('movingThingsWaitUntilTheyAreOnScreen', () => {
    const run = new Run(street({ features: [Feature.pedestrian(Lane.Back, 1000.0)] }));
    play(run, (it) => it.x > 1000 - Tuning.movingStartDistance - 20, { limit: 20.0 });
    expect(run.x > 1000 - Tuning.movingStartDistance - 20).toBe(true);
    expect(run.position(0)).toBe(1000.0);
    play(run, () => false, { limit: 1.0 });
    expect(run.position(0) < 1000).toBe(true);
  });

  test('aPedestrianWalkingIntoYourLaneIsABail', () => {
    const run = new Run(street({ features: [Feature.pedestrian(Lane.Middle, 400.0)] }));
    const events = play(run, isBailedNow, { limit: 8.0 });
    expect(has(events, RunEvent.Bail(BailReason.Crashed))).toBe(true);
    // They walked toward you, so you met them before x = 400.
    expect(run.x < 400).toBe(true);
  });

  test('afterABailASwipeTakesYouToAnotherLaneAndUp', () => {
    // A runner going your way: crash into it and you'd be stuck under it.
    const run = new Run(street({ features: [Feature.runner(Lane.Middle, 150.0)] }));
    play(run, isBailedNow, { limit: 10.0 });
    expect(run.handle(swipe(SwipeDirection.Up))).toEqual([RunEvent.LaneSwitch(Lane.Back)]);
    expect(run.state).toBe(SkaterState.Rolling);
    expect(run.lane).toBe(Lane.Back);
    expect(run.speed).toBe(Tuning.speedAfterBail);
  });

  test('aSwipeWhileStillTumblingThroughTheAirDoesNothing', () => {
    const run = new Run(street({ features: [Feature.planter(Lane.Middle, ollieTopX(), 60.0)] }));
    tap(run);
    play(run, (it) => isBailedNow(it) && it.height > 0);
    expect(run.handle(swipe(SwipeDirection.Up))).toEqual([]);
    expect(run.lane).toBe(Lane.Middle);
  });

  test('curbsAndTracksDontStopYouButCanBeGround', () => {
    const run = new Run(street({ features: [Feature.curb(Lane.Middle, 30.0, 100.0), Feature.tracks(Lane.Front, 200.0, 100.0)] }));
    const events = play(run, (it) => it.x > 150, { limit: 3.0 });
    expect(events.some(isBail)).toBe(false);

    const grinder = new Run(street({ features: [Feature.curb(Lane.Middle, ollieTopX(), 200.0)] }));
    tap(grinder);
    const grind = play(grinder, (it) => it.isGrinding);
    expect(has(grind, RunEvent.GrindStarted(Trick.FiftyFifty))).toBe(true);
  });

  test('downhillKeepsSpeedingUpToItsLimit', () => {
    const run = new Run(street({ acceleration: 10.0, maxSpeed: 150.0 }));
    play(run, () => false, { limit: 3.0 });
    expect(run.speed > Tuning.startSpeed + 25).toBe(true);
    play(run, () => false, { limit: 10.0 });
    expect(run.speed).toBe(150.0);
  });

  test('portlandHasEveryLetterOnceAndTidyLevels', () => {
    const city = City.portland;
    const indices = city.levels.flatMap((level) => level.letters.map((it) => it.index)).sort((a, b) => a - b);
    expect(indices).toEqual([...Array(city.letters.length).keys()]);
    for (const level of city.levels) {
      expect(level.features.every((it) => it.end < level.length), level.name).toBe(true);
      expect(level.features.every((it, i, all) => i === 0 || all[i - 1].x <= it.x), level.name).toBe(true);
      for (const pickup of level.letters) {
        expect(pickup.letter, level.name).toBe(city.letters[pickup.index]);
        expect(pickup.x < level.length).toBe(true);
      }
    }
    expect(new Set(city.levels.map((it) => it.id)).size).toBe(city.levels.length);
  });

  test('onlyPortlandIsOpen', () => {
    expect(City.all.length).toBe(9);
    expect(City.all.filter((it) => it.isOpen)).toEqual([City.portland]);
    expect(City.portland.letters).toEqual('PORTLAND'.split(''));
    expect(City.all[1].letters).toEqual('SANFRANCISCO'.split(''));
  });
});

describe('CharacterTests', () => {
  test('outfitsSavedBeforeTheRenameStillLoad', () => {
    const saved = '{"kind":"sam","shirt":"red","pants":"khaki","board":"brown"}';
    const outfit = Progress.decodeOutfit(saved);
    expect(outfit?.kind).toBe(SkaterKind.Sammy);
    expect(outfit?.hat).toBeNull();
    expect(SkaterKind.Pat.displayName === 'PAT' && SkaterKind.Sammy.displayName === 'SAMMY').toBe(true);
  });

  test('angieStartsInARedBandanaWithNoHatOnAWhiteBoard', () => {
    let outfit = Outfit.standard.switchingSkater(SkaterKind.Angie);
    expect(
      outfit.kind === SkaterKind.Angie && outfit.shirt === ColorChoice.Red && outfit.hat === null &&
        outfit.board === ColorChoice.White,
    ).toBe(true);
    outfit = outfit.switchingSkater(SkaterKind.Sammy);
    expect(outfit.kind).toBe(SkaterKind.Sammy);
  });

  test('outfitsCycleAndWrap', () => {
    expect(Outfit.cycle(SkaterKind.Angie, SkaterKind.entries, 1)).toBe(SkaterKind.Pat);
    expect(Outfit.cycle(SkaterKind.Pat, SkaterKind.entries, -1)).toBe(SkaterKind.Angie);
    expect(Outfit.cycle<ColorChoice | null>(ColorChoice.Brown, Outfit.hatChoices, 1)).toBeNull();
    expect(Outfit.cycle<ColorChoice | null>(null, Outfit.hatChoices, 1)).toBe(ColorChoice.Black);
  });

  test('progressSavesOutfitLettersAndBests', () => {
    const store = new MemoryStore();
    const progress = new Progress(store);
    expect(progress.outfit.equals(Outfit.standard)).toBe(true);
    const outfit = Outfit.standard.copy({ kind: SkaterKind.Angie, hat: null });
    progress.outfit = outfit;
    expect(new Progress(store).outfit.equals(outfit)).toBe(true);
    // A yellow hat (the default) is saved too, not mistaken for no hat.
    progress.outfit = Outfit.standard;
    expect(new Progress(store).outfit.equals(Outfit.standard)).toBe(true);

    expect(progress.collect(3, City.portland)).toBe(true);
    expect(progress.collect(3, City.portland)).toBe(false);
    expect(progress.letters(City.portland)).toEqual(new Set([3]));

    expect(progress.record(500, Level.downtown)).toBe(true);
    expect(progress.record(400, Level.downtown)).toBe(false);
    expect(progress.bestScore(Level.downtown)).toBe(500);
  });

  test('longCityNamesShrinkOnlyAsMuchAsTheyNeedTo', () => {
    // Short names get double size.
    expect(PixelFont.fittingScale(50, 160.0, 2.0, 12)).toBe(2.0);
    // A long one gets the biggest size that fits, in whole screen pixels.
    const scale = PixelFont.fittingScale(100, 160.0, 2.0, 12);
    expect(scale).toBe(19.0 / 12);
    expect(100 * scale <= 160).toBe(true);
    expect(100 * (scale + 1.0 / 12) > 160).toBe(true);
  });

  test('glyphsAreRectangular', () => {
    for (const glyph of PixelFont.allGlyphs) {
      expect(glyph.length).toBe(PixelFont.glyphHeight);
      expect(new Set(glyph.map((it) => it.length)).size).toBe(1);
    }
  });
});

describe('GoalTests', () => {
  test('goalsAreMetAsTheyHappen', () => {
    const goals = [
      new Goal('flip', 'FLIP A CONE', Goal.Kind.Clear(FeatureStyle.Cone, 2.0)),
      new Goal('ollie', 'OLLIE A CONE', Goal.Kind.Clear(FeatureStyle.Cone)),
      new Goal('land', 'LAND KICKFLIP', Goal.Kind.Land(Trick.Kickflip)),
      new Goal('score', 'SCORE 100', Goal.Kind.Score(100)),
      new Goal('clean', 'NO BAILS', Goal.Kind.NoBails),
    ];
    const tracker = new GoalTracker(goals);
    const run = new Run(street({ features: [Feature.cone(Lane.Middle, 20.0)], length: 600.0 }));
    const met: string[] = [];
    const advance = (events: RunEvent[]) => {
      met.push(...tracker.update(run, events, step).map((it) => it.id));
    };
    advance(run.handle(swipe(SwipeDirection.Left)));
    while (!run.isFinished) advance(run.step(step));
    expect(new Set(met)).toEqual(new Set(['flip', 'ollie', 'land', 'score', 'clean']));
  });

  test('lettersFoundOnEarlierRunsCountForTheLettersGoal', () => {
    const goals = [new Goal('letters', 'FIND 2 LETTERS', Goal.Kind.Letters)];
    const run = new Run(Level.downtown);
    // Downtown has P and O. Only P found before: not yet.
    const some = new GoalTracker(goals, undefined, new Set([0]));
    expect(some.update(run, [], 0.0)).toEqual([]);
    // Both found, on different runs: done, without finding them again.
    const both = new GoalTracker(goals, undefined, new Set([0, 1]));
    expect(both.update(run, [], 0.0).map((it) => it.id)).toEqual(['letters']);
  });

  test('oldSavesGetTheLettersGoalForLettersFoundSeparately', () => {
    const progress = new Progress(new MemoryStore());
    progress.collect(0, City.portland);
    progress.collect(1, City.portland);
    progress.completeEarnedLetterGoals(City.portland);
    expect(progress.goalsDone(Level.downtown).has('downtown.letters')).toBe(true);
    expect(progress.goalsDone(Level.skidmoreFountain).has('skidmore.letters')).toBe(false);
  });

  test('goalsDoneBeforeArentAnnouncedAgain', () => {
    const goals = [new Goal('score', 'SCORE 1', Goal.Kind.Score(1))];
    const tracker = new GoalTracker(goals, new Set(['score']));
    const run = new Run(street());
    run.handle(GestureEvent.Press);
    const events = rollUntilBanked(run);
    expect(tracker.update(run, events, 0.0)).toEqual([]);
  });

  test('aLongEnoughGrindMeetsTheGrindGoal', () => {
    const goals = [new Goal('grind', 'GRIND 1S', Goal.Kind.Grind(FeatureStyle.Rail, 1.0))];
    const tracker = new GoalTracker(goals);
    const run = new Run(street({ features: [Feature.rail(Lane.Middle, ollieTopX() + Tuning.skaterHalfWidth, 200.0)] }));
    const met: string[] = [];
    run.handle(GestureEvent.Press);
    run.handle(GestureEvent.Release(0.0));
    for (let i = 0; i < 4 * 120; i++) met.push(...tracker.update(run, run.step(step), step).map((it) => it.id));
    expect(met).toEqual(['grind']);
  });

  test('everyPortlandSpotHasFiveGoalsThatFitAndAGap', () => {
    for (const level of City.portland.levels) {
      expect(level.goals.length, level.name).toBe(5);
      expect(level.gaps.length > 0, level.name).toBe(true);
      expect(new Set(level.goals.map((it) => it.id)).size).toBe(level.goals.length);
      for (const goal of level.goals) {
        // Half the narrowest screen, so the results can show goals beside the score.
        expect(PixelFont.width(goal.text) <= 86, goal.text).toBe(true);
        const kind = goal.kind;
        if (kind.kind === 'gapNamed') expect(level.gaps.some((it) => it.name === kind.name), kind.name).toBe(true);
      }
      for (const goal of level.goals) {
        // A grind goal needs a feature long enough to grind that long at top speed,
        // landing right at its start, with a fifth of a second to spare.
        const kind = goal.kind;
        if (kind.kind === 'grind') {
          const lengths = level.features.filter((it) => it.style === kind.style).map((it) => it.length);
          const longest = lengths.length > 0 ? Math.max(...lengths) : 0.0;
          const time = (longest + 2 * Tuning.skaterHalfWidth) / level.maxSpeed;
          expect(time >= kind.seconds + 0.2, `${goal.text}: at most ${time} s`).toBe(true);
        }
      }
      for (const gap of level.gaps) {
        const parts = gap.features(level);
        expect(parts.length > 0, gap.name).toBe(true);
        // The hint goes beside the gap's name on the goals screen, on the narrowest screen.
        expect(gap.hint.length > 0, gap.name).toBe(true);
        expect(PixelFont.width(gap.name) + 6 + PixelFont.width(gap.hint) <= 160, `${gap.name}: ${gap.hint}`).toBe(true);
        if (gap.kind.kind === 'transfer') {
          expect(parts.length === 2 && parts.every((it) => level.features[it].isGrindable), gap.name).toBe(true);
        }
      }
    }
  });
});

describe('RewardTests', () => {
  test('spellingPortlandUnlocksThePDXBoard', () => {
    expect(ColorChoice.clothes.includes(ColorChoice.Pdx)).toBe(false);
    expect(ColorChoice.boards(false).includes(ColorChoice.Pdx)).toBe(false);
    expect(ColorChoice.boards(true).includes(ColorChoice.Pdx)).toBe(true);

    const progress = new Progress(new MemoryStore());
    for (let index = 0; index < 7; index++) progress.collect(index, City.portland);
    expect(progress.hasPDXBoard).toBe(false);
    progress.collect(7, City.portland);
    expect(progress.hasPDXBoard).toBe(true);
  });

  test('goalsAreSaved', () => {
    const progress = new Progress(new MemoryStore());
    const goal = Level.downtown.goals[0];
    expect(progress.complete(goal, Level.downtown)).toBe(true);
    expect(progress.complete(goal, Level.downtown)).toBe(false);
    expect(progress.goalsDone(Level.downtown)).toEqual(new Set([goal.id]));
  });

  test('the360FlipIsTheHardestButNotTooHard', () => {
    expect(Trick.ThreeSixtyFlip.airTime > Trick.ShoveIt.airTime).toBe(true);
    expect(Trick.ThreeSixtyFlip.airTime < 0.5).toBe(true);
  });

  test('pricesAndLocksDrawInThePixelFont', () => {
    for (const text of ['$0.99', '$2.99', '$4.99', 'COMING SOON FOR $4.99', "DON'T UNLOCK ANYTHING.", "YOU'RE READY!"]) {
      expect(text.split('').every((it) => it === '?' || PixelFont.glyph(it) !== PixelFont.glyph('?')), text).toBe(true);
    }
  });
});

describe('TutorialTests', () => {
  test('stepsGoOneAtATime', () => {
    const tutorial = new Tutorial();
    const run = new Run(Level.tutorial);
    const done: string[] = [];
    const feed = (events: RunEvent[]) => {
      const step = tutorial.update(run, events);
      if (step !== undefined) done.push(step.text);
    };
    // An ollie, landed.
    feed(run.handle(GestureEvent.Press));
    feed(run.handle(GestureEvent.Release(0.0)));
    while (run.isAirborne) feed(run.step(step));
    expect(done).toEqual(['TAP TO OLLIE']);
    // A lane change doesn't count yet: the next step is the high ollie.
    feed(run.handle(swipe(SwipeDirection.Down)));
    expect(done.length).toBe(1);
    // Hold for a high one.
    feed(run.handle(GestureEvent.Press));
    for (let i = 0; i < 120; i++) feed(run.step(step));
    expect(done[done.length - 1]).toBe('HOLD TO OLLIE HIGHER');
    expect(tutorial.index).toBe(2);
  });

  test('thePracticeStreetIsTidy', () => {
    const level = Level.tutorial;
    expect(level.features.every((it, i, all) => i === 0 || all[i - 1].x <= it.x)).toBe(true);
    expect(level.features.every((it) => it.end < level.length && it.lane !== Lane.Middle)).toBe(true);
    const count = Tutorial.steps.length;
    expect(Tutorial.steps.every((it) => PixelFont.width(`${count}/${count} ` + it.text) <= 200)).toBe(true);
  });
});

describe('GapFairnessTests', () => {
  /** How many spots along the street a held ollie can pop from and still get the gap,
   *  rolling at `speed`. Each spot is a game pixel, so 10 is about a tenth of a second. */
  function window(gap: Gap, level: Level, speed: number): number {
    const parts = gap.features(level).map((it) => level.features[it]);
    const first = Math.min(...parts.map((it) => it.x));
    // The gap's features moved along to x = 1300, on an otherwise empty street.
    const shift = 1300 - first;
    let wins = 0;
    for (let pressX = 1100; pressX <= 1300; pressX++) {
      const kind = gap.kind;
      if (kind.kind !== 'over') return 0;
      const test = street({ features: parts.map((it) => it.copy({ x: it.x + shift })), acceleration: 400.0, maxSpeed: speed }).copy({
        gaps: [new Gap(gap.name, gap.points, Gap.Kind.Over(kind.lane, kind.from + shift, kind.to + shift))],
        startLane: kind.lane,
      });
      const run = new Run(test);
      play(run, (it) => it.x >= pressX, { limit: 30.0 });
      const events = run.handle(GestureEvent.Press);
      events.push(...play(run, (it) => it.verticalSpeed <= 0));
      events.push(...run.handle(GestureEvent.Release(0.5)));
      events.push(...play(run, (it) => it.state === SkaterState.Rolling || it.x > 1600));
      events.push(...play(run, () => false, { limit: 2.0 }));
      if (has(events, RunEvent.GapDone(gap.name, gap.points))) wins += 1;
    }
    return wins;
  }

  /** Nothing moving is in the way of a gap when you get to it, at any speed you could
   *  be going. Moving things start when you're `movingStartDistance` away; this rolls
   *  at a steady speed from there and checks the whole gap, with the skater's width. */
  test('nothingMovingBlocksAGap', () => {
    for (const level of City.portland.levels) {
      for (const gap of level.gaps) {
        const parts = gap.features(level).map((it) => level.features[it]);
        const lane = parts[0]?.lane;
        if (lane === undefined) continue;
        const from = Math.min(...parts.map((it) => it.x)) - 40;
        const to = Math.max(...parts.map((it) => it.end)) + 10;
        for (const mover of level.features.filter((it) => it.isMoving && it.lane === lane)) {
          for (const speed of strideDoubles(Tuning.speedAfterBail, level.maxSpeed, 5.0, true)) {
            for (const x of strideDoubles(from, to, 1.0, true)) {
              if (x < mover.x - Tuning.movingStartDistance) continue;
              const moved = mover.velocity * (x - (mover.x - Tuning.movingStartDistance)) / speed;
              const start = mover.x + moved;
              const inTheWay = x + Tuning.skaterHalfWidth > start && x - Tuning.skaterHalfWidth < start + mover.length;
              expect(inTheWay, `${gap.name}: ${mover.style.name} at speed ${speed}, x ${x}`).toBe(false);
            }
          }
        }
      }
    }
  });

  /** Every jump-over gap in Portland can be done with a held ollie, without needing
   *  to have built up much speed first, and with a fair bit of room for timing. */
  test('everyJumpGapCanBeClearedWithAHeldOllie', () => {
    for (const level of City.portland.levels) {
      for (const gap of level.gaps) {
        if (gap.kind.kind !== 'over') continue;
        expect(window(gap, level, Tuning.startSpeed) >= 8, `${gap.name} at start speed`).toBe(true);
        expect(window(gap, level, 100.0) >= 15, `${gap.name} at 100`).toBe(true);
      }
    }
  });
});
