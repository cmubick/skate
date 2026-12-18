//
//  ObstacleArt.ts
//
//  Everything on the street: things to grind, things in the way, manholes, the
//  city letters and the finish line. Moving things get two frames to walk,
//  pedal or waddle. Ported from android/.../art/ObstacleArt.kt (itself from
//  skate/UI/ObstacleArt.swift).
//

import { ColorChoice, Outfit, SkaterKind } from '../rules/Characters';
import { Feature, FeatureStyle } from '../rules/Level';
import { PixelFont } from '../rules/PixelFont';
import { SeededGenerator } from '../rules/SeededGenerator';
import { rounded } from '../rules/SwiftMath';
import { CharacterArt } from './CharacterArt';
import { PeopleArt, Person } from './PeopleArt';
import { Palette, PixelCanvas, PixelColor, PixelSprite, PixelText } from './PixelArt';

/** How a feature is drawn: one or two frames, and where the picture sits relative
 *  to the feature's spot on its lane (holes sink a little into the ground). */
export class FeatureLook {
  constructor(
    readonly frames: readonly PixelCanvas[],
    readonly offsetX = 0.0,
    readonly offsetY = 0.0,
  ) {}
}

/** A filled ellipse inside the given box. */
function ellipse(canvas: PixelCanvas, x: number, y: number, width: number, height: number, color: PixelColor): void {
  const a = width / 2;
  const b = height / 2;
  for (let row = 0; row < height; row++) {
    const dy = (row + 0.5 - b) / b;
    const half = a * Math.sqrt(1 - dy * dy);
    const left = rounded(a - half);
    const right = rounded(a + half);
    canvas.fill(x + left, y + row, Math.max(0, right - left), 1, color);
  }
}

