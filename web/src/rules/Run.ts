//
//  Run.ts
//
//  One run down the street: the skater, what they're doing, the combo and the
//  score. Takes gestures and time, and reports what happened so the scene can
//  play sounds, haptics and animations. Has no drawing in it, so it can be tested.
//  Ported from android/rules/.../Run.kt (itself from skate/Rules/Run.swift): keep them the same.
//

import { GestureEvent, SwipeDirection } from './Gestures';
import { FeatureKind, FeatureStyle, Lane, Level } from './Level';
import { toInt } from './SwiftMath';
import { Combo, Trick } from './Tricks';
import { Tuning } from './Tuning';

export type SkaterState =
  | { readonly kind: 'rolling' }
  | { readonly kind: 'airborne' }
  /** On a feature, by its index in the level. */
  | { readonly kind: 'grinding'; readonly feature: number; readonly trick: Trick }
  /** Tumbling. Gets back up when the time runs out. */
  | { readonly kind: 'bailed'; readonly remaining: number };

export const SkaterState = {
  Rolling: Object.freeze({ kind: 'rolling' }) as SkaterState,
  Airborne: Object.freeze({ kind: 'airborne' }) as SkaterState,
  Grinding: (feature: number, trick: Trick): SkaterState => ({ kind: 'grinding', feature, trick }),
  Bailed: (remaining: number): SkaterState => ({ kind: 'bailed', remaining }),
};

/** A flip or grab in progress. */
export class AirTrick {
  constructor(
    readonly trick: Trick,
    public elapsed: number = 0.0,
    /** Grabs held by the finger have no set length until it lets go. */
    public duration: number = trick.airTime,
  ) {}

  get progress(): number {
    return Number.isFinite(this.duration) ? Math.min(1.0, this.elapsed / Math.max(this.duration, 0.001)) : 0.0;
  }
}

export class BailReason {
  /** Landed before the board came back around. */
  static readonly MidTrick = new BailReason('MidTrick', 0);

  /** Still holding a grab when the wheels touched. */
  static readonly HoldingGrab = new BailReason('HoldingGrab', 1);

  /** Rolled or flew into something. */
  static readonly Crashed = new BailReason('Crashed', 2);

  /** Landed on top of something that can't be ground. */
  static readonly LandedOnBlock = new BailReason('LandedOnBlock', 3);

  /** Rolled or landed in a hole. */
  static readonly Fell = new BailReason('Fell', 4);

  static readonly entries: readonly BailReason[] = [
    BailReason.MidTrick, BailReason.HoldingGrab, BailReason.Crashed, BailReason.LandedOnBlock, BailReason.Fell,
  ];
  private constructor(readonly name: string, readonly ordinal: number) {}
  toString(): string { return this.name; }
}

export type RunEvent =
  | { readonly kind: 'ollie'; readonly charged: boolean }
  | { readonly kind: 'popOff' }
  /** Flew off the lip of a quarter pipe. */
  | { readonly kind: 'launched' }
  | { readonly kind: 'trickStarted'; readonly trick: Trick }
  | { readonly kind: 'grindStarted'; readonly trick: Trick }
  | { readonly kind: 'grindSwitched'; readonly trick: Trick }
  | { readonly kind: 'grindEnded' }
  /** Wheels back on the ground, clean. The combo stays open for a moment (see `Run.comboLinkLeft`). */
  | { readonly kind: 'landed'; readonly perfect: boolean }
  /** A trick done in the air was landed clean (on the ground or onto a rail). */
  | { readonly kind: 'landedTrick'; readonly trick: Trick }
  /** The combo was counted into the score. */
  | { readonly kind: 'banked'; readonly points: number }
  | { readonly kind: 'bail'; readonly reason: BailReason }
  | { readonly kind: 'laneSwitch'; readonly lane: Lane }
  /** Picked up one of the city's letters. `index` is its place in the city's name. */
  | { readonly kind: 'letter'; readonly index: number; readonly letter: string }
  /** Got all the way over something in the air, doing a trick this hard (`Trick.clearStyle`).
   *  The points go on the combo. */
  | { readonly kind: 'cleared'; readonly style: FeatureStyle; readonly trickStyle: number; readonly points: number }
  /** Pulled off a named gap. The points go on the combo (Swift: `.gap`). */
  | { readonly kind: 'gapDone'; readonly name: string; readonly points: number }
  | { readonly kind: 'finished'; readonly score: number };

