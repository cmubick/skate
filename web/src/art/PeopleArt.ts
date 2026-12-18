//
//  PeopleArt.ts
//
//  Everyone else on the street: walkers, joggers and people on bikes. They're
//  drawn in the same blocky style and at the same size as the skaters (the same
//  heads, the same 18-pixel-wide templates), just a couple of pixels taller,
//  so a grown-up's head lines up with a kid's on a board. Ported from
//  android/.../art/PeopleArt.kt (itself from skate/UI/PeopleArt.swift).
//
//  Template letters are the skaters' (see CharacterArt), and face right.
//

import { SeededGenerator } from '../rules/SeededGenerator';
import { rounded, strideDoubles } from '../rules/SwiftMath';
import { CharacterArt } from './CharacterArt';
import { Palette, PixelCanvas, PixelColor, PixelSprite } from './PixelArt';

/** Colors and hair for a passer-by. */
export class Person {
  constructor(
    readonly skin: PixelColor,
    readonly hair: PixelColor,
    readonly shirt: PixelColor,
    readonly pants: PixelColor,
    readonly shoes: PixelColor,
    readonly hat: PixelColor | undefined,
    readonly longHair: boolean,
  ) {}

  copy(changes: Partial<Pick<Person, 'skin' | 'hair' | 'shirt' | 'pants' | 'shoes' | 'hat' | 'longHair'>>): Person {
    return new Person(
      changes.skin ?? this.skin,
      changes.hair ?? this.hair,
      changes.shirt ?? this.shirt,
      changes.pants ?? this.pants,
      changes.shoes ?? this.shoes,
      'hat' in changes ? changes.hat : this.hat,
      changes.longHair ?? this.longHair,
    );
  }

  get colors(): Map<string, PixelColor> {
    const colors = new Map<string, PixelColor>([
      ['s', this.skin],
      ['h', this.hair],
      ['o', this.skin.darker(0.5)],
      ['e', Palette.black],
      ['t', this.shirt],
      ['l', this.shirt],
      ['p', this.pants],
      ['q', this.pants.darker()],
      ['n', this.shoes],
      ['w', Palette.white],
    ]);
    if (this.hat !== undefined) {
      colors.set('c', this.hat);
      colors.set('k', this.hat.darker());
    } else {
      colors.set('c', this.hair);
    }
    return colors;
  }

  get head(): readonly string[] {
    return this.longHair ? CharacterArt.sammyHead : CharacterArt.patHead;
  }

  static random(generator: SeededGenerator): Person {
    const skins = [Palette.skin, new PixelColor(0x9c5c34), new PixelColor(0xf0c098), new PixelColor(0x6c3c1c)];
    const hairs = [Palette.hair, new PixelColor(0x1c1008), new PixelColor(0xd8a838), new PixelColor(0x8c8c8c), new PixelColor(0xa83c14)];
    const shirts = [
      new PixelColor(0xd82800), new PixelColor(0x0058f8), new PixelColor(0x00a844), new PixelColor(0xf8b800),
      new PixelColor(0x8c38c8), new PixelColor(0xf0f0f0), new PixelColor(0x00a8a8),
    ];
    const pants = [new PixelColor(0x24489c), new PixelColor(0x2c2c2c), new PixelColor(0xc8a870), new PixelColor(0x5c5c5c)];
    const hats = [new PixelColor(0xd82800), new PixelColor(0x0058f8), new PixelColor(0x2c2c2c), new PixelColor(0x00a844)];
    // In the same order as Swift evaluates its arguments.
    const skin = generator.element(skins)!;
    const hair = generator.element(hairs)!;
    const shirt = generator.element(shirts)!;
    const trousers = generator.element(pants)!;
    const hat = generator.intUntil(0, 3) === 0 ? generator.element(hats)! : undefined;
    const longHair = generator.bool();
    return new Person(skin, hair, shirt, trousers, Palette.black, hat, longHair);
  }
}

type Point = readonly [number, number];

function line(canvas: PixelCanvas, from: Point, to: Point, color: PixelColor): void {
  const steps = Math.max(Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1])), 1);
  for (let step = 0; step <= steps; step++) {
    const t = step / steps;
    canvas.set(from[0] + rounded((to[0] - from[0]) * t), from[1] + rounded((to[1] - from[1]) * t), color);
  }
}

// Bodies (12 rows standing, 10 on a bike), all 18 wide

const walkStride: readonly string[] = [
  '.....tttttttt.....',
  '...tttttttttttt...',
  '..s.tttttttttt.s..',
  '..s.tttttttttt.s..',
  '.....tttttttt.....',
  '.....pppppppp.....',
  '....pppppppppp....',
  '....pppp..pppp....',
  '...pppp....pppp...',
  '..pppp......pppp..',
  '..nnnn......nnnn..',
  '..wwww......wwww..',
];

const walkPassing: readonly string[] = [
  '.....tttttttt.....',
  '...tttttttttttt...',
  '...stttttttttts...',
  '...stttttttttts...',
  '.....tttttttt.....',
  '.....pppppppp.....',
  '.....ppppqppp.....',
  '......pppppp......',
  '......ppqppp......',
  '......pppppp......',
  '.....nnnnnnnn.....',
  '.....wwwwwwww.....',
];

const runStride: readonly string[] = [
  '.....tttttttt.....',
  '..stttttttttttt...',
  '..s.tttttttttt.ss.',
  '....tttttttttt..s.',
  '.....tttttttt.....',
  '.....pppppppp.....',
  '....pppppppppp....',
  '....sss....sss....',
  '...sss......sss...',
  '..sss........sss..',
  '.nnnn.........nnnn',
  '.wwww.........wwww',
];

