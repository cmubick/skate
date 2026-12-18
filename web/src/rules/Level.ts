//
//  Level.ts
//
//  A run is one hand-built spot: things to ollie over, things to grind and
//  holes to clear, each in one of three lanes, the city's letters to find, and
//  a finish line. Ported from android/rules/.../Level.kt (itself from skate/Rules/Level.swift).
//

import { rounded } from './SwiftMath';
import { Tuning } from './Tuning';
import type { Goal } from './Goals';
import { PortlandSpots } from './Cities';
import { TutorialStreet } from './Tutorial';

/** The three lanes, back to front. The back lane is highest on screen. */
export class Lane {
  static readonly Back = new Lane('Back', 0, 0);
  static readonly Middle = new Lane('Middle', 1, 1);
  static readonly Front = new Lane('Front', 2, 2);
  static readonly entries: readonly Lane[] = [Lane.Back, Lane.Middle, Lane.Front];
  private constructor(readonly name: string, readonly ordinal: number, readonly raw: number) {}
  toString(): string { return this.name; }

  /** The lane one step toward the back (up on screen), if there is one. */
  get up(): Lane | undefined { return Lane.entries.find((it) => it.raw === this.raw - 1); }

  /** The lane one step toward the front (down on screen), if there is one. */
  get down(): Lane | undefined { return Lane.entries.find((it) => it.raw === this.raw + 1); }
}

/** How a feature looks. Each spot has its own. */
export class FeatureStyle {
  // Things to grind.
  static readonly Rail = new FeatureStyle('Rail', 0);
  static readonly Handrail = new FeatureStyle('Handrail', 1);
  static readonly Ledge = new FeatureStyle('Ledge', 2);
  static readonly Bench = new FeatureStyle('Bench', 3);
  static readonly Curb = new FeatureStyle('Curb', 4);
  static readonly Fountain = new FeatureStyle('Fountain', 5);
  static readonly Tracks = new FeatureStyle('Tracks', 6);
  static readonly Funbox = new FeatureStyle('Funbox', 7);
  static readonly Barrier = new FeatureStyle('Barrier', 8);
  // Things in the way.
  static readonly Cone = new FeatureStyle('Cone', 9);
  static readonly Planter = new FeatureStyle('Planter', 10);
  static readonly Pedestrian = new FeatureStyle('Pedestrian', 11);
  static readonly Runner = new FeatureStyle('Runner', 12);
  static readonly Biker = new FeatureStyle('Biker', 13);
  static readonly Skater = new FeatureStyle('Skater', 14);
  static readonly Dog = new FeatureStyle('Dog', 15);
  static readonly Cart = new FeatureStyle('Cart', 16);
  static readonly BrokenCar = new FeatureStyle('BrokenCar', 17);
  static readonly Car = new FeatureStyle('Car', 18);
  static readonly Train = new FeatureStyle('Train', 19);
  static readonly Penguin = new FeatureStyle('Penguin', 20);
  static readonly Goat = new FeatureStyle('Goat', 21);
  // Portland street furniture and the Zoo Bomb's own traffic.
  static readonly Bubbler = new FeatureStyle('Bubbler', 22);
  static readonly ZooTrain = new FeatureStyle('ZooTrain', 23);
  static readonly MiniBike = new FeatureStyle('MiniBike', 24);
  // Just for looking at.
  static readonly MillEnds = new FeatureStyle('MillEnds', 25);
  // Open manholes.
  static readonly Hole = new FeatureStyle('Hole', 26);
  // Quarter pipes: roll up one and fly off the lip.
  static readonly QuarterPipe = new FeatureStyle('QuarterPipe', 27);

