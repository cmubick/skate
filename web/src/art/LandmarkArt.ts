//
//  LandmarkArt.ts
//
//  Portland landmarks for the backdrops, and the city's own street furniture:
//  Portlandia, Pioneer Courthouse Square, the Chinatown gate, Saturday Market,
//  the Burnside Bridge, Paul Bunyan, Cathedral Park, Tilikum Crossing, the
//  Hawthorne Bridge, OMSI and the Blueback, Pittock Mansion, Mount Hood and
//  Mount St. Helens. Each draws into a backdrop strip at an x and says how wide it was.
//  Ported from android/.../art/LandmarkArt.kt (itself from skate/UI/LandmarkArt.swift).
//

import { SeededGenerator } from '../rules/SeededGenerator';
import { rounded } from '../rules/SwiftMath';
import { Palette, PixelCanvas, PixelColor, PixelSprite } from './PixelArt';

type Point = readonly [number, number];

export const Landmarks = {
  // Helpers

  line(canvas: PixelCanvas, from: Point, to: Point, color: PixelColor): void {
    const steps = Math.max(Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1])), 1);
    for (let step = 0; step <= steps; step++) {
      const t = step / steps;
      canvas.set(from[0] + rounded((to[0] - from[0]) * t), from[1] + rounded((to[1] - from[1]) * t), color);
    }
  },

  /** A mountain: slopes from `left` to `right`, its peak `height` up, snow on the top part. */
  mountain(
    canvas: PixelCanvas, left: number, right: number, height: number, rock: PixelColor,
    options: { snowLine: number; flatTop?: number; seed: number },
  ): void {
    const { snowLine, flatTop = 0, seed } = options;
    const generator = new SeededGenerator(seed);
    const middle = (left + right) / 2;
    const half = (right - left) / 2;
    for (let x = left; x < right; x++) {
      const along = 1 - Math.abs(x - middle) / half;
      let top = rounded(Math.pow(along, 1.4) * height);
      // A blown-out top: cut the peak off, with a dip in the middle.
      if (flatTop > 0 && top > height - flatTop) {
        top = height - flatTop + (Math.abs(x - middle) < flatTop ? -1 : 0);
      }
      if (top <= 0) continue;
      canvas.fill(x, 0, 1, top, rock);
      const snowFrom = Math.trunc(height * snowLine) + generator.int(-2, 2);
      if (top > snowFrom) canvas.fill(x, snowFrom, 1, top - snowFrom, Palette.white);
      // Gullies of rock streaking down through the snow.
      if (x % 5 === 0 && top > snowFrom + 2) canvas.fill(x, snowFrom, 1, Math.trunc((top - snowFrom) / 2), rock.darker(0.85));
    }
  },

  // Downtown

  /** Pioneer Courthouse Square: brick steps, the "you are here" signpost, and the old
   *  courthouse with its cupola behind. Returns its width. */
  pioneerSquare(canvas: PixelCanvas, x: number): number {
    const w = 96;
    const cream = new PixelColor(0xe8dcc0);
    const trim = new PixelColor(0xb8ac90);
    const brick = new PixelColor(0xa84c34);
    // The courthouse.
    const courtX = x + 30;
    canvas.fill(courtX, 0, 54, 24, cream);
    canvas.fill(courtX, 22, 54, 2, trim);
    for (let wx = courtX + 3; wx < courtX + 52; wx += 5) {
      canvas.fill(wx, 12, 2, 6, Palette.black);
      canvas.fill(wx, 3, 2, 6, Palette.black);
    }
    canvas.fill(courtX + 21, 24, 12, 4, cream);
    canvas.fill(courtX + 23, 28, 8, 3, new PixelColor(0xd0d0d0));
    canvas.fill(courtX + 25, 31, 4, 2, new PixelColor(0xd0d0d0));
    canvas.fill(courtX + 26, 33, 2, 3, Palette.grey);
    // The brick plaza and its steps.
    canvas.fill(x, 0, w, 2, brick);
    for (let step = 0; step < 5; step++) {
      canvas.fill(x, step * 2, 34 - step * 6, 2, brick);
      canvas.fill(x, step * 2 + 1, 34 - step * 6, 1, brick.darker(0.8));
    }
    // The signpost, arrows pointing off to sister cities and faraway places.
    const postX = x + 20;
    canvas.fill(postX, 0, 1, 24, Palette.darkGrey);
    [9, 12, 15, 18, 21].forEach((y, index) => {
      const color = index % 2 === 0 ? Palette.white : new PixelColor(0xf8d878);
      if (index % 2 === 0) {
        canvas.fill(postX + 1, y, 6, 2, color);
        canvas.set(postX + 7, y, color);
      } else {
        canvas.fill(postX - 6, y, 6, 2, color);
        canvas.set(postX - 7, y + 1, color);
      }
    });
    return w;
  },

  /** The Portland Building: cream walls with little square windows, giant maroon
   *  keystones, a teal base, and Portlandia kneeling over the door with her trident. */
  portlandBuilding(canvas: PixelCanvas, x: number): number {
    const w = 64;
    const h = 40;
    const cream = new PixelColor(0xe8dcc0);
    const teal = new PixelColor(0x3c8c84);
    const maroon = new PixelColor(0x8c3c2c);
    const glass = new PixelColor(0x2c3c5c);
    canvas.fill(x, 0, w, h, cream);
    for (let wy = 10; wy < h - 3; wy += 4) {
      for (let wx = x + 2; wx < x + w - 2; wx += 4) canvas.fill(wx, wy, 2, 2, glass);
    }
    // The big dark window band down the middle, between maroon pilasters, under keystones.
    const middle = x + 36;
    canvas.fill(middle - 8, 8, 16, 26, glass);
    canvas.fill(middle - 12, 8, 4, 24, maroon);
    canvas.fill(middle + 8, 8, 4, 24, maroon);
    for (let row = 0; row < 4; row++) {
      canvas.fill(middle - 13 - row, 30 + row, 6 + row * 2, 1, maroon);
      canvas.fill(middle + 7 - row, 30 + row, 6 + row * 2, 1, maroon);
    }
    canvas.fill(x, 0, w, 8, teal);
    canvas.fill(x, h - 2, w, 2, teal);
    canvas.fill(x + 8, 0, 8, 6, glass);
    // Portlandia, hammered copper, kneeling over the door.
    const statue = new PixelSprite(
      [
        '...........w.',
        '..........www',
        '...........d.',
        '.....cc....d.',
        '.....cc....d.',
        '....cccc..cd.',
        '...cccccccd..',
        '..c.cccc.....',
        '.c..cccc.....',
        'c...ccccc....',
        '...cccccc....',
        '..ccccdccc...',
        '..ccc..ccc...',
        '.cccc...cc...',
        'cccc....dd...',
      ],
      new Map([
        ['c', new PixelColor(0xb8743c)],
        ['d', new PixelColor(0x7c4c24)],
        ['w', new PixelColor(0xd8a060)],
      ]),
    );
    canvas.fill(x + 5, 8, 16, 1, new PixelColor(0x9c9c94));
    canvas.draw(statue, x + 6, 9);
    return w;
  },

  // Old Town

  /** The Old Town Chinatown gate: red pillars, a gold panel, and green tiled roofs
   *  with their eaves turned up. Returns its width. */
  chinatownGate(canvas: PixelCanvas, x: number): number {
    const w = 46;
    const red = new PixelColor(0xc82818);
    const green = new PixelColor(0x2c8c5c);
    const gold = new PixelColor(0xe8b830);
    // Outer pillars with their own small roofs.
    for (const px of [x + 1, x + w - 4]) {
      canvas.fill(px, 0, 3, 13, red);
      canvas.fill(px - 2, 13, 7, 2, green);
      canvas.set(px - 3, 15, green);
      canvas.set(px + 5, 15, green);
    }
    // Main pillars, beams and the panel.
    for (const px of [x + 9, x + w - 12]) canvas.fill(px, 0, 3, 23, red);
    canvas.fill(x + 4, 11, w - 8, 2, red);
    canvas.fill(x + 7, 21, w - 14, 2, red);
    canvas.fill(x + 17, 16, w - 34, 5, gold);
    canvas.fill(x + 18, 17, w - 36, 3, red);
    // The main roof.
    canvas.fill(x + 3, 23, w - 6, 3, green);
    canvas.fill(x + 6, 26, w - 12, 1, green.darker(0.7));
    canvas.fill(x + 2, 26, 2, 1, green);
    canvas.fill(x + w - 4, 26, 2, 1, green);
    canvas.set(x + 1, 27, green);
    canvas.set(x + w - 2, 27, green);
    canvas.fill(x + 10, 27, w - 20, 1, gold);
    return w;
  },

  /** Saturday Market under the bridge: a row of striped canopies over stalls. */
  saturdayMarket(canvas: PixelCanvas, x: number, generator: SeededGenerator): number {
    const w = 92;
    const canopies = [new PixelColor(0xd82800), new PixelColor(0x0058f8), new PixelColor(0xf8b800), new PixelColor(0x00a844), new PixelColor(0x8c38c8)];
    const goods = [Palette.white, Palette.yellow, new PixelColor(0xf878b8), new PixelColor(0x00a8a8), Palette.orange];
    for (let tent = 0; tent < 4; tent++) {
      const tx = x + tent * 23;
      const color = canopies[(tent + generator.intUntil(0, canopies.length)) % canopies.length]!;
      canvas.fill(tx, 0, 1, 10, Palette.grey);
      canvas.fill(tx + 20, 0, 1, 10, Palette.grey);
      // A table of things for sale.
      canvas.fill(tx + 2, 4, 17, 1, Palette.brown);
      canvas.fill(tx + 3, 0, 1, 4, Palette.brown);
      canvas.fill(tx + 17, 0, 1, 4, Palette.brown);
      for (let gx = tx + 3; gx < tx + 18; gx += 2) canvas.set(gx, 5, generator.element(goods)!);
      // A peaked canopy in stripes.
      for (let row = 0; row < 6; row++) {
        const inset = row * 2;
        for (let column = tx - 1 + inset; column < tx + 22 - inset; column++) {
          canvas.set(column, 10 + row, Math.trunc(column / 3) % 2 === 0 ? color : Palette.white);
        }
      }
    }
    return w;
  },

  // Burnside Bridge

  /** Through an arch of the bridge: the river, and the bascule span's two towers far off. */
  burnsideTowers(canvas: PixelCanvas, left: number, right: number, archTop: (x: number) => number): void {
    const dusk = new PixelColor(0x4c5c84);
    const water = new PixelColor(0x2c4c7c);
    const tower = new PixelColor(0x9c8c6c);
    const roof = new PixelColor(0x5c5c64);
    for (let x = left; x < right; x++) {
      canvas.fill(x, 0, 1, archTop(x), dusk);
      canvas.fill(x, 0, 1, 6, water);
    }
    const middle = Math.trunc((left + right) / 2);
    canvas.fill(left, 6, right - left, 2, new PixelColor(0x6c6c74));
    for (const towerX of [middle - 14, middle + 6]) {
      canvas.fill(towerX, 8, 8, 16, tower);
      for (let row = 0; row < 4; row++) canvas.fill(towerX + row, 24 + row, 8 - row * 2, 1, roof);
      canvas.fill(towerX + 2, 16, 1, 3, Palette.window);
      canvas.fill(towerX + 5, 16, 1, 3, Palette.window);
      canvas.fill(towerX + 3, 10, 2, 3, Palette.black);
    }
  },

  // North Portland

  /** The gothic arches of the bridge's approach over Cathedral Park. */
  cathedralArches(canvas: PixelCanvas, x: number, count: number, deckY: number): void {
    const concrete = new PixelColor(0x8c948c);
    const shade = new PixelColor(0x6c746c);
    const span = 16;
    for (let arch = 0; arch < count; arch++) {
      const ax = x + arch * span;
      canvas.fill(ax, 0, 3, deckY, concrete);
      canvas.fill(ax + 2, 0, 1, deckY, shade);
      // A pointed arch: concrete from the arch's curve up to the deck.
      for (let column = 3; column < span; column++) {
        const fromMiddle = Math.abs(column - (span + 3) / 2) / ((span - 3) / 2);
        const top = rounded((deckY - 4) * (1 - fromMiddle * fromMiddle * 0.9));
        canvas.fill(ax + column, top, 1, Math.max(0, deckY - top), concrete);
      }
    }
    canvas.fill(x + count * span, 0, 3, deckY, concrete);
  },

  /** Paul Bunyan in Kenton, thirty-one feet of him, axe at his side. Returns his width. */
  paulBunyan(canvas: PixelCanvas, x: number): number {
    const rows = [
      '......hhhhhh......',
      '.....hhhhhhhh.....',
      '.....hssssssh.....',
      '.....sseesses.....',
      '.....ssssssss.....',
      '.....bbbbbbbb.....',
      '.....bbbmmbbb.....',
      '......bbbbbb......',
      '...rrrrkrrkrrrr...',
      '..rrkrrrrkrrrrkrr.',
      '..rrrrkrrrrkrrrrr.',
      '.rrkrrrrkrrrrkrrr.',
      '.rr.rrkrrrrkrr.rr.',
      '.rr.rrrrkrrrrr.rr.',
      '.rr.rkrrrrkrrr.rr.',
      '.rr.rrrrkrrrrr.rr.',
      '.rr.rrkrrrrkrr.rr.',
      '.ss.rrrrrrrrrr.ss.',
      '.ss.llllllllll.ssa',
      '....pppppppppp...a',
      '....pppppppppp...a',
      '....pppp..pppp...a',
      '....pppp..pppp...a',
      '....pppp..pppp...a',
      '....pppp..pppp...a',
      '....pppp..pppp...a',
      '....pppp..pppp...a',
      '....pppp..pppp..xx',
      '....pppp..pppp..xx',
      '....pppp..pppp..xx',
      '....pppp..pppp....',
      '...nnnnn..nnnnn...',
      '...nnnnn..nnnnn...',
    ];
    const sprite = new PixelSprite(
      rows,
      new Map([
        ['h', new PixelColor(0x1c1008)], ['s', Palette.skin], ['e', Palette.black], ['b', new PixelColor(0x1c1008)],
        ['m', new PixelColor(0xb84838)], ['r', new PixelColor(0xc82818)], ['k', new PixelColor(0x1c1c1c)], ['l', Palette.brown],
        ['p', new PixelColor(0x24489c)], ['n', new PixelColor(0x1c1c1c)], ['a', new PixelColor(0x8c5c2c)], ['x', new PixelColor(0xa8a8b0)],
      ]),
    );
    const w = sprite.width + 4;
    // His pedestal.
    canvas.fill(x, 0, w, 4, new PixelColor(0x9c9c94));
    canvas.fill(x, 3, w, 1, new PixelColor(0xbcbcb4));
    canvas.draw(sprite, x + 2, 4);
    return w;
  },

  // Waterfront

  /** Tilikum Crossing: two white pylons with cables fanning down to the deck. */
  tilikum(canvas: PixelCanvas, x: number): void {
    const white = new PixelColor(0xe8e8f0);
    const cable = new PixelColor(0xc8c8d8);
    canvas.fill(x, 4, 92, 2, white);
    for (const pylon of [x + 26, x + 66]) {
      for (let row = 0; row < 36; row++) canvas.fill(pylon - (row < 10 ? 1 : 0), row, row < 10 ? 3 : 2, 1, white);
      for (let step = 1; step <= 5; step++) {
        Landmarks.line(canvas, [pylon, 35 - step * 3], [pylon - step * 5, 6], cable);
        Landmarks.line(canvas, [pylon + 1, 35 - step * 3], [pylon + 1 + step * 5, 6], cable);
      }
    }
  },

  /** The Hawthorne Bridge: green truss towers with the lift span between them. */
  hawthorne(canvas: PixelCanvas, x: number): void {
    const green = new PixelColor(0x2c6c4c);
    const red = new PixelColor(0x9c3c2c);
    canvas.fill(x, 0, 110, 2, green);
    canvas.fill(x, 2, 110, 1, red);
    for (const towerX of [x + 20, x + 84]) {
      canvas.fill(towerX, 0, 6, 26, green);
      for (let y = 2; y < 24; y += 4) Landmarks.line(canvas, [towerX, y], [towerX + 5, y + 3], new PixelColor(0x78a8f0));
      canvas.fill(towerX - 1, 26, 8, 2, green);
      canvas.fill(towerX + 2, 28, 2, 2, red);
    }
    canvas.fill(x + 20, 20, 70, 2, green);
    for (let truss = x + 26; truss < x + 84; truss += 6) Landmarks.line(canvas, [truss, 3], [truss + 6, 8], green);
    canvas.fill(x + 26, 8, 58, 1, green);
  },

  /** OMSI on the far bank: a long brick building with its tall smokestack. */
  omsi(canvas: PixelCanvas, x: number): void {
    const brick = new PixelColor(0xa8543c);
    const glass = new PixelColor(0x88b0d8);
    canvas.fill(x, 0, 40, 11, brick);
    for (let wx = x + 2; wx < x + 38; wx += 4) canvas.fill(wx, 5, 2, 3, glass);
    canvas.fill(x + 14, 11, 10, 4, glass);
    canvas.fill(x + 30, 0, 4, 34, brick);
    canvas.fill(x + 30, 32, 4, 2, brick.darker(0.7));
  },

  /** The USS Blueback, moored by OMSI: hull low in the water, sail standing up. */
  blueback(canvas: PixelCanvas, x: number, waterline: number): void {
    const hull = new PixelColor(0x3c4048);
    const light = new PixelColor(0x5c6068);
    for (let column = 0; column < 54; column++) {
      const along = column / 53;
      const h = rounded(3.5 * (1 - Math.pow(2 * along - 1, 6)));
      if (h <= 0) continue;
      canvas.fill(x + column, waterline, 1, h, hull);
      canvas.set(x + column, waterline + h - 1, light);
    }
    canvas.fill(x + 16, waterline + 3, 8, 6, hull);
    canvas.fill(x + 16, waterline + 8, 8, 1, light);
    canvas.fill(x + 14, waterline + 6, 12, 1, hull);
    canvas.fill(x + 19, waterline + 9, 1, 2, light);
  },

  // Zoo Bomb

  /** Pittock Mansion up on the ridge: stone walls, steep slate roofs and chimneys. */
  pittock(canvas: PixelCanvas, x: number, y: number): void {
    const stone = new PixelColor(0xd8c8a8);
    const slate = new PixelColor(0x5c6470);
    canvas.fill(x, y, 24, 8, stone);
    for (let wx = x + 2; wx < x + 22; wx += 4) canvas.fill(wx, y + 2, 2, 3, Palette.black);
    for (let row = 0; row < 5; row++) canvas.fill(x + row, y + 8 + row, 24 - row * 2, 1, slate);
    // The tower in the middle, with its pointed roof.
    canvas.fill(x + 9, y + 8, 6, 8, stone);
    for (let row = 0; row < 4; row++) canvas.fill(x + 9 + row, y + 16 + row, 6 - row * 2, 1, slate);
    canvas.fill(x + 3, y + 12, 2, 4, stone);
    canvas.fill(x + 19, y + 12, 2, 4, stone);
  },
};
