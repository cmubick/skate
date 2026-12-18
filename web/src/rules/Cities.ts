//
//  Cities.ts
//
//  The cities and their spots. Portland is the one you can skate; the rest are
//  coming soon. Each spot hides a couple of the city's letters.
//  Ported from android/rules/.../Cities.kt (itself from skate/Rules/Cities.swift): keep them the same.
//
//  Kotlin declares each spot as an extension val on `Level.Companion` (`Level.downtown`).
//  Here they're built by `PortlandSpots` below, and Level.ts exposes them as static
//  getters, so call sites still read `Level.downtown`. Everything is built lazily, the
//  first time it's asked for, so Level.ts and this file can import each other.
//

import { Feature, FeatureStyle, Gap, Lane, Level, LetterPickup, Theme } from './Level';
import { Goal } from './Goals';
import { Trick } from './Tricks';

/** Kotlin's `by lazy`: builds the value the first time it's asked for. */
function lazy<T>(make: () => T): () => T {
  let value: T | undefined;
  let made = false;
  return () => {
    if (!made) {
      value = make();
      made = true;
    }
    return value as T;
  };
}

export class City {
  constructor(
    readonly id: string,
    readonly name: string,
    readonly isOpen: boolean,
    readonly levels: readonly Level[],
  ) {}

  /** The letters to find: the city's name without spaces, one character each (Kotlin: `List<Char>`). */
  get letters(): string[] { return this.name.split('').filter((it) => it !== ' '); }

  private static readonly lazyPortland = lazy(() => new City(
    'portland', 'PORTLAND', true,
    [
      Level.downtown, Level.skidmoreFountain, Level.burnsideSkatepark,
      Level.northPortland, Level.southeastWaterfront, Level.zooBomb,
    ],
  ));

  static get portland(): City { return City.lazyPortland(); }

  private static readonly lazyAll = lazy((): readonly City[] => [
    City.portland,
    new City('sanfrancisco', 'SAN FRANCISCO', false, []),
    new City('losangeles', 'LOS ANGELES', false, []),
    new City('newyork', 'NEW YORK', false, []),
    new City('fresno', 'FRESNO', false, []),
    new City('sacramento', 'SACRAMENTO', false, []),
    new City('austin', 'AUSTIN', false, []),
    new City('seattle', 'SEATTLE', false, []),
    new City('astoria', 'ASTORIA', false, []),
  ]);

  static get all(): readonly City[] { return City.lazyAll(); }
}

function letter(index: number, lane: Lane, x: number, height: number): LetterPickup {
  return new LetterPickup(index, 'PORTLAND'[index], lane, x, height);
}