  static readonly entries: readonly FeatureStyle[] = [
    FeatureStyle.Rail, FeatureStyle.Handrail, FeatureStyle.Ledge, FeatureStyle.Bench, FeatureStyle.Curb,
    FeatureStyle.Fountain, FeatureStyle.Tracks, FeatureStyle.Funbox, FeatureStyle.Barrier,
    FeatureStyle.Cone, FeatureStyle.Planter, FeatureStyle.Pedestrian, FeatureStyle.Runner, FeatureStyle.Biker,
    FeatureStyle.Skater, FeatureStyle.Dog, FeatureStyle.Cart, FeatureStyle.BrokenCar, FeatureStyle.Car,
    FeatureStyle.Train, FeatureStyle.Penguin, FeatureStyle.Goat,
    FeatureStyle.Bubbler, FeatureStyle.ZooTrain, FeatureStyle.MiniBike,
    FeatureStyle.MillEnds,
    FeatureStyle.Hole,
    FeatureStyle.QuarterPipe,
  ];

  private constructor(readonly name: string, readonly ordinal: number) {}
  toString(): string { return this.name; }

  /** What it's called when you clear it (Swift: `name`). */
  get displayName(): string {
    switch (this) {
      case FeatureStyle.Rail: return 'RAIL';
      case FeatureStyle.Handrail: return 'HANDRAIL';
      case FeatureStyle.Ledge: return 'LEDGE';
      case FeatureStyle.Bench: return 'BENCH';
      case FeatureStyle.Curb: return 'CURB';
      case FeatureStyle.Fountain: return 'FOUNTAIN';
      case FeatureStyle.Tracks: return 'TRACKS';
      case FeatureStyle.Funbox: return 'FUNBOX';
      case FeatureStyle.Barrier: return 'BARRIER';
      case FeatureStyle.Cone: return 'CONE';
      case FeatureStyle.Planter: return 'PLANTER';
      case FeatureStyle.Pedestrian: return 'WALKER';
      case FeatureStyle.Runner: return 'RUNNER';
      case FeatureStyle.Biker: return 'BIKE';
      case FeatureStyle.Skater: return 'SKATER';
      case FeatureStyle.Dog: return 'ANGIE';
      case FeatureStyle.Cart: return 'CART';
      case FeatureStyle.BrokenCar: case FeatureStyle.Car: return 'CAR';
      case FeatureStyle.Train: return 'TRAIN';
      case FeatureStyle.Penguin: return 'PENGUIN';
      case FeatureStyle.Goat: return 'GOAT';
      case FeatureStyle.Hole: return 'MANHOLE';
      case FeatureStyle.QuarterPipe: return 'QUARTER PIPE';
      case FeatureStyle.Bubbler: return 'BUBBLER';
      case FeatureStyle.ZooTrain: return 'ZOO TRAIN';
      case FeatureStyle.MiniBike: return 'ZOOBOMBER';
      default: return 'MILL ENDS PARK'; // MillEnds
    }
  }
}

/** What a feature does (Kotlin: `Feature.Kind`, also reachable as `Feature.Kind`). */
export class FeatureKind {
  /** A thin rail on posts. Grindable. */
  static readonly Rail = new FeatureKind('Rail', 0);
  /** A solid ledge, bench or curb. Grindable. */
  static readonly Ledge = new FeatureKind('Ledge', 1);
  /** Anything to ollie over or go around. Landing on it is a bail. */
  static readonly Block = new FeatureKind('Block', 2);
  /** A gap in the ground. Rolling into it is a bail; ollie over it. */
  static readonly Hole = new FeatureKind('Hole', 3);
  /** A ramp you roll up and launch off. */
  static readonly Ramp = new FeatureKind('Ramp', 4);
  /** Scenery on the street that nothing bumps into. */
  static readonly Decor = new FeatureKind('Decor', 5);
  static readonly entries: readonly FeatureKind[] = [
    FeatureKind.Rail, FeatureKind.Ledge, FeatureKind.Block, FeatureKind.Hole, FeatureKind.Ramp, FeatureKind.Decor,
  ];
  private constructor(readonly name: string, readonly ordinal: number) {}
  toString(): string { return this.name; }
}