export const RunEvent = {
  Ollie: (charged: boolean): RunEvent => ({ kind: 'ollie', charged }),
  PopOff: Object.freeze({ kind: 'popOff' }) as RunEvent,
  Launched: Object.freeze({ kind: 'launched' }) as RunEvent,
  TrickStarted: (trick: Trick): RunEvent => ({ kind: 'trickStarted', trick }),
  GrindStarted: (trick: Trick): RunEvent => ({ kind: 'grindStarted', trick }),
  GrindSwitched: (trick: Trick): RunEvent => ({ kind: 'grindSwitched', trick }),
  GrindEnded: Object.freeze({ kind: 'grindEnded' }) as RunEvent,
  Landed: (perfect: boolean): RunEvent => ({ kind: 'landed', perfect }),
  LandedTrick: (trick: Trick): RunEvent => ({ kind: 'landedTrick', trick }),
  Banked: (points: number): RunEvent => ({ kind: 'banked', points }),
  Bail: (reason: BailReason): RunEvent => ({ kind: 'bail', reason }),
  LaneSwitch: (lane: Lane): RunEvent => ({ kind: 'laneSwitch', lane }),
  Letter: (index: number, letter: string): RunEvent => ({ kind: 'letter', index, letter }),
  Cleared: (style: FeatureStyle, trickStyle: number, points: number): RunEvent =>
    ({ kind: 'cleared', style, trickStyle, points }),
  GapDone: (name: string, points: number): RunEvent => ({ kind: 'gapDone', name, points }),
  Finished: (score: number): RunEvent => ({ kind: 'finished', score }),
};

// The finger.
/** What the finger that's down did when it went down: popped an ollie, pressed in
 *  the air (a grab, or an ollie if it's still down at touchdown), or pressed on a rail. */
const Press = { None: 0, Ollie: 1, Air: 2, Grind: 3 } as const;
type Press = (typeof Press)[keyof typeof Press];

export class Run {
  // Where the skater is.
  private _x: number;
  get x(): number { return this._x; }

  /** Height of the board above the lane's ground. */
  private _height = 0.0;
  get height(): number { return this._height; }
  private _verticalSpeed = 0.0;
  get verticalSpeed(): number { return this._verticalSpeed; }
  private _speed: number = Tuning.startSpeed;
  get speed(): number { return this._speed; }
  private _lane: Lane;
  get lane(): Lane { return this._lane; }

  /** The lane as drawn, gliding toward `lane` when you switch: 0 is the back lane, 2 the front. */
  private _drawnLane: number;
  get drawnLane(): number { return this._drawnLane; }

  // What the skater is doing.
  private _state: SkaterState = SkaterState.Rolling;
  get state(): SkaterState { return this._state; }
  private _airTrick: AirTrick | undefined = undefined;
  get airTrick(): AirTrick | undefined { return this._airTrick; }

  /** True while a finger is holding a grab. */
  private _isHoldingGrab = false;
  get isHoldingGrab(): boolean { return this._isHoldingGrab; }

  /** Seconds since the last air trick finished, while it hasn't been followed by another. */
  private sinceTrickEnded: number | undefined = undefined;

  private press: Press = Press.None;

  /** When the last ollie popped, and the combo from just before, so an ollie that
   *  turns out to be the start of a lane swipe can be taken back. */
  private poppedAt: number | undefined = undefined;
  private comboBeforePop = new Combo();
  private linkBeforePop: number | undefined = undefined;

  // Scoring.
  private _combo = new Combo();
  get combo(): Combo { return this._combo; }

  /** After a clean landing the combo stays open this much longer while you roll.
   *  Undefined when there's no combo, or you're in the air or on a rail. */
  private _comboLinkLeft: number | undefined = undefined;
  get comboLinkLeft(): number | undefined { return this._comboLinkLeft; }