/** Portland's spots. Use them as `Level.downtown` and so on. */
export const PortlandSpots = {
  /** The grey-box street from the feel prototype, now the tutorial spot. */
  downtown: lazy(() => new Level({
    id: 'downtown', name: 'DOWNTOWN', theme: Theme.Downtown, length: 2960.0,
    features: [
      Feature.cone(Lane.Middle, 240.0),
      Feature.cone(Lane.Front, 352.0),
      Feature.rail(Lane.Back, 448.0, 80.0),
      Feature.ledge(Lane.Middle, 608.0, 56.0),
      Feature.cone(Lane.Front, 720.0),
      // A Benson Bubbler on the sidewalk.
      Feature.bubbler(Lane.Back, 760.0),
      Feature.cone(Lane.Front, 768.0),
      Feature.rail(Lane.Middle, 864.0, 104.0),
      Feature.cone(Lane.Back, 896.0),
      Feature.ledge(Lane.Back, 1056.0, 80.0),
      Feature.cone(Lane.Front, 1072.0),
      // Mill Ends Park, the world's smallest: too small to trip over.
      Feature.millEnds(Lane.Middle, 1080.0),
      // A pair of cones close together: needs a charged ollie, or a lane switch.
      Feature.cone(Lane.Middle, 1216.0), Feature.cone(Lane.Middle, 1245.0),
      Feature.rail(Lane.Front, 1344.0, 128.0),
      // Two short rails with a gap: transfer from one to the other.
      Feature.rail(Lane.Back, 1536.0, 56.0),
      Feature.bubbler(Lane.Front, 1600.0),
      Feature.rail(Lane.Back, 1624.0, 56.0),
      Feature.planter(Lane.Middle, 1760.0),
      Feature.ledge(Lane.Middle, 1888.0, 104.0),
      Feature.cone(Lane.Back, 1904.0), Feature.cone(Lane.Front, 1928.0),
      Feature.rail(Lane.Back, 2096.0, 160.0),
      Feature.cone(Lane.Front, 2272.0), Feature.cone(Lane.Front, 2320.0),
      Feature.bubbler(Lane.Middle, 2350.0),
      Feature.cone(Lane.Front, 2368.0),
      Feature.rail(Lane.Middle, 2448.0, 80.0),
      Feature.ledge(Lane.Middle, 2576.0, 80.0),
      // Cones across every lane: no way round, ollie it.
      Feature.cone(Lane.Back, 2752.0), Feature.cone(Lane.Middle, 2768.0), Feature.cone(Lane.Front, 2784.0),
    ],
    letters: [
      // P floats over the first rail: grind it to get it.
      letter(0, Lane.Back, 488.0, 28.0),
      letter(1, Lane.Middle, 1310.0, 6.0),
    ],
    showsHints: true,
    gaps: [
      new Gap('PIONEER GAP', 500, Gap.Kind.Transfer(Lane.Back, 1536.0, 1624.0), 'RAIL TO RAIL'),
      new Gap('DOUBLE CONE', 300, Gap.Kind.Over(Lane.Middle, 1216.0, 1245.0), '2 CONES 1 JUMP'),
    ],
    goals: [
      new Goal('downtown.score', 'SCORE 2000', Goal.Kind.Score(2000)),
      new Goal('downtown.letters', 'FIND 2 LETTERS', Goal.Kind.Letters),
      new Goal('downtown.gap', 'PIONEER GAP', Goal.Kind.GapNamed('PIONEER GAP')),
      new Goal('downtown.flip', 'FLIP A CONE', Goal.Kind.Clear(FeatureStyle.Cone, 2.0)),
      new Goal('downtown.clean', 'NO BAILS', Goal.Kind.NoBails),
    ],
  })),

  /** Old Town: light rail trains down the tracks, people on the plaza, and the fountain. */
  skidmoreFountain: lazy(() => new Level({
    id: 'skidmore', name: 'SKIDMORE FOUNTAIN', theme: Theme.Skidmore, length: 3050.0,
    features: [
      Feature.tracks(Lane.Middle, 200.0, 260.0),
      Feature.pedestrian(Lane.Back, 420.0),
      // Short enough to clear with a held ollie: the FOUNTAIN GAP.
      Feature.fountain(Lane.Back, 560.0, 44.0),
      Feature.pedestrian(Lane.Front, 640.0),
      // The first train comes down the middle lane: get out of its way.
      Feature.train(Lane.Middle, 980.0),
      Feature.tracks(Lane.Middle, 1240.0, 280.0),
      Feature.pedestrian(Lane.Back, 1320.0),
      Feature.pedestrian(Lane.Front, 1420.0),
      // The long basin: room for the GRIND FOUNTAIN goal, with R floating over it.
      Feature.fountain(Lane.Back, 1600.0, 132.0),
      Feature.train(Lane.Middle, 2000.0),
      Feature.pedestrian(Lane.Front, 2050.0),
      Feature.tracks(Lane.Middle, 2250.0, 320.0),
      Feature.fountain(Lane.Front, 2650.0),
      Feature.pedestrian(Lane.Back, 2700.0),
      Feature.pedestrian(Lane.Middle, 2860.0),
    ],
    letters: [
      letter(2, Lane.Back, 1640.0, 26.0),
      letter(3, Lane.Front, 2690.0, 26.0),
    ],
    gaps: [
      new Gap('FOUNTAIN GAP', 600, Gap.Kind.Over(Lane.Back, 560.0, 560.0), 'CLEAR FOUNTAIN'),
    ],
    goals: [
      new Goal('skidmore.score', 'SCORE 3000', Goal.Kind.Score(3000)),
      new Goal('skidmore.letters', 'FIND 2 LETTERS', Goal.Kind.Letters),
      new Goal('skidmore.gap', 'FOUNTAIN GAP', Goal.Kind.GapNamed('FOUNTAIN GAP')),
      new Goal('skidmore.grind', 'GRIND FOUNTAIN', Goal.Kind.Grind(FeatureStyle.Fountain, 1.0)),
      new Goal('skidmore.walker', 'OLLIE A WALKER', Goal.Kind.Clear(FeatureStyle.Pedestrian)),
    ],
  })),

  /** Under the bridge: rails, funboxes, holes, and other skaters in the way. */
  burnsideSkatepark: lazy(() => new Level({
    id: 'burnside', name: 'BURNSIDE SKATEPARK', theme: Theme.Burnside, length: 3000.0,
    features: [
      Feature.funbox(Lane.Middle, 220.0),
      Feature.skater(Lane.Front, 300.0),
      Feature.rail(Lane.Back, 420.0, 96.0),
      Feature.hole(Lane.Middle, 560.0),
      Feature.funbox(Lane.Back, 700.0),
      Feature.rail(Lane.Middle, 860.0, 120.0),
      Feature.skater(Lane.Back, 1000.0),
      Feature.quarterPipe(Lane.Middle, 1010.0),
      Feature.hole(Lane.Front, 1080.0),
      Feature.ledge(Lane.Front, 1250.0, 80.0),
      Feature.funbox(Lane.Middle, 1420.0, 72.0),
      // Two rails with a gap: L hangs over the gap.
      Feature.rail(Lane.Back, 1560.0, 64.0), Feature.rail(Lane.Back, 1660.0, 64.0),
      Feature.hole(Lane.Middle, 1800.0),
      Feature.skater(Lane.Middle, 1900.0),
      Feature.quarterPipe(Lane.Front, 1960.0),
      Feature.funbox(Lane.Front, 2100.0),
      Feature.rail(Lane.Middle, 2300.0, 140.0),
      Feature.hole(Lane.Back, 2350.0),
      Feature.skater(Lane.Front, 2500.0),
      Feature.funbox(Lane.Back, 2600.0, 72.0),
      Feature.hole(Lane.Middle, 2780.0), Feature.hole(Lane.Front, 2800.0),
    ],
    letters: [
      letter(4, Lane.Back, 1642.0, 30.0),
    ],
    gaps: [
      new Gap('BURNSIDE GAP', 500, Gap.Kind.Transfer(Lane.Back, 1560.0, 1660.0), 'RAIL TO RAIL'),
    ],
    goals: [
      new Goal('burnside.score', 'SCORE 4000', Goal.Kind.Score(4000)),
      new Goal('burnside.letters', 'FIND THE LETTER', Goal.Kind.Letters),
      new Goal('burnside.gap', 'BURNSIDE GAP', Goal.Kind.GapNamed('BURNSIDE GAP')),
      new Goal('burnside.manholes', '3 MANHOLES', Goal.Kind.Clears(FeatureStyle.Hole, 3)),
      new Goal('burnside.360', 'LAND A 360 FLIP', Goal.Kind.Land(Trick.ThreeSixtyFlip)),
    ],
  })),

  /** Shopping carts and broken-down cars; curbs and park benches to grind. */
  northPortland: lazy(() => new Level({
    id: 'northportland', name: 'NORTH PORTLAND', theme: Theme.NorthPortland, length: 3100.0,
    features: [
      Feature.curb(Lane.Back, 200.0, 200.0),
      Feature.cart(Lane.Middle, 330.0),
      Feature.bench(Lane.Back, 520.0),
      Feature.brokenCar(Lane.Front, 600.0),
      Feature.cart(Lane.Back, 760.0),
      Feature.bench(Lane.Back, 1000.0),
      Feature.cart(Lane.Middle, 1040.0),
      Feature.brokenCar(Lane.Middle, 1250.0),
      Feature.curb(Lane.Front, 1300.0, 220.0),
      Feature.bench(Lane.Back, 1480.0, 44.0),
      Feature.cart(Lane.Front, 1650.0),
      Feature.cart(Lane.Middle, 1700.0),
      Feature.brokenCar(Lane.Front, 1900.0),
      Feature.bench(Lane.Back, 2050.0),
      Feature.bench(Lane.Back, 2120.0),
      Feature.curb(Lane.Middle, 2300.0, 200.0),
      Feature.cart(Lane.Back, 2450.0),
      Feature.brokenCar(Lane.Middle, 2600.0),
      Feature.bench(Lane.Front, 2750.0),
      Feature.cart(Lane.Back, 2850.0),
      Feature.cart(Lane.Middle, 2880.0),
    ],
    letters: [
      letter(5, Lane.Back, 1500.0, 24.0),
    ],
    gaps: [
      new Gap('ST JOHNS GAP', 500, Gap.Kind.Transfer(Lane.Back, 2050.0, 2120.0), 'BENCH TO BENCH'),
    ],
    goals: [
      new Goal('north.score', 'SCORE 3000', Goal.Kind.Score(3000)),
      new Goal('north.letters', 'FIND THE LETTER', Goal.Kind.Letters),
      new Goal('north.gap', 'ST JOHNS GAP', Goal.Kind.GapNamed('ST JOHNS GAP')),
      new Goal('north.cart', 'FLIP A CART', Goal.Kind.Clear(FeatureStyle.Cart, 2.0)),
      new Goal('north.curb', 'GRIND A CURB', Goal.Kind.Grind(FeatureStyle.Curb, 1.5)),
    ],
  })),

  /** The esplanade along the river: runners, bikes, dogs, and open manholes. */
  southeastWaterfront: lazy(() => new Level({
    id: 'waterfront', name: 'SE WATERFRONT', theme: Theme.Waterfront, length: 3150.0,
    features: [
      Feature.handrail(Lane.Back, 220.0, 120.0),
      Feature.runner(Lane.Middle, 300.0),
      Feature.bench(Lane.Front, 520.0),
      Feature.hole(Lane.Back, 600.0),
      Feature.dog(Lane.Middle, 700.0),
      Feature.biker(Lane.Front, 760.0),
      Feature.handrail(Lane.Back, 900.0, 160.0),
      Feature.hole(Lane.Middle, 1150.0),
      Feature.runner(Lane.Back, 1200.0),
      Feature.bench(Lane.Middle, 1380.0),
      Feature.hole(Lane.Back, 1500.0),
      Feature.biker(Lane.Middle, 1550.0),
      Feature.handrail(Lane.Back, 1700.0, 200.0),
      Feature.dog(Lane.Front, 1900.0),
      Feature.hole(Lane.Front, 2050.0),
      Feature.runner(Lane.Middle, 2200.0),
      // The ESPLANADE GAP: the bench and the manhole right after it, in one held ollie.
      Feature.bench(Lane.Back, 2300.0),
      Feature.hole(Lane.Back, 2338.0),
      Feature.biker(Lane.Front, 2500.0),
      Feature.handrail(Lane.Back, 2600.0, 140.0),
      Feature.dog(Lane.Middle, 2800.0),
      Feature.hole(Lane.Middle, 2900.0),
    ],
    letters: [
      letter(6, Lane.Back, 1800.0, 30.0),
    ],
    gaps: [
      new Gap('ESPLANADE GAP', 400, Gap.Kind.Over(Lane.Back, 2300.0, 2338.0), 'BENCH+MANHOLE'),
    ],
    goals: [
      new Goal('waterfront.score', 'SCORE 4000', Goal.Kind.Score(4000)),
      new Goal('waterfront.letters', 'FIND THE LETTER', Goal.Kind.Letters),
      new Goal('waterfront.gap', 'ESPLANADE GAP', Goal.Kind.GapNamed('ESPLANADE GAP')),
      new Goal('waterfront.angie', 'OLLIE ANGIE', Goal.Kind.Clear(FeatureStyle.Dog)),
      new Goal('waterfront.rail', 'GRIND HANDRAIL', Goal.Kind.Grind(FeatureStyle.Handrail, 1.5)),
    ],
  })),

  /** Down the hill from the zoo, with Zoobombers on little bikes and the zoo train.
   *  You keep speeding up the whole way: the hardest spot. */
  zooBomb: lazy(() => new Level({
    id: 'zoobomb', name: 'ZOO BOMB', theme: Theme.ZooBomb, length: 3500.0,
    features: [
      Feature.curb(Lane.Back, 240.0, 200.0),
      Feature.miniBike(Lane.Front, 360.0, 45.0),
      Feature.penguin(Lane.Middle, 520.0),
      Feature.barrier(Lane.Back, 640.0),
      Feature.car(Lane.Front, 860.0),
      Feature.goat(Lane.Middle, 900.0),
      Feature.curb(Lane.Front, 1050.0, 240.0),
      Feature.zooTrain(Lane.Back, 1150.0),
      Feature.barrier(Lane.Middle, 1200.0),
      // In the front lane: in the back it rode through the SUNSET GAP just as you got there.
      Feature.miniBike(Lane.Front, 1300.0),
      Feature.penguin(Lane.Front, 1500.0),
      Feature.goat(Lane.Back, 1560.0),
      Feature.barrier(Lane.Back, 1750.0, 48.0),
      Feature.barrier(Lane.Back, 1830.0),
      Feature.car(Lane.Middle, 1900.0),
      Feature.curb(Lane.Back, 2050.0, 260.0),
      Feature.miniBike(Lane.Front, 2150.0),
      Feature.goat(Lane.Middle, 2400.0),
      Feature.barrier(Lane.Front, 2500.0),
      Feature.car(Lane.Middle, 2700.0),
      Feature.penguin(Lane.Back, 2800.0),
      Feature.zooTrain(Lane.Middle, 2950.0),
      Feature.cone(Lane.Back, 3000.0), Feature.cone(Lane.Front, 3020.0),
      Feature.barrier(Lane.Middle, 3160.0, 48.0),
      Feature.goat(Lane.Front, 3300.0),
    ],
    letters: [
      letter(7, Lane.Middle, 3190.0, 26.0),
    ],
    acceleration: 4.0, maxSpeed: 170.0,
    gaps: [
      new Gap('SUNSET GAP', 600, Gap.Kind.Transfer(Lane.Back, 1750.0, 1830.0), 'GRIND 2 BARRIERS'),
    ],
    goals: [
      new Goal('zoobomb.score', 'SCORE 5000', Goal.Kind.Score(5000)),
      new Goal('zoobomb.letters', 'FIND THE LETTER', Goal.Kind.Letters),
      new Goal('zoobomb.gap', 'SUNSET GAP', Goal.Kind.GapNamed('SUNSET GAP')),
      new Goal('zoobomb.car', 'FLIP A CAR', Goal.Kind.Clear(FeatureStyle.Car, 2.0)),
      new Goal('zoobomb.penguin', 'OLLIE A PENGUIN', Goal.Kind.Clear(FeatureStyle.Penguin)),
    ],
  })),
};