export class Feature {
  static readonly Kind = FeatureKind;

  constructor(
    readonly kind: FeatureKind,
    readonly style: FeatureStyle,
    readonly lane: Lane,
    /** Where it starts along the street. Moving things start here once they come on screen. */
    readonly x: number,
    readonly length: number,
    readonly height: number,
    /** Pixels per second, once it's on screen. Negative comes toward you; positive goes
     *  the same way you do, only slower. */
    readonly velocity: number = 0.0,
  ) {}

  copy(changes: Partial<Pick<Feature, 'kind' | 'style' | 'lane' | 'x' | 'length' | 'height' | 'velocity'>>): Feature {
    return new Feature(
      changes.kind ?? this.kind, changes.style ?? this.style, changes.lane ?? this.lane,
      changes.x ?? this.x, changes.length ?? this.length, changes.height ?? this.height,
      changes.velocity ?? this.velocity,
    );
  }

  get end(): number { return this.x + this.length; }
  get isGrindable(): boolean { return this.kind === FeatureKind.Rail || this.kind === FeatureKind.Ledge; }
  get isMoving(): boolean { return this.velocity !== 0.0; }
  /** Low things, like curbs and train tracks, don't stop you rolling; you can only grind them. */
  get isLow(): boolean { return this.height <= Tuning.lowFeatureHeight; }

  /** Points for getting all the way over it in the air: more for bigger things, and
   *  more again for things on the move. Low curbs and tracks aren't worth anything.
   *  The trick you're doing on the way over multiplies this (see `Trick.clearStyle`). */
  get clearPoints(): number {
    if (this.kind === FeatureKind.Ramp || this.kind === FeatureKind.Decor ||
      !(this.kind === FeatureKind.Hole || !this.isLow)) return 0.0;
    const size = Tuning.clearBase + this.height * Tuning.clearPerHeight + this.length * Tuning.clearPerLength;
    const moving = this.isMoving
      ? Tuning.clearMovingBase + Math.abs(this.velocity) / Tuning.clearMovingSpeedPerStep
      : 1.0;
    return rounded((size * moving) / 5) * 5;
  }

  /** How high the ramp is this far along it. */
  rampHeight(position: number, start: number): number {
    const along = Math.max(0.0, Math.min(1.0, (position - start) / this.length));
    return rounded(this.height * along * along);
  }

  // Things to grind

  static rail(lane: Lane, x: number, length: number, height = 14.0): Feature {
    return new Feature(FeatureKind.Rail, FeatureStyle.Rail, lane, x, length, height);
  }

  static handrail(lane: Lane, x: number, length: number): Feature {
    return new Feature(FeatureKind.Rail, FeatureStyle.Handrail, lane, x, length, 14.0);
  }

  static ledge(lane: Lane, x: number, length: number, height = 10.0): Feature {
    return new Feature(FeatureKind.Ledge, FeatureStyle.Ledge, lane, x, length, height);
  }

  static bench(lane: Lane, x: number, length = 36.0): Feature {
    return new Feature(FeatureKind.Ledge, FeatureStyle.Bench, lane, x, length, 9.0);
  }

  static curb(lane: Lane, x: number, length: number): Feature {
    return new Feature(FeatureKind.Ledge, FeatureStyle.Curb, lane, x, length, 5.0);
  }

  static fountain(lane: Lane, x: number, length = 72.0): Feature {
    return new Feature(FeatureKind.Ledge, FeatureStyle.Fountain, lane, x, length, 12.0);
  }

  static tracks(lane: Lane, x: number, length: number): Feature {
    return new Feature(FeatureKind.Rail, FeatureStyle.Tracks, lane, x, length, 3.0);
  }

  static funbox(lane: Lane, x: number, length = 64.0): Feature {
    return new Feature(FeatureKind.Ledge, FeatureStyle.Funbox, lane, x, length, 11.0);
  }