  /** The combo's size at the last landing, to tell whether anything new has happened since. */
  private comboAtLanding: [number, number] | undefined = undefined;
  private _score = 0;
  get score(): number { return this._score; }

  /** The biggest combo banked on this run, and the tricks that made it (the last few). */
  private _bestCombo = 0;
  get bestCombo(): number { return this._bestCombo; }
  private _bestComboTricks = '';
  get bestComboTricks(): string { return this._bestComboTricks; }
  private _time = 0.0;
  get time(): number { return this._time; }
  private _isFinished = false;
  get isFinished(): boolean { return this._isFinished; }

  /** Letters picked up on this run, by their place in the city's name. */
  private readonly _lettersFound = new Set<number>();
  get lettersFound(): ReadonlySet<number> { return this._lettersFound; }

  /** Features the skater is passing over right now, with the hardest trick's style so far.
   *  Touching down, grinding or bailing while over one spoils it. */
  private readonly passingOver = new Map<number, number>();
  private readonly spoiled = new Set<number>();

  /** Everything cleared since leaving the ground, the gaps done on this jump, and the
   *  rail just left behind, for the named gaps. */
  private readonly clearedThisJump = new Set<number>();
  private readonly gapsThisJump = new Set<number>();
  private leftGrind: number | undefined = undefined;

  /** Each gap's features, by their place in the level. */
  private readonly gapFeatures: readonly number[][];
  private readonly inGaps: ReadonlySet<number>;

  /** Tricks done since leaving the ground, reported once they're landed. */
  private readonly tricksThisJump: Trick[] = [];

  /** When each moving feature came on screen and started moving. */
  private readonly startedMoving: (number | undefined)[];

  constructor(readonly level: Level) {
    this._x = level.startX;
    this._lane = level.startLane;
    this._drawnLane = level.startLane.raw;
    this.gapFeatures = level.gaps.map((it) => it.features(level));
    this.inGaps = new Set(this.gapFeatures.flat());
    this.startedMoving = new Array<number | undefined>(level.features.length).fill(undefined);
  }

  /** Where a feature starts right now. Moving things stay put until they come on screen. */
  position(feature: number): number {
    const f = this.level.features[feature];
    const start = this.startedMoving[feature];
    if (start === undefined) return f.x;
    return f.x + f.velocity * (this._time - start);
  }

  get isAirborne(): boolean { return this._state === SkaterState.Airborne; }
  get isGrinding(): boolean { return this._state.kind === 'grinding'; }
  private get isBailed(): boolean { return this._state.kind === 'bailed'; }

  // Input