const runPassing: readonly string[] = [
  '.....tttttttt.....',
  '...tttttttttttss..',
  '..sstttttttttt.s..',
  '..s.tttttttttt....',
  '.....tttttttt.....',
  '.....pppppppp.....',
  '.....pppppppp.....',
  '......sss.sss.....',
  '......sss.sss.....',
  '.....sss...sss....',
  '....nnnn...nnnn...',
  '....wwww...wwww...',
];

/** Near foot forward, far foot back (the far leg is in shadow). */
const pedalDown: readonly string[] = [
  '.....tttttttt.....',
  '...tttttttttttss..',
  '....tttttttttt..s.',
  '.....tttttttt.....',
  '.....pppppppppp...',
  '..........qq.pp...',
  '.........qq..pp...',
  '.........qq..pp...',
  '........nnn..nnn..',
  '..................',
];

/** Near foot up, far foot down. */
const pedalUp: readonly string[] = [
  '.....tttttttt.....',
  '...tttttttttttss..',
  '....tttttttttt..s.',
  '.....tttttttt.....',
  '.....ppppppppppp..',
  '..........qq.pp...',
  '..........qnnn....',
  '...........qq.....',
  '...........qq.....',
  '..........nnn.....',
];

export const PeopleArt = {
  /** Someone walking, two frames of their stride. Head plus body: 21 pixels tall. */
  walker(person: Person, frame: number, facingLeft: boolean): PixelCanvas {
    const body = frame === 0 ? walkStride : walkPassing;
    return new PixelSprite([...person.head, ...body], person.colors).canvas(facingLeft);
  },

  /** A jogger in shorts, arms pumping, going your way. */
  runner(person: Person, frame: number): PixelCanvas {
    const runner = person.copy({ shoes: new PixelColor(0xf0f0f0) });
    const body = frame === 0 ? runStride : runPassing;
    // Shorts: the legs below the hem are skin.
    const colors = runner.colors;
    colors.set('w', new PixelColor(0x8c8c8c));
    return new PixelSprite([...person.head, ...body], colors).canvas();
  },

  /** Someone on a bike, going your way. 24 x 22: the bike, then a rider the size of a skater. */
  bikeWidth: 24,
  bikeHeight: 22,

  biker(person: Person, frame: number): PixelCanvas {
    const canvas = new PixelCanvas(PeopleArt.bikeWidth, PeopleArt.bikeHeight);
    const tire = Palette.black;
    const frameColor = new PixelColor(0xd82800);
    const metal = Palette.darkGrey;
    // Wheels.
    for (const [cx, cy] of [
      [4, 4],
      [19, 4],
    ] as const) {
      for (const angle of strideDoubles(0.0, 2 * Math.PI, 0.15)) {
        canvas.set(cx + rounded(4 * Math.cos(angle)), cy + rounded(4 * Math.sin(angle)), tire);
      }
      canvas.set(cx, cy, Palette.grey);
    }
    // Frame: rear axle, crank, seat, handlebars, front axle.
    const rear: Point = [4, 4];
    const crank: Point = [12, 4];
    const seat: Point = [8, 7];
    const head: Point = [17, 9];
    const front: Point = [19, 4];
    line(canvas, rear, crank, frameColor);
    line(canvas, rear, seat, frameColor);
    line(canvas, seat, crank, frameColor);
    line(canvas, seat, head, frameColor);
    line(canvas, head, crank, frameColor);
    line(canvas, head, front, frameColor);
    canvas.fill(17, 10, 3, 1, metal);
    canvas.fill(6, 7, 4, 1, metal);
    // The rider, sitting on the seat with their hands on the bars.
    canvas.draw(new PixelSprite([...person.head, ...(frame === 0 ? pedalDown : pedalUp)], person.colors), 1, 3);
    return canvas;
  },

  /** A Zoobomber: a grown-up hunched over a little kids' bike, knees up by the handlebars. */
  miniBiker(person: Person, frame: number): PixelCanvas {
    const canvas = new PixelCanvas(20, 21);
    const tire = Palette.black;
    const frameColor = new PixelColor(0xf878b8);
    for (const [cx, cy] of [
      [4, 3],
      [15, 3],
    ] as const) {
      for (const angle of strideDoubles(0.0, 2 * Math.PI, 0.3)) {
        canvas.set(cx + rounded(3 * Math.cos(angle)), cy + rounded(3 * Math.sin(angle)), tire);
      }
    }
    line(canvas, [4, 3], [10, 3], frameColor);
    line(canvas, [4, 3], [7, 7], frameColor);
    line(canvas, [7, 7], [14, 6], frameColor);
    line(canvas, [10, 3], [14, 6], frameColor);
    line(canvas, [14, 6], [15, 3], frameColor);
    line(canvas, [14, 6], [14, 9], Palette.darkGrey);
    canvas.fill(13, 9, 3, 1, Palette.darkGrey);
    canvas.fill(6, 7, 3, 1, Palette.darkGrey);
    // The rider: knees high, leaning over the bars.
    const body =
      frame === 0
        ? [
            '.....tttttttt.....',
            '...tttttttttttss..',
            '.....tttttttt..s..',
            '.....pppppppppp...',
            '......ppppppppp...',
            '...........nnn....',
          ]
        : [
            '.....tttttttt.....',
            '...tttttttttttss..',
            '.....tttttttt..s..',
            '.....ppppppppp....',
            '......pppppppqq...',
            '..........nnnq....',
          ];
    canvas.draw(new PixelSprite([...person.head, ...body], person.colors), 1, 6);
    return canvas;
  },

  /** Every template, for checking they're all the same width. */
  get allTemplates(): readonly (readonly string[])[] {
    return [walkStride, walkPassing, runStride, runPassing, pedalDown, pedalUp];
  },
};