  static barrier(lane: Lane, x: number, length = 40.0): Feature {
    return new Feature(FeatureKind.Ledge, FeatureStyle.Barrier, lane, x, length, 11.0);
  }

  // Things in the way

  static cone(lane: Lane, x: number): Feature {
    return new Feature(FeatureKind.Block, FeatureStyle.Cone, lane, x, 9.0, 12.0);
  }

  static planter(lane: Lane, x: number, length = 24.0, height = 16.0): Feature {
    return new Feature(FeatureKind.Block, FeatureStyle.Planter, lane, x, length, height);
  }

  /** Someone walking toward you. Too tall to ollie: go around. */
  static pedestrian(lane: Lane, x: number, speed = 14.0): Feature {
    return new Feature(FeatureKind.Block, FeatureStyle.Pedestrian, lane, x, 10.0, 21.0, -speed);
  }

  /** A jogger going your way, slower than you. */
  static runner(lane: Lane, x: number): Feature {
    return new Feature(FeatureKind.Block, FeatureStyle.Runner, lane, x, 12.0, 21.0, 30.0);
  }

  /** A cyclist going your way, rider and all as tall as you: go around. */
  static biker(lane: Lane, x: number, speed = 50.0): Feature {
    return new Feature(FeatureKind.Block, FeatureStyle.Biker, lane, x, 22.0, 22.0, speed);
  }

  /** Another skater, cruising slower than you. */
  static skater(lane: Lane, x: number): Feature {
    return new Feature(FeatureKind.Block, FeatureStyle.Skater, lane, x, 12.0, 22.0, 40.0);
  }

  /** Angie, out for a walk. */
  static dog(lane: Lane, x: number): Feature {
    return new Feature(FeatureKind.Block, FeatureStyle.Dog, lane, x, 15.0, 11.0, -10.0);
  }

  static cart(lane: Lane, x: number): Feature {
    return new Feature(FeatureKind.Block, FeatureStyle.Cart, lane, x, 15.0, 13.0);
  }

  static brokenCar(lane: Lane, x: number): Feature {
    return new Feature(FeatureKind.Block, FeatureStyle.BrokenCar, lane, x, 40.0, 17.0);
  }

  /** A car coming up the street toward you. */
  static car(lane: Lane, x: number, speed = 60.0): Feature {
    return new Feature(FeatureKind.Block, FeatureStyle.Car, lane, x, 40.0, 17.0, -speed);
  }

  /** A light rail train. Far too big to ollie: get out of its lane. */
  static train(lane: Lane, x: number): Feature {
    return new Feature(FeatureKind.Block, FeatureStyle.Train, lane, x, 150.0, 40.0, -80.0);
  }

  static penguin(lane: Lane, x: number): Feature {
    return new Feature(FeatureKind.Block, FeatureStyle.Penguin, lane, x, 8.0, 11.0, -8.0);
  }

  static goat(lane: Lane, x: number): Feature {
    return new Feature(FeatureKind.Block, FeatureStyle.Goat, lane, x, 16.0, 13.0, -12.0);
  }

  // Portland

  /** A Benson Bubbler: a bronze drinking fountain with four bowls. Ollie it. */
  static bubbler(lane: Lane, x: number): Feature {
    return new Feature(FeatureKind.Block, FeatureStyle.Bubbler, lane, x, 8.0, 11.0);
  }

  /** Mill Ends Park, the smallest park in the world: a little circle of plants. Roll right past it. */
  static millEnds(lane: Lane, x: number): Feature {
    return new Feature(FeatureKind.Decor, FeatureStyle.MillEnds, lane, x, 10.0, 0.0);
  }

  /** The Washington Park & Zoo Railway's little train, chugging up toward you. */
  static zooTrain(lane: Lane, x: number): Feature {
    return new Feature(FeatureKind.Block, FeatureStyle.ZooTrain, lane, x, 56.0, 16.0, -30.0);
  }