  handle(gesture: GestureEvent): RunEvent[] {
    if (this._isFinished) return [];
    const events: RunEvent[] = [];
    switch (gesture.kind) {
      case 'press':
        switch (this._state.kind) {
          case 'rolling':
            // Pop straight away. Keeping the finger down carries the ollie higher.
            this.press = Press.Ollie;
            this.ollie(events);
            break;
          case 'airborne': this.press = Press.Air; break;
          case 'grinding': this.press = Press.Grind; break;
          case 'bailed': this.press = Press.None; break;
        }
        break;

      case 'hold':
        // Holding in the air is a long grab.
        if (this._state === SkaterState.Airborne && this.press === Press.Air && this._airTrick === undefined) {
          this.startAirTrick(Trick.Grab, Number.POSITIVE_INFINITY, events);
          this._isHoldingGrab = true;
        }
        break;

      case 'release': {
        const pressed = this.press;
        this.press = Press.None;
        switch (this._state.kind) {
          // Any ollie this finger asked for has already happened.
          case 'rolling': break;
          case 'airborne':
            if (pressed === Press.Ollie) {
              // Full gravity again from here: the ollie stops climbing soon.
            } else if (this._isHoldingGrab) {
              this.releaseGrab(gesture.held);
            } else if (pressed === Press.Air && this._airTrick === undefined) {
              this.startAirTrick(Trick.Grab, Trick.Grab.airTime, events);
            }
            break;
          case 'grinding': this.popOff(events); break;
          case 'bailed': break;
        }
        break;
      }

      case 'swipe': {
        const direction = gesture.direction;
        const pressed = this.press;
        this.press = Press.None;
        const vertical = direction === SwipeDirection.Up || direction === SwipeDirection.Down;
        if (pressed === Press.Ollie && vertical && this.takeBackOllie()) {
          this.switchLane(direction === SwipeDirection.Up ? this._lane.up : this._lane.down, events);
          return events;
        }
        const current = this._state;
        switch (current.kind) {
          case 'rolling':
            if (direction === SwipeDirection.Up) {
              this.switchLane(this._lane.up, events);
            } else if (direction === SwipeDirection.Down) {
              this.switchLane(this._lane.down, events);
            } else {
              // A flip straight off the ground, in one swipe: pop and flip together.
              this.ollie(events);
              this.startAirTrick(Trick.flip(direction), undefined, events);
            }
            break;
          case 'airborne':
            if (this._airTrick === undefined) this.startAirTrick(Trick.flip(direction), undefined, events);
            break;
          case 'grinding':
            if (direction === SwipeDirection.Up) {
              // Ollie out toward the lane above.
              this.popOff(events);
              const up = this._lane.up;
              if (up !== undefined) {
                this._lane = up;
                events.push(RunEvent.LaneSwitch(up));
              }
            } else {
              const next = current.trick === Trick.FiftyFifty ? Trick.Boardslide : Trick.FiftyFifty;
              this._state = SkaterState.Grinding(current.feature, next);
              this._combo.add(next);
              events.push(RunEvent.GrindSwitched(next));
            }
            break;
          case 'bailed': {
            // Down on the ground: scramble into the next lane and get straight back up
            // there, instead of lying under whatever you hit.
            const next = direction === SwipeDirection.Up ? this._lane.up : this._lane.down;
            if (this._height === 0.0 && vertical && next !== undefined) {
              this._lane = next;
              events.push(RunEvent.LaneSwitch(next));
              if (this.blockingFeature(0.0) === undefined && !this.isOverHole) this.getUp();
            }
            break;
          }
        }
        break;
      }
    }
    return events;
  }

  // Time