export const FeatureArt = {
  look(feature: Feature, seed: number): FeatureLook {
    const width = Math.trunc(feature.length);
    const height = Math.trunc(feature.height);
    // `seed * 7919 + 17` is Int arithmetic in the Kotlin: it wraps at 32 bits.
    const generator = new SeededGenerator((Math.imul(seed, 7919) + 17) | 0);
    const one = (canvas: PixelCanvas, x = 0.0, y = 0.0) => new FeatureLook([canvas], x, y);
    const two = (x: number, make: (frame: number) => PixelCanvas) => new FeatureLook([make(0), make(1)], x, 0.0);

    switch (feature.style) {
      case FeatureStyle.Rail:
        return one(FeatureArt.rail(width, height, Palette.grey));
      case FeatureStyle.Handrail:
        return one(FeatureArt.rail(width, height, new PixelColor(0x2c7c5c)));
      case FeatureStyle.Ledge:
        return one(FeatureArt.ledge(width, height));
      case FeatureStyle.Bench:
        return one(FeatureArt.bench(width));
      case FeatureStyle.Curb:
        return one(FeatureArt.curb(width, height));
      case FeatureStyle.Fountain:
        return one(FeatureArt.fountain(width));
      case FeatureStyle.Tracks:
        return one(FeatureArt.tracks(width));
      case FeatureStyle.Funbox:
        return one(FeatureArt.funbox(width, height));
      case FeatureStyle.Barrier:
        return one(FeatureArt.barrier(width, height));
      case FeatureStyle.Cone:
        return one(FeatureArt.cone(width, height));
      case FeatureStyle.Planter:
        return one(FeatureArt.planter(width, height));
      case FeatureStyle.Pedestrian: {
        const person = Person.random(generator);
        return two(-4.0, (it) => PeopleArt.walker(person, it, true));
      }
      case FeatureStyle.Runner: {
        const person = Person.random(generator);
        return two(-3.0, (it) => PeopleArt.runner(person, it));
      }
      case FeatureStyle.Biker: {
        const person = Person.random(generator);
        return two(-1.0, (it) => PeopleArt.biker(person, it));
      }
      case FeatureStyle.Skater: {
        // In the same order as Swift evaluates its arguments.
        const kind = generator.bool() ? SkaterKind.Pat : SkaterKind.Sammy;
        const shirt = generator.element(ColorChoice.clothes)!;
        const pants = generator.element(ColorChoice.clothes)!;
        const hat = generator.bool() ? generator.element(ColorChoice.clothes)! : null;
        const board = generator.element(ColorChoice.clothes)!;
        return one(CharacterArt.standing(new Outfit(kind, shirt, pants, hat, board)), -4.0);
      }
      case FeatureStyle.Dog:
        return two(0.0, (it) => FeatureArt.dog(it));
      case FeatureStyle.Cart:
        return one(FeatureArt.cart());
      case FeatureStyle.BrokenCar:
        return one(FeatureArt.brokenCar());
      case FeatureStyle.Car: {
        const colors = [
          new PixelColor(0xd82800), new PixelColor(0x0058f8), new PixelColor(0xf0f0f0), new PixelColor(0x00a844), new PixelColor(0xf8b800),
        ];
        return one(FeatureArt.car(generator.element(colors)!));
      }
      case FeatureStyle.Train:
        return one(FeatureArt.train(width));
      case FeatureStyle.Penguin:
        return two(0.0, (it) => FeatureArt.penguin(it));
      case FeatureStyle.Goat:
        return two(0.0, (it) => FeatureArt.goat(it));
      case FeatureStyle.Hole:
        return one(FeatureArt.manhole(width), 0.0, -Math.trunc(FeatureArt.manholeHeight / 2));
      case FeatureStyle.QuarterPipe:
        return one(FeatureArt.quarterPipe(feature));
      case FeatureStyle.Bubbler:
        return one(FeatureArt.bubbler());
      case FeatureStyle.MillEnds:
        return one(FeatureArt.millEnds(), 0.0, -2.0);
      case FeatureStyle.ZooTrain:
        return two(0.0, (it) => FeatureArt.zooTrain(it));
      case FeatureStyle.MiniBike: {
        const person = Person.random(generator);
        return two(-1.0, (it) => PeopleArt.miniBiker(person, it));
      }
    }
    throw new Error(`no art for ${feature.style.name}`);
  },

  // Things to grind

  rail(width: number, height: number, post: PixelColor): PixelCanvas {
    const canvas = new PixelCanvas(width, height);
    let postX = 2;
    while (postX < width - 2) {
      canvas.fill(postX, 0, 2, height - 2, post);
      postX += 30;
    }
    canvas.fill(width - 4, 0, 2, height - 2, post);
    canvas.fill(0, height - 2, width, 1, Palette.steel);
    canvas.fill(0, height - 1, width, 1, Palette.white);
    return canvas;
  },

  ledge(width: number, height: number): PixelCanvas {
    const canvas = new PixelCanvas(width, height, Palette.grey);
    canvas.fill(0, height - 2, width, 2, Palette.lightGrey);
    canvas.fill(0, height - 1, width, 1, Palette.white);
    canvas.fill(0, 0, width, 1, Palette.darkGrey);
    canvas.fill(0, 0, 1, height, Palette.darkGrey);
    canvas.fill(width - 1, 0, 1, height, Palette.darkGrey);
    return canvas;
  },

  /** A park bench: you grind the seat; the backrest is just for looks. */
  bench(width: number): PixelCanvas {
    const canvas = new PixelCanvas(width, 17);
    const wood = new PixelColor(0x9c6430);
    const dark = new PixelColor(0x6c4420);
    const iron = new PixelColor(0x2c2c2c);
    for (const legX of [2, width - 4]) {
      canvas.fill(legX, 0, 2, 7, iron);
      canvas.fill(legX + 1, 9, 1, 8, iron);
    }
    canvas.fill(0, 7, width, 2, wood);
    canvas.fill(0, 7, width, 1, dark);
    canvas.fill(1, 12, width - 2, 2, wood);
    canvas.fill(1, 15, width - 2, 2, wood);
    return canvas;
  },

  curb(width: number, height: number): PixelCanvas {
    const canvas = new PixelCanvas(width, height, new PixelColor(0xc0c0c0));
    canvas.fill(0, height - 1, width, 1, Palette.white);
    canvas.fill(0, 0, width, 1, Palette.grey);
    for (let x = 0; x < width; x += 24) canvas.fill(x, 0, 1, height, Palette.grey);
    return canvas;
  },

  /** Skidmore Fountain: a stone basin to grind, with the fountain rising in the middle. */
  fountain(width: number): PixelCanvas {
    const canvas = new PixelCanvas(width, 32);
    const stone = new PixelColor(0xb8a888);
    const light = new PixelColor(0xd8ccac);
    const dark = new PixelColor(0x8c7c60);
    const bronze = new PixelColor(0x5c4c2c);
    const water = new PixelColor(0x88c8f8);
    const mid = Math.trunc(width / 2);
    // The column, bowl and figures, behind the basin's rim.
    canvas.fill(mid - 3, 12, 6, 9, stone);
    canvas.fill(mid - 8, 20, 16, 2, light);
    canvas.fill(mid - 6, 19, 12, 1, dark);
    canvas.fill(mid - 2, 22, 4, 7, bronze);
    canvas.fill(mid - 1, 29, 2, 3, bronze);
    // Water spilling from the bowl.
    for (let step = 0; step < 8; step++) {
      canvas.set(mid - 9 - Math.trunc(step / 3), 19 - step, water);
      canvas.set(mid + 8 + Math.trunc(step / 3), 19 - step, water);
    }
    // The basin.
    canvas.fill(0, 0, width, 12, stone);
    canvas.fill(0, 10, width, 2, light);
    canvas.fill(0, 0, width, 1, dark);
    for (let x = 6; x < width - 4; x += 12) canvas.fill(x, 2, 1, 7, dark);
    return canvas;
  },

  /** Light rail tracks: ties and two steel rails, low enough to roll over. */
  tracks(width: number): PixelCanvas {
    const canvas = new PixelCanvas(width, 3);
    for (let x = 0; x < width; x += 6) canvas.fill(x, 0, 3, 1, new PixelColor(0x5c3c1c));
    canvas.fill(0, 1, width, 1, Palette.grey);
    canvas.fill(0, 2, width, 1, new PixelColor(0xd8d8e0));
    return canvas;
  },

  /** A box with a ramp at each end and metal coping on top. */
  funbox(width: number, height: number): PixelCanvas {
    const canvas = new PixelCanvas(width, height);
    const face = new PixelColor(0x8c8c94);
    const ramp = new PixelColor(0xa4a4ac);
    const rampLength = 8;
    for (let x = 0; x < width; x++) {
      const fromEdge = Math.min(x, width - 1 - x);
      const h = fromEdge < rampLength ? Math.max(1, Math.trunc(((fromEdge + 1) * height) / rampLength)) : height;
      canvas.fill(x, 0, 1, h, fromEdge < rampLength ? ramp : face);
    }
    canvas.fill(rampLength, height - 1, width - rampLength * 2, 1, Palette.white);
    canvas.fill(rampLength, height - 2, width - rampLength * 2, 1, Palette.steel);
    return canvas;
  },

  /** A concrete construction barrier with warning stripes. */
  barrier(width: number, height: number): PixelCanvas {
    const canvas = new PixelCanvas(width, height);
    const concrete = new PixelColor(0xb8b8b8);
    canvas.fill(0, 0, width, 4, concrete);
    canvas.fill(2, 4, width - 4, height - 4, concrete);
    canvas.fill(2, height - 1, width - 4, 1, Palette.white);
    for (let x = 2; x < width - 2; x++) {
      for (let y = 5; y < height - 2; y++) if ((x + y) % 8 < 4) canvas.set(x, y, Palette.orange);
    }
    canvas.fill(0, 0, width, 1, Palette.grey);
    return canvas;
  },

  // Things in the way

  cone(width: number, height: number): PixelCanvas {
    const canvas = new PixelCanvas(width, height);
    canvas.fill(0, 0, width, 1, Palette.darkGrey);
    for (let y = 1; y < height; y++) {
      const half = Math.max(0, Math.trunc((width / 2) * (1 - (y - 1) / height)));
      const color = y === Math.trunc(height / 2) || y === Math.trunc(height / 2) + 1 ? Palette.white : Palette.orange;
      canvas.fill(Math.trunc(width / 2) - half, y, half * 2 + 1, 1, color);
    }
    return canvas;
  },

  planter(width: number, height: number): PixelCanvas {
    const canvas = new PixelCanvas(width, height);
    const boxHeight = Math.trunc((height * 2) / 3);
    canvas.fill(0, 0, width, boxHeight, Palette.brick);
    canvas.fill(0, boxHeight - 1, width, 1, Palette.lightGrey);
    canvas.fill(0, 0, width, 1, Palette.brickDark);
    const generator = new SeededGenerator((Math.imul(width, 31) + height) | 0);
    for (let x = 0; x < width; x++) {
      const top = boxHeight + generator.int(1, height - boxHeight);
      canvas.fill(x, boxHeight, 1, top - boxHeight, Palette.green);
      canvas.set(x, top - 1, x % 3 === 0 ? Palette.darkGreen : Palette.green);
    }
    return canvas;
  },

  /** Angie on a walk, coming toward you. */
  dog(frame: number): PixelCanvas {
    return CharacterArt.walkingDog(frame).canvas(true);
  },

  cart(): PixelCanvas {
    const canvas = new PixelCanvas(16, 13);
    const wire = new PixelColor(0xa8a8b4);
    canvas.fill(3, 5, 13, 1, wire);
    canvas.fill(2, 12, 14, 1, wire);
    for (let x = 3; x < 16; x += 2) canvas.fill(x, 5, 1, 7, wire);
    for (let y = 7; y < 12; y += 2) canvas.fill(3, y, 13, 1, wire);
    canvas.fill(0, 12, 3, 1, Palette.red);
    canvas.fill(3, 3, 12, 1, Palette.grey);
    canvas.fill(3, 0, 2, 2, Palette.black);
    canvas.fill(13, 0, 2, 2, Palette.black);
    canvas.fill(4, 2, 1, 1, Palette.grey);
    canvas.fill(14, 2, 1, 1, Palette.grey);
    return canvas;
  },

  /** A car up on the curb with a flat tire, a smashed window and rust. */
  brokenCar(): PixelCanvas {
    const canvas = new PixelCanvas(40, 17);
    const body = new PixelColor(0x8c6c4c);
    const rust = new PixelColor(0x7c3c1c);
    canvas.fill(0, 3, 40, 7, body);
    canvas.fill(8, 10, 22, 6, body);
    canvas.fill(10, 11, 8, 4, Palette.darkGrey);
    canvas.fill(20, 11, 8, 4, Palette.darkGrey);
    for (const [x, y] of [
      [21, 14], [22, 13], [23, 12], [24, 13], [25, 11],
    ] as const) canvas.set(x, y, Palette.white);
    for (const [x, y] of [
      [3, 5], [4, 6], [15, 4], [33, 7], [34, 6], [27, 5], [6, 8],
    ] as const) canvas.fill(x, y, 2, 1, rust);
    canvas.fill(4, 0, 8, 2, Palette.black);
    canvas.fill(28, 0, 7, 4, Palette.black);
    canvas.fill(30, 1, 3, 2, Palette.grey);
    canvas.fill(0, 9, 40, 1, body.darker());
    return canvas;
  },

  /** A car driving toward you. */
  car(body: PixelColor): PixelCanvas {
    const canvas = new PixelCanvas(40, 17);
    canvas.fill(0, 3, 40, 7, body);
    canvas.fill(9, 10, 22, 6, body);
    canvas.fill(11, 11, 8, 4, new PixelColor(0xa4e4fc));
    canvas.fill(21, 11, 8, 4, new PixelColor(0xa4e4fc));
    canvas.fill(0, 6, 2, 2, Palette.window);
    canvas.fill(38, 6, 2, 2, Palette.red);
    canvas.fill(0, 9, 40, 1, body.darker());
    for (const wheelX of [5, 28]) {
      canvas.fill(wheelX, 0, 7, 4, Palette.black);
      canvas.fill(wheelX + 2, 1, 3, 2, Palette.grey);
    }
    return canvas;
  },

  /** A light rail train coming down the tracks. */
  train(width: number): PixelCanvas {
    const canvas = new PixelCanvas(width, 46);
    const shell = new PixelColor(0xe4e4ec);
    const roof = new PixelColor(0xa8a8b4);
    const band = new PixelColor(0x1c58b8);
    canvas.fill(0, 4, width, 32, shell);
    canvas.fill(0, 36, width, 3, roof);
    canvas.fill(0, 12, width, 4, band);
    canvas.fill(0, 16, width, 1, Palette.yellow);
    // The cab's sloped nose at the front (left), and its headlight.
    for (let y = 26; y < 39; y++) canvas.erase(0, y, Math.trunc((y - 26) / 2), 1);
    canvas.fill(1, 7, 3, 3, Palette.window);
    canvas.fill(6, 20, 10, 10, Palette.darkGrey);
    // Windows and doors along the side.
    for (let x = 22; x < width - 10; x += 14) {
      canvas.fill(x, 20, 10, 10, Palette.black);
      canvas.fill(x + 1, 27, 3, 2, new PixelColor(0x88b8f8));
    }
    for (let x = 50; x < width - 20; x += 56) {
      canvas.fill(x, 4, 8, 26, Palette.grey);
      canvas.fill(x + 4, 4, 1, 26, Palette.darkGrey);
    }
    // Bogies and wheels.
    for (const x of [16, width - 40]) canvas.fill(x, 0, 24, 4, Palette.darkGrey);
    // The pantograph up to the wires.
    const pantographX = Math.trunc(width / 2);
    for (let step = 0; step < 6; step++) {
      canvas.set(pantographX + step, 39 + step, Palette.black);
      canvas.set(pantographX + 11 - step, 39 + step, Palette.black);
    }
    canvas.fill(pantographX - 2, 45, 16, 1, Palette.black);
    return canvas;
  },

  penguin(frame: number): PixelCanvas {
    const rows = [
      '..nnnn..',
      '.nnnnnn.',
      '.nwnnnn.',
      'ynnnnnn.',
      '.wwnnnn.',
      'wwwwnnnn',
      'wwwwnnnn',
      'wwwwnnn.',
      '.wwwnnn.',
      '.wwwnn..',
      frame === 0 ? '.yy..yy.' : '..yy.yy.',
    ];
    return new PixelSprite(
      rows,
      new Map([
        ['n', Palette.black],
        ['w', Palette.white],
        ['y', Palette.orange],
      ]),
    ).canvas();
  },

  goat(frame: number): PixelCanvas {
    const rows = [
      '.kk.............',
      'kk.k............',
      '.wwww...........',
      'ewwww...........',
      '.wwwwwwwwwwwwww.',
      '..kwwwwwwwwwwwwk',
      '...wwwwwwwwwwww.',
      '...wwwwwwwwwwww.',
      '....wwwwwwwwww..',
      ...(frame === 0
        ? [
            '....w.w....w.w..',
            '....w.w....w.w..',
            '...w...w..w...w.',
            '...k...k..k...k.',
          ]
        : [
            '....w.w....w.w..',
            '....w.w....w.w..',
            '....w.w....w.w..',
            '....k.k....k.k..',
          ]),
    ];
    return new PixelSprite(
      rows,
      new Map([
        ['w', new PixelColor(0xe8e0d0)],
        ['k', new PixelColor(0x6c5c44)],
        ['e', Palette.black],
      ]),
    ).canvas();
  },

  /** An open manhole: an iron rim round a dark shaft with a ladder rung, and the cover
   *  slid off to the side. The opening is the hole you fall in; the cover is just lying there. */
  manhole(width: number): PixelCanvas {
    // Seen at an angle, so a flat oval; the cover is the same disc, lying just behind.
    const height = FeatureArt.manholeHeight;
    const coverX = width - 2;
    const canvas = new PixelCanvas(coverX + width, height + 2);
    const iron = new PixelColor(0x5c5c64);
    const ironDark = new PixelColor(0x3c3c44);
    const ironLight = new PixelColor(0x8c8c94);
    ellipse(canvas, coverX, 2, width, height, ironDark);
    ellipse(canvas, coverX + 1, 3, width - 2, height - 2, iron);
    for (let gx = coverX + 3; gx < coverX + width - 3; gx += 2) canvas.set(gx, 3 + (Math.trunc(gx / 2) % 2), ironLight);
    // The opening: dark rim, a lighter iron ring, the shaft and a ladder rung.
    ellipse(canvas, 0, 0, width, height, ironDark);
    ellipse(canvas, 1, 1, width - 2, height - 1, ironLight);
    ellipse(canvas, 2, 1, width - 4, height - 2, new PixelColor(0x0c0c0c));
    canvas.fill(Math.trunc(width / 2) - 2, Math.trunc(height / 2), 4, 1, Palette.grey);
    return canvas;
  },

  /** How tall a manhole's oval is, in game pixels. */
  manholeHeight: 5,

  /** A concrete quarter pipe facing you, curving up to steel coping at the lip. */
  quarterPipe(feature: Feature): PixelCanvas {
    const width = Math.trunc(feature.length);
    const canvas = new PixelCanvas(width + 3, Math.trunc(feature.height) + 2);
    const concrete = new PixelColor(0x9c9ca4);
    const shade = new PixelColor(0x7c7c84);
    const face = new PixelColor(0xb4b4bc);
    for (let column = 0; column < width; column++) {
      const h = Math.trunc(feature.rampHeight(column + 0.5, 0.0));
      canvas.fill(column, 0, 1, h + 1, concrete);
      // A light riding surface, with a shadow just under it.
      canvas.set(column, h, face);
      if (h > 1) canvas.set(column, h - 1, shade);
    }
    // The deck behind the lip, and the coping on it.
    canvas.fill(width, 0, 3, Math.trunc(feature.height) + 1, shade);
    canvas.fill(width - 2, Math.trunc(feature.height) + 1, 5, 1, Palette.steel);
    return canvas;
  },

  /** A Benson Bubbler: a bronze column with four bowls, water bubbling up from each. */
  bubbler(): PixelCanvas {
    const canvas = new PixelCanvas(10, 12);
    const bronze = new PixelColor(0x8c6c34);
    const light = new PixelColor(0xb8944c);
    const water = new PixelColor(0x9cd0f8);
    canvas.fill(2, 0, 6, 2, bronze);
    canvas.fill(4, 2, 2, 6, bronze);
    canvas.fill(3, 4, 1, 2, light);
    canvas.fill(0, 8, 10, 2, bronze);
    canvas.fill(0, 9, 10, 1, light);
    for (const bowl of [1, 4, 8]) canvas.set(bowl, 10, water);
    canvas.set(4, 11, water);
    canvas.set(8, 11, water);
    return canvas;
  },

  /** Mill Ends Park: a ring of curb the size of a dinner plate, a tiny tree, a tiny sign. */
  millEnds(): PixelCanvas {
    const canvas = new PixelCanvas(10, 9);
    ellipse(canvas, 0, 0, 10, 4, new PixelColor(0xa8a8a0));
    ellipse(canvas, 1, 1, 8, 2, new PixelColor(0x4c7c2c));
    canvas.fill(4, 2, 1, 3, Palette.brown);
    canvas.fill(3, 5, 3, 3, Palette.green);
    canvas.set(4, 8, Palette.darkGreen);
    canvas.fill(7, 2, 1, 3, Palette.darkGrey);
    canvas.fill(7, 5, 2, 1, Palette.white);
    return canvas;
  },

  /** The zoo train: a little green steam engine pulling open cars full of kids. */
  zooTrain(frame: number): PixelCanvas {
    const canvas = new PixelCanvas(56, 18);
    const green = new PixelColor(0x2c7c3c);
    const red = new PixelColor(0xc82818);
    const gold = new PixelColor(0xe8b830);
    const wheel = Palette.black;
    // The engine, at the front (left, coming toward you).
    canvas.fill(2, 4, 12, 6, green);
    canvas.fill(2, 6, 12, 1, gold);
    canvas.fill(12, 4, 6, 11, green);
    canvas.fill(13, 10, 4, 3, new PixelColor(0x88b8f8));
    canvas.fill(11, 15, 8, 1, red);
    canvas.fill(4, 10, 2, 4, Palette.black);
    canvas.fill(3, 14, 4, 1, Palette.black);
    canvas.fill(0, 2, 3, 2, red);
    canvas.set(0, 4, red);
    // A puff of smoke that drifts with the frames.
    canvas.fill(3 + frame, 15, 3, 2, Palette.lightGrey);
    // Two open cars.
    for (let car = 0; car < 2; car++) {
      const cx = 20 + car * 18;
      canvas.fill(cx, 4, 16, 5, red);
      canvas.fill(cx, 8, 16, 1, gold);
      [cx + 2, cx + 7, cx + 12].forEach((kid, index) => {
        const colors = [Palette.skin, new PixelColor(0x9c5c34), new PixelColor(0xf0c098)];
        canvas.fill(kid, 9, 2, 2, colors[(index + car) % 3]!);
        canvas.fill(kid, 11, 2, 1, [Palette.hair, Palette.yellow, new PixelColor(0x1c1008)][(index + car + frame) % 3]!);
      });
      canvas.fill(cx - 2, 4, 2, 1, Palette.darkGrey);
    }
    for (const wx of [4, 9, 14, 22, 31, 40, 49]) {
      canvas.fill(wx, 0, 3, 3, wheel);
      canvas.set(wx + 1, 1, frame === 0 ? Palette.grey : wheel);
    }
    return canvas;
  },

  finishLine(height: number): PixelCanvas {
    const canvas = new PixelCanvas(6, height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < 6; x++) {
        canvas.set(x, y, (Math.trunc(x / 3) + Math.trunc(y / 3)) % 2 === 0 ? Palette.white : Palette.black);
      }
    }
    return canvas;
  },
};

export const LetterArt = {
  /** A round gold token with the letter on it. Letters already found are faded. */
  token(letter: string, found: boolean): PixelCanvas {
    const canvas = new PixelCanvas(11, 11);
    const fill = found ? new PixelColor(0xfcfcfc, 110) : Palette.yellow;
    const rim = found ? new PixelColor(0x7c7c7c, 110) : Palette.gold;
    const insets = [3, 1, 1, 0, 0, 0, 0, 0, 1, 1, 3];
    for (let y = 0; y < 11; y++) {
      const inset = insets[y]!;
      canvas.fill(inset, y, 11 - inset * 2, 1, rim);
      if (y >= 1 && y <= 9) canvas.fill(inset + 1, y, 9 - inset * 2, 1, fill);
    }
    PixelText.draw(
      letter, canvas, Math.trunc((11 - PixelFont.width(letter)) / 2), 2,
      found ? new PixelColor(0x545454, 140) : Palette.black,
    );
    return canvas;
  },
};