  /** A Zoobomber on a little kids' bike, bombing the hill with you. */
  static miniBike(lane: Lane, x: number, speed = 60.0): Feature {
    return new Feature(FeatureKind.Block, FeatureStyle.MiniBike, lane, x, 16.0, 20.0, speed);
  }

  // Ramps

  /** A quarter pipe facing you: ride up it and you're launched high off the lip. */
  static quarterPipe(lane: Lane, x: number, length = 36.0): Feature {
    return new Feature(FeatureKind.Ramp, FeatureStyle.QuarterPipe, lane, x, length, Tuning.quarterPipeLip);
  }

  // Holes

  /** An open manhole, about two feet across next to the skater. */
  static hole(lane: Lane, x: number, length = 14.0): Feature {
    return new Feature(FeatureKind.Hole, FeatureStyle.Hole, lane, x, length, 0.0);
  }
}

/** One of the city's letters, floating somewhere along a run. */
export class LetterPickup {
  constructor(
    /** Its place in the city's name (P is 0 in Portland). */
    readonly index: number,
    /** One character (Kotlin: `Char`). */
    readonly letter: string,
    readonly lane: Lane,
    readonly x: number,
    /** How high its bottom is above the lane. Up to 16 can be reached rolling; higher needs an ollie. */
    readonly height: number,
  ) {}
}

/** The look of a spot: its sky, backdrops and ground. */
export class Theme {
  static readonly Downtown = new Theme('Downtown', 0);
  static readonly Skidmore = new Theme('Skidmore', 1);
  static readonly Burnside = new Theme('Burnside', 2);
  static readonly NorthPortland = new Theme('NorthPortland', 3);
  static readonly Waterfront = new Theme('Waterfront', 4);
  static readonly ZooBomb = new Theme('ZooBomb', 5);
  static readonly entries: readonly Theme[] = [
    Theme.Downtown, Theme.Skidmore, Theme.Burnside, Theme.NorthPortland, Theme.Waterfront, Theme.ZooBomb,
  ];
  private constructor(readonly name: string, readonly ordinal: number) {}
  toString(): string { return this.name; }
}

/** What a level is made of: Kotlin's named constructor arguments, as an options object. */
export interface LevelInit {
  id: string;
  name: string;
  theme: Theme;
  /** Where the finish line is. */
  length: number;
  features: readonly Feature[];
  letters?: readonly LetterPickup[];
  startX?: number;
  startLane?: Lane;
  /** Speed gained every second, for downhill runs. */
  acceleration?: number;
  maxSpeed?: number;
  /** Show the how-to-play hints along the way. */
  showsHints?: boolean;
  /** Named jumps worth a bonus. */
  gaps?: readonly Gap[];
  /** Things to do here, kept once done. */
  goals?: readonly Goal[];
}

export class Level {
  readonly id: string;
  readonly name: string;
  readonly theme: Theme;
  /** Where the finish line is. */
  readonly length: number;
  readonly features: readonly Feature[];
  readonly letters: readonly LetterPickup[];
  readonly startX: number;
  readonly startLane: Lane;
  /** Speed gained every second, for downhill runs. */
  readonly acceleration: number;
  readonly maxSpeed: number;
  /** Show the how-to-play hints along the way. */
  readonly showsHints: boolean;
  /** Named jumps worth a bonus. */
  readonly gaps: readonly Gap[];
  /** Things to do here, kept once done. */
  readonly goals: readonly Goal[];

  constructor(init: LevelInit) {
    this.id = init.id;
    this.name = init.name;
    this.theme = init.theme;
    this.length = init.length;
    this.features = init.features;
    this.letters = init.letters ?? [];
    this.startX = init.startX ?? 40.0;
    this.startLane = init.startLane ?? Lane.Middle;
    this.acceleration = init.acceleration ?? 0.0;
    this.maxSpeed = init.maxSpeed ?? Tuning.maxSpeed;
    this.showsHints = init.showsHints ?? false;
    this.gaps = init.gaps ?? [];
    this.goals = init.goals ?? [];
  }