  step(dt: number): RunEvent[] {
    if (this._isFinished || dt <= 0) return [];
    const events: RunEvent[] = [];
    this._time += dt;
    const seconds = dt;

    const target = this._lane.raw;
    const glide = seconds / Tuning.laneSwitchTime;
    this._drawnLane += Math.max(-glide, Math.min(glide, target - this._drawnLane));

    this.trackClearing(events);

    // Moving things start moving once they're about to come on screen.
    for (let index = 0; index < this.level.features.length; index++) {
      if (this.startedMoving[index] === undefined && this.level.features[index].isMoving) {
        if (this._x + Tuning.movingStartDistance >= this.level.features[index].x) this.startedMoving[index] = this._time;
      }
    }

    // Downhill spots keep speeding you up.
    if (this.level.acceleration > 0 && !this.isBailed) {
      this._speed = Math.min(this.level.maxSpeed, this._speed + this.level.acceleration * seconds);
    }

    const current = this._state;
    switch (current.kind) {
      case 'rolling': {
        const before = this._x;
        this._x += this._speed * seconds;
        this.rideRamps(before, events);
        if (this._state === SkaterState.Rolling) {
          const left = this._comboLinkLeft;
          if (left !== undefined) {
            if (left - dt <= 0) this.bankCombo(events); else this._comboLinkLeft = left - dt;
          }
        }
        if (this._state !== SkaterState.Rolling) {
          // Launched off a ramp.
        } else if (this.blockingFeature(this._height) !== undefined) {
          this.bail(BailReason.Crashed, events);
        } else if (this.isOverHole) {
          this.bail(BailReason.Fell, events);
        }
        break;
      }

      case 'airborne': {
        const previousHeight = this._height;
        const held = this.press === Press.Ollie && this._verticalSpeed > 0;
        this._verticalSpeed -= Tuning.gravity * (held ? Tuning.heldOllieGravityScale : 1.0) * seconds;
        this._height += this._verticalSpeed * seconds;
        this._x += this._speed * seconds;
        this.advanceAirTrick(dt);

        const landing = this._verticalSpeed <= 0 ? this.landingFeature(previousHeight) : undefined;
        if (landing !== undefined) {
          const feature = this.level.features[landing];
          const reason = this.landingProblem();
          if (!feature.isGrindable) {
            this.bail(BailReason.LandedOnBlock, events);
          } else if (reason !== undefined) {
            this.bail(reason, events);
          } else {
            this._height = feature.height;
            this._verticalSpeed = 0.0;
            this.finishAirTrick();
            this.reportLandedTricks(events);
            this._state = SkaterState.Grinding(landing, Trick.FiftyFifty);
            this._combo.add(Trick.FiftyFifty);
            events.push(RunEvent.GrindStarted(Trick.FiftyFifty));
            this.checkTransfers(landing, events);
          }
        } else if (this.blockingFeature(this._height) !== undefined) {
          this.bail(BailReason.Crashed, events);
        } else if (this._height <= 0 && this.isOverHole) {
          this._height = 0.0;
          this._verticalSpeed = 0.0;
          this.bail(BailReason.Fell, events);
        } else if (this._height <= 0) {
          this.land(events);
        }
        break;
      }

      case 'grinding': {
        this._x += this._speed * seconds;
        this._combo.extendLast(current.trick.pointsPerSecond * dt);
        if (this._x - Tuning.skaterHalfWidth > this.level.features[current.feature].end) {
          this.startJump();
          this.leftGrind = current.feature;
          this._state = SkaterState.Airborne;
          this._verticalSpeed = Tuning.railEndVelocity;
          events.push(RunEvent.GrindEnded);
        }
        break;
      }

      case 'bailed': {
        this._speed += (Tuning.bailSlideSpeed - this._speed) * Math.min(1.0, seconds * 4);
        this._x += this._speed * seconds;
        if (this._height > 0) {
          this._verticalSpeed -= Tuning.gravity * seconds;
          this._height = Math.max(0.0, this._height + this._verticalSpeed * seconds);
        }
        const left = current.remaining - dt;
        // Don't get up in the middle of a cone, or in a hole.
        if (left <= 0 && this._height === 0.0 && this.blockingFeature(0.0) === undefined && !this.isOverHole) {
          this.getUp();
        } else {
          this._state = SkaterState.Bailed(left);
        }
        break;
      }
    }

    this.collectLetters(events);

    if (this._x >= this.level.length) {
      if (this._state === SkaterState.Rolling) this.bankCombo(events);
      this._isFinished = true;
      events.push(RunEvent.Finished(this._score));
    }
    return events;
  }

  // Moves

  /** Pops with a tapped ollie's speed. Gravity goes easy while the finger stays down. */
  private ollie(events: RunEvent[]): void {
    this.comboBeforePop = this._combo.copy();
    this.linkBeforePop = this._comboLinkLeft;
    this.poppedAt = this._time;
    this.startJump();
    this._verticalSpeed = Math.sqrt(2 * Tuning.gravity * Tuning.ollieHeight);
    this._state = SkaterState.Airborne;
    this.sinceTrickEnded = undefined;
    // An ollie starts a combo, but doesn't keep one going: that needs a real trick.
    if (this._comboLinkLeft !== undefined) {
      this._comboLinkLeft = undefined;
    } else {
      this._combo.add(Trick.Ollie);
    }
    events.push(RunEvent.Ollie(false));
  }

  /** Leaving the ground (or a rail): a fresh jump for gaps and landed tricks. */
  private startJump(): void {
    this.clearedThisJump.clear();
    this.gapsThisJump.clear();
    this.tricksThisJump.length = 0;
  }

