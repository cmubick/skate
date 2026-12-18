//
//  Tricks.ts
//
//  The tricks, what they're worth, and the combo that chains them.
//  Ported from android/rules/.../Tricks.kt (itself from skate/Rules/Tricks.swift).
//

import { SwipeDirection } from './Gestures';
import { toInt } from './SwiftMath';

export class Trick {
  static readonly Ollie = new Trick('Ollie', 0);
  static readonly Grab = new Trick('Grab', 1);
  static readonly Kickflip = new Trick('Kickflip', 2);
  static readonly Heelflip = new Trick('Heelflip', 3);
  static readonly ShoveIt = new Trick('ShoveIt', 4);
  static readonly ThreeSixtyFlip = new Trick('ThreeSixtyFlip', 5);
  static readonly FiftyFifty = new Trick('FiftyFifty', 6);
  static readonly Boardslide = new Trick('Boardslide', 7);
  static readonly entries: readonly Trick[] = [
    Trick.Ollie, Trick.Grab, Trick.Kickflip, Trick.Heelflip,
    Trick.ShoveIt, Trick.ThreeSixtyFlip, Trick.FiftyFifty, Trick.Boardslide,
  ];
  private constructor(readonly name: string, readonly ordinal: number) {}
  toString(): string { return this.name; }

  /** What the player sees (Swift: `name`). */
  get displayName(): string {
    switch (this) {
      case Trick.Ollie: return 'OLLIE';
      case Trick.Grab: return 'GRAB';
      case Trick.Kickflip: return 'KICKFLIP';
      case Trick.Heelflip: return 'HEELFLIP';
      case Trick.ShoveIt: return 'SHOVE-IT';
      case Trick.ThreeSixtyFlip: return '360 FLIP';
      case Trick.FiftyFifty: return '50-50';
      default: return 'BOARDSLIDE';
    }
  }

  get basePoints(): number {
    switch (this) {
      case Trick.Ollie: return 50.0;
      case Trick.Grab: return 100.0;
      case Trick.Kickflip: case Trick.Heelflip: case Trick.ShoveIt: return 150.0;
      case Trick.ThreeSixtyFlip: return 300.0;
      case Trick.FiftyFifty: return 100.0;
      default: return 150.0; // Boardslide
    }
  }

  /** Extra points for each second a grind lasts, or a grab is held past the hold threshold. */
  get pointsPerSecond(): number {
    switch (this) {
      case Trick.Grab: return 250.0;
      case Trick.FiftyFifty: return 100.0;
      case Trick.Boardslide: return 150.0;
      default: return 0.0;
    }
  }

  /** How long the trick takes in the air. The board has to be back under your
   *  feet before you land, or you bail. Grabs last as long as you hold them. */
  get airTime(): number {
    switch (this) {
      case Trick.Grab: return 0.22;
      case Trick.Kickflip: case Trick.Heelflip: return 0.32;
      case Trick.ShoveIt: return 0.34;
      case Trick.ThreeSixtyFlip: return 0.46;
      default: return 0.0;
    }
  }

  get isGrind(): boolean { return this === Trick.FiftyFifty || this === Trick.Boardslide; }

  /** How much the trick multiplies the points for clearing something while you do it. */
  get clearStyle(): number {
    switch (this) {
      case Trick.Grab: return 1.5;
      case Trick.Kickflip: case Trick.Heelflip: case Trick.ShoveIt: return 2.0;
      case Trick.ThreeSixtyFlip: return 3.0;
      default: return 1.0;
    }
  }

  /** The flip trick for a swipe in the air. */
  static flip(direction: SwipeDirection): Trick {
    switch (direction) {
      case SwipeDirection.Left: return Trick.Kickflip;
      case SwipeDirection.Right: return Trick.Heelflip;
      case SwipeDirection.Down: return Trick.ShoveIt;
      default: return Trick.ThreeSixtyFlip; // Up
    }
  }
}

/** One trick on the combo, with the points it's worth so far (Kotlin: `Combo.Entry`). */
export class ComboEntry {
  constructor(readonly trick: Trick, public points: number) {}
  copy(): ComboEntry { return new ComboEntry(this.trick, this.points); }
}

/**
 * The tricks done since you last touched flat ground. Each one adds 1 to the
 * multiplier. Landing clean banks it; bailing loses it.
 *
 * Swift's Combo is a struct, copied when assigned; here `copy()` makes the copy.
 */
export class Combo {
  static readonly Entry = ComboEntry;

  private readonly _entries: ComboEntry[] = [];
  get entries(): readonly ComboEntry[] { return this._entries; }

  /** Points for things cleared along the way. They ride on the combo's multiplier too. */
  private _bonus = 0.0;
  get bonus(): number { return this._bonus; }

  get isEmpty(): boolean { return this._entries.length === 0; }
  get multiplier(): number { return this._entries.length; }
  get points(): number { return toInt(this._entries.reduce((sum, entry) => sum + entry.points, this._bonus)); }
  get total(): number { return this.points * this.multiplier; }

  add(trick: Trick): void {
    this._entries.push(new ComboEntry(trick, trick.basePoints));
  }

  /** Adds points to the latest trick, for a grind or grab that is still going. */
  extendLast(points: number): void {
    if (this._entries.length === 0) return;
    this._entries[this._entries.length - 1].points += points;
  }

  addBonus(points: number): void {
    this._bonus += points;
  }

  clear(): void {
    this._entries.length = 0;
    this._bonus = 0.0;
  }

  copy(): Combo {
    const copy = new Combo();
    this._entries.forEach((it) => copy._entries.push(it.copy()));
    copy._bonus = this._bonus;
    return copy;
  }

  /** The combo as the player sees it, newest tricks last. */
  text(maxTricks = 3): string {
    if (this._entries.length === 0) return '';
    const names = this._entries.slice(Math.max(0, this._entries.length - maxTricks)).map((it) => it.trick.displayName);
    const lead = this._entries.length > maxTricks ? '... + ' : '';
    return lead + names.join(' + ');
  }
}