  copy(changes: Partial<LevelInit>): Level {
    return new Level({
      id: this.id, name: this.name, theme: this.theme, length: this.length, features: this.features,
      letters: this.letters, startX: this.startX, startLane: this.startLane, acceleration: this.acceleration,
      maxSpeed: this.maxSpeed, showsHints: this.showsHints, gaps: this.gaps, goals: this.goals,
      ...changes,
    });
  }

  // The spots. Kotlin declares these as extension vals on `Level.Companion` in Cities.kt
  // and Tutorial.kt; here they're static getters so call sites read the same
  // (`Level.downtown`). Each is built once, the first time it's asked for.

  /** The grey-box street from the feel prototype, now the tutorial spot. */
  static get downtown(): Level { return PortlandSpots.downtown(); }
  /** Old Town: light rail trains down the tracks, people on the plaza, and the fountain. */
  static get skidmoreFountain(): Level { return PortlandSpots.skidmoreFountain(); }
  /** Under the bridge: rails, funboxes, holes, and other skaters in the way. */
  static get burnsideSkatepark(): Level { return PortlandSpots.burnsideSkatepark(); }
  /** Shopping carts and broken-down cars; curbs and park benches to grind. */
  static get northPortland(): Level { return PortlandSpots.northPortland(); }
  /** The esplanade along the river: runners, bikes, dogs, and open manholes. */
  static get southeastWaterfront(): Level { return PortlandSpots.southeastWaterfront(); }
  /** Down the hill from the zoo: the hardest spot. */
  static get zooBomb(): Level { return PortlandSpots.zooBomb(); }
  /** The practice street (see Tutorial.ts). */
  static get tutorial(): Level { return TutorialStreet.tutorial(); }
}

/** How a gap is made (Kotlin: `Gap.Kind`, also reachable as `Gap.Kind`). */
export type GapKind =
  /** Get over everything that starts in `lane` from `from` to `to`, in one jump. */
  | { readonly kind: 'over'; readonly lane: Lane; readonly from: number; readonly to: number }
  /** Grind the thing starting at `from`, then land a grind on the one starting at `to`,
   *  without touching the ground in between. */
  | { readonly kind: 'transfer'; readonly lane: Lane; readonly from: number; readonly to: number };

export const GapKind = {
  Over: (lane: Lane, from: number, to: number): GapKind => ({ kind: 'over', lane, from, to }),
  Transfer: (lane: Lane, from: number, to: number): GapKind => ({ kind: 'transfer', lane, from, to }),
};

/** A named jump. Pull it off for a fat bonus on the combo. */
export class Gap {
  static readonly Kind = GapKind;

  constructor(
    readonly name: string,
    readonly points: number,
    readonly kind: GapKind,
    /** What to do, in a few words, shown beside the gap's goal before it's done:
     *  "BENCH+MANHOLE". It has to fit beside the name on the narrowest screen (a test checks). */
    readonly hint: string = '',
  ) {}

  /** The features this gap is made of, by their place in the level. */
  features(level: Level): number[] {
    const kind = this.kind;
    switch (kind.kind) {
      case 'over': {
        const result: number[] = [];
        level.features.forEach((feature, index) => {
          if (feature.lane === kind.lane && feature.x >= kind.from && feature.x <= kind.to) result.push(index);
        });
        return result;
      }
      case 'transfer': {
        const start = level.features.findIndex((it) => it.lane === kind.lane && it.x === kind.from);
        const end = level.features.findIndex((it) => it.lane === kind.lane && it.x === kind.to);
        return start < 0 || end < 0 ? [] : [start, end];
      }
    }
  }
}

// So `Feature.Kind`, `Gap.Kind` work as types too, as in the Kotlin.
export declare namespace Feature {
  type Kind = FeatureKind;
}
export declare namespace Gap {
  type Kind = GapKind;
}