  /** Undoes an ollie that only just popped: no points for it, and the skater drops
   *  straight back down from wherever it got to. False if it's too late. */
  private takeBackOllie(): boolean {
    const poppedAt = this.poppedAt;
    if (this._state !== SkaterState.Airborne || this._airTrick !== undefined || this._verticalSpeed <= 0 ||
      poppedAt === undefined || this._time - poppedAt > Tuning.ollieCancelWindow
    ) return false;
    this.poppedAt = undefined;
    this._combo = this.comboBeforePop.copy();
    this._comboLinkLeft = this.linkBeforePop;
    this._verticalSpeed = 0.0;
    return true;
  }

  private popOff(events: RunEvent[]): void {
    this.startJump();
    const current = this._state;
    if (current.kind === 'grinding') {
      this.leftGrind = current.feature;
      events.push(RunEvent.GrindEnded);
    }
    this._verticalSpeed = Math.sqrt(2 * Tuning.gravity * Tuning.popOffHeight);
    this._state = SkaterState.Airborne;
    this.sinceTrickEnded = undefined;
    events.push(RunEvent.PopOff);
  }

  private switchLane(next: Lane | undefined, events: RunEvent[]): void {
    if (next === undefined) return;
    this._lane = next;
    events.push(RunEvent.LaneSwitch(next));
  }

  private startAirTrick(trick: Trick, duration: number | undefined, events: RunEvent[]): void {
    this._airTrick = new AirTrick(trick, 0.0, duration ?? trick.airTime);
    this.tricksThisJump.push(trick);
    this.sinceTrickEnded = undefined;
    this._combo.add(trick);
    events.push(RunEvent.TrickStarted(trick));
  }

  private releaseGrab(held: number): void {
    this._isHoldingGrab = false;
    const trick = this._airTrick;
    if (trick === undefined) return;
    this._combo.extendLast(Trick.Grab.pointsPerSecond * Math.max(0.0, held - Tuning.holdThreshold));
    // Let go of the board: a short moment to get the feet back on.
    trick.duration = Math.max(trick.elapsed + 0.06, Trick.Grab.airTime);
  }

  private advanceAirTrick(dt: number): void {
    const trick = this._airTrick;
    if (trick !== undefined) {
      trick.elapsed += dt;
      if (trick.elapsed >= trick.duration) {
        this._airTrick = undefined;
        this.sinceTrickEnded = 0.0;
      }
    } else if (this.sinceTrickEnded !== undefined) {
      this.sinceTrickEnded = this.sinceTrickEnded + dt;
    }
  }

  private finishAirTrick(): void {
    this._airTrick = undefined;
    this._isHoldingGrab = false;
  }

  /** Why touching down now would be a bail, if it would. */
  private landingProblem(): BailReason | undefined {
    if (this._isHoldingGrab) return BailReason.HoldingGrab;
    if (this._airTrick !== undefined) return BailReason.MidTrick;
    return undefined;
  }

  private land(events: RunEvent[]): void {
    this._height = 0.0;
    this._verticalSpeed = 0.0;
    const reason = this.landingProblem();
    if (reason !== undefined) {
      this.bail(reason, events);
      return;
    }
    const perfect = this.sinceTrickEnded !== undefined ? this.sinceTrickEnded <= Tuning.perfectWindow : false;
    this.sinceTrickEnded = undefined;
    this.reportLandedTricks(events);
    this.leftGrind = undefined;
    this._state = SkaterState.Rolling;
    // Did anything new go on the combo since the last landing?
    const atLanding = this.comboAtLanding;
    const grew = atLanding !== undefined
      ? atLanding[0] !== this._combo.multiplier || atLanding[1] !== this._combo.bonus
      : !this._combo.isEmpty;
    if (grew) {
      if (perfect) this._combo.addBonus(this._combo.points * Tuning.perfectBonus);
      this._speed = Math.min(this.level.maxSpeed, this._speed + (perfect ? Tuning.speedPerPerfectLanding : Tuning.speedPerLanding));
    }
    events.push(RunEvent.Landed(perfect && grew));
    if (this._combo.isEmpty) {
      this._comboLinkLeft = undefined;
      this.comboAtLanding = undefined;
    } else if (grew) {
      // Keep it open: another trick soon keeps it going.
      this._comboLinkLeft = Tuning.comboLinkTime;
      this.comboAtLanding = [this._combo.multiplier, this._combo.bonus];
    } else {
      this.bankCombo(events);
    }
    // A press made just before touchdown, still down, pops again right away,
    // so pressing a little early isn't punished.
    if (this.press === Press.Air) {
      this.press = Press.Ollie;
      this.ollie(events);
    }
  }

  /** Counts the combo into the score. */
  private bankCombo(events: RunEvent[]): void {
    this._comboLinkLeft = undefined;
    this.comboAtLanding = undefined;
    if (this._combo.isEmpty) return;
    const points = this._combo.total;
    this._score += points;
    if (points > this._bestCombo) {
      this._bestCombo = points;
      this._bestComboTricks = this._combo.text(2);
    }
    this._combo.clear();
    events.push(RunEvent.Banked(points));
  }

  private reportLandedTricks(events: RunEvent[]): void {
    for (const trick of this.tricksThisJump) events.push(RunEvent.LandedTrick(trick));
    this.tricksThisJump.length = 0;
  }

  /** Riding up a quarter pipe: the board follows the ramp, and leaving the lip launches you. */
  private rideRamps(before: number, events: RunEvent[]): void {
    let onRamp = false;
    for (let index = 0; index < this.level.features.length; index++) {
      const ramp = this.level.features[index];
      if (ramp.kind !== FeatureKind.Ramp || ramp.lane !== this._lane) continue;
      const start = this.position(index);
      if (this._x >= start && this._x < start + ramp.length) {
        this._height = ramp.rampHeight(this._x, start);
        onRamp = true;
      } else if (before < start + ramp.length && this._x >= start + ramp.length) {
        this.startJump();
        this._height = ramp.height;
        this._state = SkaterState.Airborne;
        this._verticalSpeed = Math.sqrt(2 * Tuning.gravity * (Tuning.quarterPipeAir - ramp.height));
        events.push(RunEvent.Launched);
        return;
      }
    }
    if (!onRamp) this._height = 0.0;
  }

  private bail(reason: BailReason, events: RunEvent[]): void {
    if (this._state.kind === 'grinding') events.push(RunEvent.GrindEnded);
    this._state = SkaterState.Bailed(Tuning.bailTime);
    this._combo.clear();
    this._comboLinkLeft = undefined;
    this.comboAtLanding = undefined;
    this.leftGrind = undefined;
    this.tricksThisJump.length = 0;
    this.finishAirTrick();
    this.sinceTrickEnded = undefined;
    this.press = Press.None;
    events.push(RunEvent.Bail(reason));
  }

  private getUp(): void {
    this._state = SkaterState.Rolling;
    this._speed = Tuning.speedAfterBail;
    this._verticalSpeed = 0.0;
  }

  // Letters

  private collectLetters(events: RunEvent[]): void {
    for (const pickup of this.level.letters) {
      if (this._lettersFound.has(pickup.index)) continue;
      if (pickup.lane !== this._lane || this.isBailed ||
        Math.abs(pickup.x - this._x) > Tuning.letterReachX ||
        pickup.height < this._height - 4 || pickup.height > this._height + Tuning.letterReachUp
      ) continue;
      this._lettersFound.add(pickup.index);
      this._score += Tuning.letterPoints;
      events.push(RunEvent.Letter(pickup.index, pickup.letter));
    }
  }

  // Clearing things

  /** Watches what the skater passes over. Getting all the way past something without
   *  touching down on it earns its clear points, times the hardest trick done over it. */
  private trackClearing(events: RunEvent[]): void {
    for (let index = 0; index < this.level.features.length; index++) {
      const feature = this.level.features[index];
      if (!(feature.clearPoints > 0 || this.inGaps.has(index))) continue;
      if (this.overlaps(index)) {
        const clean = this._state === SkaterState.Airborne && this._height >= feature.height - Tuning.grindSnapBelow;
        if (clean && !this.spoiled.has(index)) {
          const style = this._airTrick?.trick?.clearStyle ?? 1.0;
          this.passingOver.set(index, Math.max(this.passingOver.get(index) ?? 1.0, style));
        } else {
          this.passingOver.delete(index);
          this.spoiled.add(index);
        }
        continue;
      }
      this.spoiled.delete(index);
      const style = this.passingOver.get(index);
      if (style === undefined) continue;
      this.passingOver.delete(index);
      // Only for going past it, not for it passing you.
      if (!(this._x - Tuning.skaterHalfWidth > this.position(index) + feature.length) || this.isBailed) continue;
      this.clearedThisJump.add(index);
      const points = toInt(feature.clearPoints * style);
      if (points > 0) {
        this.addBonus(points);
        events.push(RunEvent.Cleared(feature.style, style, points));
      }
    }
    this.checkOverGaps(events);
  }

  /** Bonus points onto the combo; straight into the score if it has just been banked. */
  private addBonus(points: number): void {
    if (this._combo.isEmpty) {
      this._score += points;
    } else {
      this._combo.addBonus(points);
    }
  }

  // Named gaps

  private checkOverGaps(events: RunEvent[]): void {
    this.level.gaps.forEach((gap, index) => {
      if (this.gapsThisJump.has(index)) return;
      if (gap.kind.kind !== 'over' || this.gapFeatures[index].length === 0 ||
        !this.gapFeatures[index].every((it) => this.clearedThisJump.has(it))
      ) return;
      this.award(index, events);
    });
  }

  private checkTransfers(feature: number, events: RunEvent[]): void {
    const leftGrind = this.leftGrind;
    try {
      if (leftGrind === undefined) return;
      this.level.gaps.forEach((gap, index) => {
        if (this.gapsThisJump.has(index)) return;
        const parts = this.gapFeatures[index];
        if (gap.kind.kind !== 'transfer' || !(parts.length === 2 && parts[0] === leftGrind && parts[1] === feature)) return;
        this.award(index, events);
      });
    } finally {
      this.leftGrind = undefined;
    }
  }

  private award(index: number, events: RunEvent[]): void {
    this.gapsThisJump.add(index);
    const gap = this.level.gaps[index];
    this.addBonus(gap.points);
    events.push(RunEvent.GapDone(gap.name, gap.points));
  }

  // Collisions

  private overlaps(index: number): boolean {
    const feature = this.level.features[index];
    const start = this.position(index);
    return feature.lane === this._lane &&
      this._x + Tuning.skaterHalfWidth >= start &&
      this._x - Tuning.skaterHalfWidth <= start + feature.length;
  }

  /** Something in the way at this height, if there is. Holes and low curbs never are. */
  private blockingFeature(height: number): number | undefined {
    for (let index = 0; index < this.level.features.length; index++) {
      const feature = this.level.features[index];
      if (feature.kind === FeatureKind.Hole || feature.kind === FeatureKind.Ramp ||
        feature.kind === FeatureKind.Decor || feature.isLow
      ) continue;
      if (this.overlaps(index) && height < feature.height - Tuning.grindSnapBelow) return index;
    }
    return undefined;
  }

  /** True when the skater's wheels are over a hole in their lane. */
  private get isOverHole(): boolean {
    for (let index = 0; index < this.level.features.length; index++) {
      const feature = this.level.features[index];
      const start = this.position(index);
      if (feature.kind === FeatureKind.Hole && feature.lane === this._lane &&
        this._x >= start + 3 && this._x <= start + feature.length - 3) return true;
    }
    return false;
  }

  /** The feature the skater is coming down onto, if any. */
  private landingFeature(previousHeight: number): number | undefined {
    for (let index = 0; index < this.level.features.length; index++) {
      const feature = this.level.features[index];
      if (feature.kind === FeatureKind.Hole || feature.kind === FeatureKind.Ramp || feature.kind === FeatureKind.Decor) continue;
      // Rails pull you in from a little above. Cones only count if you really touch them.
      const snap = feature.isGrindable ? Tuning.grindSnap : 0.0;
      if (this.overlaps(index) &&
        previousHeight >= feature.height - Tuning.grindSnapBelow &&
        this._height <= feature.height + snap) return index;
    }
    return undefined;
  }
}
