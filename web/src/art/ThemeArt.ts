//
//  ThemeArt.ts
//
//  Each spot's sky, backdrops and ground, drawn in code. Backdrops repeat
//  sideways and scroll slower than the street to give depth.
//  Ported from android/.../art/ThemeArt.kt (itself from skate/UI/ThemeArt.swift).
//

import { Theme } from '../rules/Level';
import { PixelFont } from '../rules/PixelFont';
import { SeededGenerator } from '../rules/SeededGenerator';
import { rounded } from '../rules/SwiftMath';
import { Tuning } from '../rules/Tuning';
import { Landmarks } from './LandmarkArt';
import { Palette, PixelCanvas, PixelColor, PixelSprite, PixelText } from './PixelArt';

/** One backdrop layer: a repeating picture, how fast it scrolls, and how high above
 *  the back sidewalk it sits. */
export class BackdropLayer {
  constructor(
    readonly canvas: PixelCanvas,
    readonly factor: number,
    readonly lift = 0.0,
  ) {}
}

export class ThemeLook {
  constructor(
    readonly sky: PixelColor,
    readonly layers: readonly BackdropLayer[],
    readonly ground: PixelCanvas,
  ) {}
}

export const StreetArt = {
  /** Feet stand on these lines, in game pixels from the bottom of the screen. */
  baseline(lane: number): number {
    return 15 + (2 - lane) * Tuning.laneSpacing;
  },

  /** The top of the back sidewalk, where the backdrops start. */
  groundTop: 54,

  /** A soft oval shadow on the ground. */
  shadow(width = 18): PixelCanvas {
    const canvas = new PixelCanvas(width, 2);
    canvas.fill(1, 0, width - 2, 2, Palette.shadow);
    canvas.fill(0, 1, width, 1, Palette.shadow);
    return canvas;
  },
};

export class Sidewalk {
  static readonly Slabs = new Sidewalk('Slabs', 0);
  static readonly Bricks = new Sidewalk('Bricks', 1);
  static readonly GrassEdge = new Sidewalk('GrassEdge', 2);
  static readonly entries: readonly Sidewalk[] = [Sidewalk.Slabs, Sidewalk.Bricks, Sidewalk.GrassEdge];
  private constructor(
    readonly name: string,
    readonly ordinal: number,
  ) {}
}

/** What the food carts sell, one per cart in turn. Each fits a cart's sign
 *  (24 pixels of `SignFont` at most; a test checks). */
const foodCartSigns: readonly string[] = ['PIZZA', 'TACOS', 'SANDOS', 'THAI', 'BURGER', 'RAMEN', 'PHO', 'CREPES', 'CURRY'];

export const ThemeArt = {
  look(theme: Theme): ThemeLook {
    switch (theme) {
      case Theme.Downtown:
        return new ThemeLook(
          Palette.sky,
          [new BackdropLayer(ThemeArt.skyline(), 0.2), new BackdropLayer(ThemeArt.buildings(), 0.5)],
          ThemeArt.street(Sidewalk.Slabs),
        );
      case Theme.Skidmore:
        return new ThemeLook(
          new PixelColor(0x7c98d8),
          [new BackdropLayer(ThemeArt.overpass(), 0.3), new BackdropLayer(ThemeArt.oldTown(), 0.5)],
          ThemeArt.street(Sidewalk.Bricks),
        );
      case Theme.Burnside:
        return new ThemeLook(
          new PixelColor(0x24242c),
          [new BackdropLayer(ThemeArt.bridgeUnderside(), 0.25), new BackdropLayer(ThemeArt.skateparkWalls(), 0.6)],
          ThemeArt.skateparkConcrete(),
        );
      case Theme.NorthPortland:
        return new ThemeLook(
          new PixelColor(0x88b8f8),
          [new BackdropLayer(ThemeArt.stJohnsBridge(), 0.15), new BackdropLayer(ThemeArt.foodCartsAndTrees(), 0.5)],
          ThemeArt.street(Sidewalk.GrassEdge),
        );
      case Theme.Waterfront:
        return new ThemeLook(
          new PixelColor(0x78a8f0),
          [
            new BackdropLayer(ThemeArt.mountHood(), 0.04, 11.0),
            new BackdropLayer(ThemeArt.cityAcrossTheRiver(), 0.12, 11.0),
            new BackdropLayer(ThemeArt.river(), 0.6),
          ],
          ThemeArt.esplanade(),
        );
      case Theme.ZooBomb:
        return new ThemeLook(
          new PixelColor(0xa4c8e8),
          [new BackdropLayer(ThemeArt.forestedHills(), 0.15), new BackdropLayer(ThemeArt.zooWoods(), 0.55)],
          ThemeArt.zooRoad(),
        );
    }
    throw new Error(`no look for ${theme.name}`);
  },

  // Grounds

  Sidewalk,

  /** Sidewalk, street and sidewalk. The front and middle lanes are in the street,
   *  the back lane on the far sidewalk. */
  street(sidewalk: Sidewalk, width = 64): PixelCanvas {
    const top = StreetArt.groundTop;
    const canvas = new PixelCanvas(width, top);
    // Near sidewalk.
    canvas.fill(0, 0, width, 7, Palette.lightGrey);
    for (let x = 0; x < width; x += 16) canvas.fill(x, 0, 1, 7, Palette.grey);
    // Near curb and gutter.
    canvas.fill(0, 7, width, 2, Palette.white);
    canvas.fill(0, 9, width, 1, Palette.grey);
    // Street, with a dashed line between the front and middle lanes.
    canvas.fill(0, 10, width, 27, Palette.asphalt);
    for (let x = 0; x < width; x += 16) canvas.fill(x, 22, 8, 1, Palette.yellow);
    // Far curb and the back sidewalk.
    canvas.fill(0, 37, width, 1, Palette.grey);
    canvas.fill(0, 38, width, 2, Palette.white);
    switch (sidewalk) {
      case Sidewalk.Slabs:
        canvas.fill(0, 40, width, top - 40, Palette.lightGrey);
        for (let x = 8; x < width; x += 16) canvas.fill(x, 40, 1, top - 40, Palette.grey);
        break;
      case Sidewalk.Bricks:
        canvas.fill(0, 40, width, top - 40, new PixelColor(0xa84c34));
        for (let row = 0; row < Math.trunc((top - 40) / 3); row++) {
          const y = 40 + row * 3;
          canvas.fill(0, y, width, 1, new PixelColor(0x7c3020));
          for (let x = row % 2 === 0 ? 0 : 4; x < width; x += 8) {
            canvas.set(x, y + 1, new PixelColor(0x7c3020));
            canvas.set(x, y + 2, new PixelColor(0x7c3020));
          }
        }
        break;
      case Sidewalk.GrassEdge:
        canvas.fill(0, 40, width, top - 44, Palette.lightGrey);
        for (let x = 8; x < width; x += 16) canvas.fill(x, 40, 1, top - 44, Palette.grey);
        canvas.fill(0, top - 4, width, 4, Palette.green);
        for (let x = 1; x < width; x += 3) canvas.set(x, top - 1, Palette.darkGreen);
        break;
    }
    canvas.fill(0, top - 1, width, 1, sidewalk === Sidewalk.GrassEdge ? Palette.darkGreen : Palette.grey);
    return canvas;
  },

  /** Under the bridge: concrete everywhere, with expansion joints and stains. */
  skateparkConcrete(width = 64): PixelCanvas {
    const top = StreetArt.groundTop;
    const canvas = new PixelCanvas(width, top, new PixelColor(0x9c9c9c));
    const generator = new SeededGenerator(21);
    for (let x = 0; x < width; x += 32) canvas.fill(x, 0, 1, top, new PixelColor(0x7c7c7c));
    for (const y of [8, 22, 37]) canvas.fill(0, y, width, 1, new PixelColor(0x848484));
    for (let i = 0; i < 14; i++) {
      const x = generator.intUntil(0, width);
      const y = generator.intUntil(0, top);
      canvas.set(x, y, new PixelColor(0x8c8c8c));
    }
    // A metal coping edge along the back.
    canvas.fill(0, top - 2, width, 1, Palette.lightGrey);
    canvas.fill(0, top - 1, width, 1, Palette.grey);
    return canvas;
  },

  /** The Eastbank esplanade: a boardwalk with a railing along the river, then paths. */
  esplanade(width = 64): PixelCanvas {
    const top = StreetArt.groundTop;
    const canvas = new PixelCanvas(width, top);
    // Grass at the near edge.
    canvas.fill(0, 0, width, 8, Palette.green);
    for (let x = 2; x < width; x += 5) canvas.set(x, 7, Palette.darkGreen);
    // The concrete path: front and middle lanes.
    canvas.fill(0, 8, width, 30, new PixelColor(0xb4b0a8));
    for (let x = 0; x < width; x += 32) canvas.fill(x, 8, 1, 30, new PixelColor(0x949088));
    canvas.fill(0, 22, width, 1, new PixelColor(0x949088));
    // The boardwalk: planks.
    canvas.fill(0, 38, width, top - 38, new PixelColor(0x9c6c3c));
    for (let y = 38; y < top; y += 3) canvas.fill(0, y, width, 1, new PixelColor(0x6c4424));
    // The railing along the water.
    canvas.fill(0, top - 3, width, 1, Palette.lightGrey);
    for (let x = 0; x < width; x += 8) canvas.fill(x, top - 6, 1, 4, Palette.grey);
    return canvas;
  },

  /** Down from the zoo: a park path at the back, then the road with a double yellow line. */
  zooRoad(width = 64): PixelCanvas {
    const top = StreetArt.groundTop;
    const canvas = new PixelCanvas(width, top);
    // Forest floor at the near edge.
    canvas.fill(0, 0, width, 8, new PixelColor(0x3c6c24));
    const generator = new SeededGenerator(31);
    for (let i = 0; i < 20; i++) {
      const x = generator.intUntil(0, width);
      const y = generator.intUntil(0, 8);
      canvas.set(x, y, new PixelColor(0x5c4424));
    }
    canvas.fill(0, 8, width, 2, new PixelColor(0x8c8478));
    // Road.
    canvas.fill(0, 10, width, 27, new PixelColor(0x444448));
    canvas.fill(0, 22, width, 1, Palette.yellow);
    canvas.fill(0, 24, width, 1, Palette.yellow);
    canvas.fill(0, 36, width, 1, Palette.white);
    // Park path.
    canvas.fill(0, 37, width, top - 37, new PixelColor(0xc8b080));
    for (let i = 0; i < 16; i++) {
      const x = generator.intUntil(0, width);
      const y = generator.intUntil(38, top);
      canvas.set(x, y, new PixelColor(0xa89060));
    }
    canvas.fill(0, top - 3, width, 3, Palette.green);
    return canvas;
  },

  // Backdrops: downtown

  /** Far-off towers in haze. */
  skyline(width = 384, height = 100): PixelCanvas {
    const canvas = new PixelCanvas(width, height);
    const generator = new SeededGenerator(7);
    let x = 0;
    while (x < width) {
      const w = generator.int(14, 34);
      const h = generator.int(24, height - 10);
      canvas.fill(x, 0, Math.min(w, width - x), h, Palette.farCity);
      if (generator.bool()) canvas.fill(x + Math.trunc(w / 2), h, 1, 6, Palette.farCity);
      for (let wy = 6; wy < h - 4; wy += 6) {
        for (let wx = x + 3; wx < Math.min(x + w - 2, width); wx += 5) {
          if (generator.intUntil(0, 4) === 0) canvas.set(wx, wy, Palette.farCityLight);
        }
      }
      x += w + generator.int(0, 6);
    }
    return canvas;
  },

  /** The buildings across the street: plain brick and concrete blocks with lit windows,
   *  and three Portland landmarks among them: the White Stag sign on its rooftop,
   *  Big Pink (the US Bancorp Tower) and Montgomery Park with its red sign.
   *
   *  The landmarks come after a long run of plain buildings: this layer scrolls at half
   *  speed, so on Downtown they go by after the tips along the top have finished. */
  buildings(width = 1700, height = 70, landmarksAt = 900): PixelCanvas {
    const canvas = new PixelCanvas(width, height);
    const generator = new SeededGenerator(11);
    let x = 0;
    const plain = (count = 1) => {
      for (let i = 0; i < count; i++) {
        if (x >= width) continue;
        let w = generator.int(40, 72);
        // Don't leave a sliver at the end.
        if (width - x - w < 30) w = width - x;
        plainBuilding(canvas, x, w, generator.int(30, height), generator);
        x += w;
      }
    };
    while (x < landmarksAt - 112) plain();
    if (x < landmarksAt) {
      plainBuilding(canvas, x, landmarksAt - x, generator.int(30, height), generator);
      x = landmarksAt;
    }
    // Pioneer Courthouse Square and Portlandia come by while the tips are still up:
    // no lettering on them to get lost behind the tips.
    x += Landmarks.pioneerSquare(canvas, x);
    x += Landmarks.portlandBuilding(canvas, x);
    x += ThemeArt.whiteStag(canvas, x);
    plain();
    x += bookstore(canvas, x, generator);
    x += bigPink(canvas, x, height);
    plain();
    x += montgomeryPark(canvas, x);
    plain(4);
    return canvas;
  },

  /** A low brick building in Old Town with the White Stag sign on the roof: PORTLAND
   *  OREGON in red on white, chaser bulbs round the edge, and the leaping stag on top.
   *  Returns its width. */
  whiteStag(canvas: PixelCanvas, x: number): number {
    // Low enough that the sign and stag pass under the score along the top of the screen.
    const w = 52;
    const h = 8;
    canvas.fill(x, 0, w, h, Palette.brick);
    canvas.fill(x, h - 2, w, 2, Palette.brickDark);
    canvas.fill(x, 0, 1, h, Palette.brickDark);
    for (let wx = x + 4; wx < x + w - 4; wx += 6) canvas.fill(wx, 1, 3, 5, Palette.black);
    // The sign, on two legs.
    const signW = 38;
    const signH = 15;
    const signX = x + Math.trunc((w - signW) / 2);
    const signY = h + 2;
    canvas.fill(signX + 6, h, 2, 2, Palette.darkGrey);
    canvas.fill(signX + signW - 8, h, 2, 2, Palette.darkGrey);
    canvas.fill(signX, signY, signW, signH, Palette.white);
    for (let bx = signX; bx < signX + signW; bx += 2) {
      canvas.set(bx, signY, Palette.yellow);
      canvas.set(bx, signY + signH - 1, Palette.yellow);
    }
    for (let by = signY; by < signY + signH; by += 2) {
      canvas.set(signX, by, Palette.yellow);
      canvas.set(signX + signW - 1, by, Palette.yellow);
    }
    const red = new PixelColor(0xd82818);
    SignFont.draw('PORTLAND', canvas, signX + Math.trunc(signW / 2), signY + 8, red);
    SignFont.draw('OREGON', canvas, signX + Math.trunc(signW / 2), signY + 2, red);
    // The stag, leaping across the top.
    const stagRows = [
      '#.#..........',
      '.#...........',
      '.##..........',
      '###.......#..',
      '..#########..',
      '..########...',
      '.#.......##..',
      '#.........##.',
    ];
    const stag = new PixelSprite(stagRows, new Map([['#', Palette.white]]));
    const outline = new PixelSprite(stagRows, new Map([['#', Palette.grey]]));
    const stagX = signX + Math.trunc((signW - stag.width) / 2);
    const stagY = signY + signH - 1;
    canvas.draw(outline, stagX + 1, stagY - 1);
    canvas.draw(stag, stagX, stagY);
    return w;
  },

  // Backdrops: Skidmore Fountain

  /** The bridge approach overhead: a concrete deck on tall columns. */
  overpass(width = 384, height = 64): PixelCanvas {
    const canvas = new PixelCanvas(width, height);
    const concrete = new PixelColor(0x8c8c98);
    const shade = new PixelColor(0x6c6c78);
    // Low enough to show above Old Town's rooftops.
    const deck = 30;
    canvas.fill(0, deck, width, 8, concrete);
    canvas.fill(0, deck, width, 2, shade);
    canvas.fill(0, deck + 8, width, 1, Palette.lightGrey);
    for (let x = 0; x < width; x += 6) canvas.fill(x, deck + 9, 1, 3, Palette.grey);
    canvas.fill(0, deck + 12, width, 1, Palette.grey);
    for (let x = 40; x < width; x += 128) {
      canvas.fill(x, 0, 10, deck, concrete);
      canvas.fill(x + 8, 0, 2, deck, shade);
      canvas.fill(x - 3, deck - 4, 16, 4, concrete);
    }
    return canvas;
  },

  /** Old Town: low brick and cast-iron fronts with tall arched windows and old lamps,
   *  the Chinatown gate, Saturday Market's canopies, and the White Stag sign. */
  oldTown(width = 480, height = 36): PixelCanvas {
    const canvas = new PixelCanvas(width, height);
    const generator = new SeededGenerator(13);
    const walls = [new PixelColor(0xa84c34), new PixelColor(0xe0d0a8), new PixelColor(0x6c7c5c), new PixelColor(0xb89c6c)];
    const building = (x: number, w: number) => {
      const h = generator.int(20, 30);
      const wall = walls[generator.intUntil(0, walls.length)]!;
      canvas.fill(x, 0, w, h, wall);
      canvas.fill(x, h - 3, w, 3, wall.darker(0.7));
      canvas.fill(x, 0, 1, h, wall.darker(0.7));
      // Tall arched windows, two floors.
      for (let wy = 4; wy < h - 10; wy += 12) {
        for (let wx = x + 4; wx < x + w - 6; wx += 8) {
          canvas.fill(wx, wy, 4, 7, Palette.black);
          canvas.fill(wx + 1, wy + 7, 2, 1, Palette.black);
          if (generator.intUntil(0, 4) === 0) canvas.fill(wx + 1, wy + 1, 2, 5, Palette.window);
        }
      }
    };
    const lamp = (x: number) => {
      canvas.fill(x, 0, 1, 18, Palette.black);
      canvas.fill(x - 1, 18, 3, 3, Palette.window);
      canvas.fill(x - 1, 21, 3, 1, Palette.black);
    };
    let x = 0;
    const buildings = (end: number) => {
      while (x < end) {
        const w = Math.min(generator.int(36, 60), end - x);
        building(x, w);
        x += w;
      }
    };
    buildings(70);
    x += Landmarks.chinatownGate(canvas, x + 4) + 8;
    buildings(200);
    lamp(x + 3);
    x += Landmarks.saturdayMarket(canvas, x + 8, generator) + 16;
    buildings(340);
    x += ThemeArt.whiteStag(canvas, x);
    buildings(width);
    for (const lampX of [30, 160, 430]) lamp(lampX);
    return canvas;
  },

  // Backdrops: Burnside

  /** The underside of the Burnside Bridge: arched concrete spans on thick piers, and
   *  through one arch, the river and the bridge's two towers far off. */
  bridgeUnderside(width = 384, height = 90): PixelCanvas {
    const canvas = new PixelCanvas(width, height);
    const concrete = new PixelColor(0x54545c);
    const dark = new PixelColor(0x3c3c44);
    const light = new PixelColor(0x6c6c74);
    const deck = 50;
    const span = 96;
    const pier = 14;
    const archTop = (x: number): number => {
      const along = ((x % span) - pier) / (span - pier);
      // Low at the piers, rising to the crown in the middle.
      return deck - 18 + rounded(18 * Math.sin(along * Math.PI));
    };
    // Through the second arch: the open river and the towers.
    Landmarks.burnsideTowers(canvas, span + pier, 2 * span, archTop);
    for (let x = 0; x < width; x++) {
      const inPier = x % span < pier;
      const bottom = inPier ? 0 : archTop(x);
      canvas.fill(x, bottom, 1, height - bottom, inPier ? concrete : dark);
      if (!inPier) canvas.set(x, bottom, light);
      if (x % span === pier - 3) canvas.fill(x, 0, 3, deck, dark);
    }
    // Beams along the deck.
    for (let x = 0; x < width; x += 24) canvas.fill(x, deck + 4, 3, height - deck - 4, concrete);
    canvas.fill(0, deck, width, 2, light);
    return canvas;
  },

  /** Concrete walls with graffiti, and the lip of a bowl. */
  skateparkWalls(width = 320, height = 28): PixelCanvas {
    const canvas = new PixelCanvas(width, height);
    const generator = new SeededGenerator(17);
    canvas.fill(0, 0, width, 18, new PixelColor(0x7c7c84));
    canvas.fill(0, 17, width, 1, Palette.lightGrey);
    const pink = new PixelColor(0xf878b8);
    const teal = new PixelColor(0x00a8a8);
    const red = new PixelColor(0xd82818);
    // Burnside's walls: words, anarchy signs and skulls, all in spray paint.
    Graffiti.words('SK8 OR DIE', canvas, 4, 6, pink, generator);
    Graffiti.skull(canvas, 70, 4, false);
    Graffiti.anarchy(canvas, 84, 3, red);
    Graffiti.words('PDX', canvas, 102, 7, Palette.yellow, generator);
    Graffiti.scribble(canvas, 125, teal, generator);
    Graffiti.skull(canvas, 146, 3, true);
    Graffiti.words('DIY', canvas, 164, 6, Palette.green, generator);
    Graffiti.anarchy(canvas, 186, 4, Palette.black);
    Graffiti.words('THRASH', canvas, 203, 7, Palette.orange, generator);
    Graffiti.skull(canvas, 300, 4, false);
    // A quarter pipe rising at the back.
    const pipe = 252;
    for (let x = 0; x < 24; x++) {
      const h = 18 + Math.trunc((x * x) / 64);
      canvas.fill(pipe + x, 0, 1, Math.min(h, height), new PixelColor(0x8c8c94));
    }
    canvas.fill(pipe + 24, 0, 4, height, new PixelColor(0x8c8c94));
    canvas.fill(pipe + 23, height - 1, 6, 1, Palette.lightGrey);
    Graffiti.anarchy(canvas, pipe + 6, 4, red);
    return canvas;
  },

  // Backdrops: North Portland

  /** The St. Johns Bridge's green towers and cables, a rail bridge, and forested hills. */
  stJohnsBridge(width = 512, height = 84): PixelCanvas {
    const canvas = new PixelCanvas(width, height);
    const green = new PixelColor(0x2c7c5c);
    const darkGreen = new PixelColor(0x1c5c44);
    const hills = new PixelColor(0x4c7c5c);
    // Mount St. Helens far off, with the top blown off.
    Landmarks.mountain(canvas, 160, 300, 34, new PixelColor(0x8ca0c0), { snowLine: 0.7, flatTop: 8, seed: 43 });
    // Forested hills along the bottom.
    for (let x = 0; x < width; x++) {
      const h = 10 + Math.trunc(6 * Math.sin(x / 40) + 4 * Math.sin(x / 13));
      canvas.fill(x, 0, 1, h, hills);
    }
    // Deck, towers and cables, over Cathedral Park's gothic arches.
    const deckY = 26;
    Landmarks.cathedralArches(canvas, 42, 4, deckY);
    canvas.fill(40, deckY, 360, 3, darkGreen);
    for (const towerX of [110, 330]) {
      canvas.fill(towerX, 0, 8, 80, green);
      canvas.fill(towerX + 2, 36, 4, 10, new PixelColor(0x88b8f8));
      canvas.fill(towerX + 2, 54, 4, 10, new PixelColor(0x88b8f8));
      canvas.fill(towerX + 3, 80, 2, 4, green);
    }
    const cable = (x0: number, y0: number, x1: number, y1: number, sag: number) => {
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
        const t = (x - x0) / (x1 - x0);
        const y = y0 + (y1 - y0) * t - sag * 4 * t * (1 - t);
        canvas.set(x, Math.trunc(y), darkGreen);
        if ((x - x0) % 6 === 0 && Math.trunc(y) > deckY + 3) canvas.fill(x, deckY + 3, 1, Math.trunc(y) - deckY - 3, darkGreen);
      }
    };
    cable(118, 78, 330, 78, 46.0);
    cable(40, deckY + 3, 110, 78, -6.0);
    cable(338, 78, 400, deckY + 3, -6.0);
    // A rail bridge further along: a rusty truss.
    const rust = new PixelColor(0x7c3c1c);
    canvas.fill(420, 18, 92, 2, rust);
    canvas.fill(420, 30, 92, 2, rust);
    for (let x = 420; x < 510; x += 12) {
      for (let step = 0; step < 12; step++) {
        canvas.set(x + step, 20 + step, rust);
        canvas.set(x + step, 31 - step, rust);
      }
    }
    for (let x = 430; x < width; x += 40) canvas.fill(x, 0, 3, 18, rust);
    return canvas;
  },

  /** What the food carts sell, one per cart in turn. Each fits a cart's sign
   *  (24 pixels of `SignFont` at most; a test checks). */
  foodCartSigns,

  /** Food carts and leafy trees, and Paul Bunyan towering over them. */
  foodCartsAndTrees(width = 320, height = 48): PixelCanvas {
    const canvas = new PixelCanvas(width, height);
    const generator = new SeededGenerator(19);
    const carts = [
      new PixelColor(0xf8b800), new PixelColor(0xd82800), new PixelColor(0x00a8a8), new PixelColor(0xf878b8),
      new PixelColor(0xfcfcfc), new PixelColor(0x00a844),
    ];
    let x = 4;
    let bunyanDone = false;
    let cartCount = 0;
    while (x < width - 30) {
      if (!bunyanDone && x > 140) {
        bunyanDone = true;
        x += Landmarks.paulBunyan(canvas, x) + 4;
        continue;
      }
      if (generator.intUntil(0, 3) === 0) {
        // A tree.
        canvas.fill(x + 6, 0, 3, 12, Palette.brown);
        for (let dy = 0; dy < 16; dy++) {
          const half = Math.trunc(8 * Math.sin((dy / 16) * Math.PI)) + 1;
          canvas.fill(x + 7 - half, 10 + dy, half * 2, 1, dy % 5 === 0 ? Palette.darkGreen : Palette.green);
        }
        x += 18;
      } else {
        // A cart: box, serving window, striped awning, wheels.
        const color = carts[generator.intUntil(0, carts.length)]!;
        canvas.fill(x, 2, 22, 14, color);
        canvas.fill(x + 4, 7, 12, 5, Palette.black);
        canvas.fill(x + 5, 8, 2, 3, Palette.window);
        for (let stripe = 0; stripe < 24; stripe++) {
          canvas.fill(x - 1 + stripe, 16, 1, 3, stripe % 4 < 2 ? Palette.white : color.darker());
        }
        canvas.fill(x + 3, 0, 4, 3, Palette.black);
        canvas.fill(x + 15, 0, 4, 3, Palette.black);
        // A sign on the roof saying what it sells, edged in the cart's color.
        const sign = foodCartSigns[cartCount % foodCartSigns.length]!;
        cartCount += 1;
        canvas.fill(x - 3, 19, 28, 9, color);
        canvas.fill(x - 2, 20, 26, 7, new PixelColor(0x241c14));
        SignFont.draw(sign, canvas, x + 11, 21, Palette.white);
        x += 26;
      }
      x += generator.int(2, 10);
    }
    return canvas;
  },

  // Backdrops: waterfront

  /** Downtown across the river, with its bridges. */
  cityAcrossTheRiver(width = 448, height = 60): PixelCanvas {
    const canvas = new PixelCanvas(width, height);
    const generator = new SeededGenerator(23);
    const towers = [new PixelColor(0xa8b8d8), new PixelColor(0x8c9cc0), new PixelColor(0xc0c8e0)];
    let x = 0;
    while (x < width) {
      const w = generator.int(6, 16);
      const h = generator.int(6, 44);
      const color = towers[generator.intUntil(0, towers.length)]!;
      canvas.fill(x, 0, Math.min(w, width - x), h, color);
      for (let wy = 3; wy < h - 2; wy += 4) if (generator.bool()) canvas.set(x + Math.trunc(w / 2), wy, color.darker(0.8));
      x += w + generator.int(0, 3);
    }
    // Big Pink, standing up over the rest.
    canvas.fill(320, 0, 10, 50, new PixelColor(0xc8848c));
    canvas.fill(320, 0, 2, 50, new PixelColor(0xe0a4a8));
    for (let wy = 4; wy < 48; wy += 3) canvas.fill(323, wy, 5, 1, new PixelColor(0x84444c));
    // The Hawthorne Bridge, Tilikum Crossing, a steel arch bridge, and OMSI.
    Landmarks.hawthorne(canvas, 50);
    Landmarks.tilikum(canvas, 172);
    Landmarks.omsi(canvas, 400);
    const steel = new PixelColor(0x3c4c6c);
    canvas.fill(270, 4, 120, 2, steel);
    for (let archX = 0; archX < 120; archX++) {
      const t = archX / 120;
      const y = 4 + Math.trunc(18 * 4 * t * (1 - t));
      canvas.set(270 + archX, y, steel);
      if (archX % 8 === 0) canvas.fill(270 + archX, 6, 1, Math.max(0, y - 6), steel);
    }
    return canvas;
  },

  /** Mount Hood on the horizon, snow all the way down its upper slopes. */
  mountHood(width = 600, height = 34): PixelCanvas {
    const canvas = new PixelCanvas(width, height);
    Landmarks.mountain(canvas, 30, 250, height, new PixelColor(0x7c90b8), { snowLine: 0.45, seed: 47 });
    return canvas;
  },

  /** The Willamette: a band of water with ripples, and the Blueback moored in it. */
  river(width = 960, height = 12): PixelCanvas {
    const canvas = new PixelCanvas(width, height, new PixelColor(0x2c64b8));
    const generator = new SeededGenerator(29);
    canvas.fill(0, height - 1, width, 1, new PixelColor(0x5c88d0));
    Landmarks.blueback(canvas, 420, 2);
    for (let i = 0; i < 200; i++) {
      const x = generator.intUntil(0, width - 4);
      const y = generator.intUntil(0, height - 1);
      canvas.fill(x, y, generator.int(2, 5), 1, new PixelColor(0x88b0e8));
    }
    return canvas;
  },

  // Backdrops: Zoo Bomb

  /** Fir-covered ridges falling away downhill. */
  forestedHills(width = 512, height = 80): PixelCanvas {
    const canvas = new PixelCanvas(width, height);
    const far = new PixelColor(0x6c9c8c);
    const near = new PixelColor(0x3c6c4c);
    // Mount Hood, rising over the far ridges.
    Landmarks.mountain(canvas, 340, 512, 76, new PixelColor(0x8ca0c0), { snowLine: 0.6, seed: 53 });
    for (let x = 0; x < width; x++) {
      // Each ridge slopes down to the right, like the road.
      const ridge = 70 - Math.trunc((x % 256) / 5) + Math.trunc(3 * Math.sin(x / 9));
      canvas.fill(x, 0, 1, Math.max(10, ridge), far);
      const lower = 40 - Math.trunc((x % 192) / 6) + Math.trunc(2 * Math.sin(x / 7));
      canvas.fill(x, 0, 1, Math.max(6, lower), near);
    }
    const generator = new SeededGenerator(37);
    for (let i = 0; i < 60; i++) {
      const x = generator.intUntil(0, width);
      const base = Math.max(6, 40 - Math.trunc((x % 192) / 6));
      for (let dy = 0; dy < 6; dy++) canvas.fill(x - Math.trunc((6 - dy) / 2), base + dy, 6 - dy, 1, near);
    }
    // Pittock Mansion up on the near ridge.
    Landmarks.pittock(canvas, 84, Math.max(6, 40 - Math.trunc(96 / 6)) - 1);
    return canvas;
  },

  /** Big firs, and the zoo's fence with a giraffe looking over it. */
  zooWoods(width = 320, height = 56): PixelCanvas {
    const canvas = new PixelCanvas(width, height);
    const generator = new SeededGenerator(41);
    const fir = new PixelColor(0x1c5c34);
    const firLight = new PixelColor(0x2c7c44);
    // Fence.
    canvas.fill(0, 10, width, 1, new PixelColor(0x8c6c44));
    canvas.fill(0, 5, width, 1, new PixelColor(0x8c6c44));
    for (let x = 0; x < width; x += 10) canvas.fill(x, 0, 2, 12, new PixelColor(0x6c4c2c));
    // A giraffe in its enclosure.
    const giraffe = new PixelColor(0xe8b060);
    const spot = new PixelColor(0x8c5424);
    canvas.fill(150, 6, 14, 8, giraffe);
    canvas.fill(150, 0, 2, 6, giraffe);
    canvas.fill(161, 0, 2, 6, giraffe);
    canvas.fill(160, 14, 3, 18, giraffe);
    canvas.fill(160, 31, 6, 3, giraffe);
    for (const [sx, sy] of [
      [152, 8], [156, 11], [158, 7], [161, 18], [161, 24],
    ] as const) canvas.set(sx, sy, spot);
    canvas.set(164, 33, Palette.black);
    // Firs.
    let x = 0;
    while (x < width) {
      if (!(x >= 140 && x <= 172)) {
        const h = generator.int(30, height);
        canvas.fill(x + 5, 0, 2, 6, Palette.brown);
        for (let dy = 0; dy < h - 4; dy++) {
          const half = Math.max(1, Math.trunc((h - 4 - dy) / 3));
          canvas.fill(x + 6 - half, 4 + dy, half * 2, 1, dy % 4 === 0 ? firLight : fir);
        }
      }
      x += generator.int(10, 20);
    }
    return canvas;
  },
};

function plainBuilding(canvas: PixelCanvas, x: number, w: number, h: number, generator: SeededGenerator): void {
  const wall = generator.bool() ? Palette.brick : Palette.grey;
  const trim = wall.equals(Palette.brick) ? Palette.brickDark : Palette.darkGrey;
  canvas.fill(x, 0, w, h, wall);
  canvas.fill(x, h - 2, w, 2, trim);
  canvas.fill(x, 0, 1, h, trim);
  for (let wy = 10; wy < h - 6; wy += 9) {
    for (let wx = x + 5; wx < x + w - 6; wx += 9) {
      const lit = generator.intUntil(0, 3) === 0;
      canvas.fill(wx, wy, 4, 5, lit ? Palette.window : Palette.black);
    }
  }
  canvas.fill(x + Math.trunc(w / 2) - 3, 0, 6, 8, Palette.black);
}

/** A whole block of bookstore: concrete upper floors, shop windows full of books,
 *  and a big red-and-white BOOKS sign on the front. Returns its width. */
function bookstore(canvas: PixelCanvas, x: number, generator: SeededGenerator): number {
  const w = 96;
  const h = 30;
  const concrete = new PixelColor(0xa4a49c);
  const trim = new PixelColor(0x74746c);
  const stone = new PixelColor(0xd8c8a0);
  const glass = new PixelColor(0x1c2430);
  canvas.fill(x, 0, w, h, concrete);
  canvas.fill(x, h - 2, w, 2, trim);
  canvas.fill(x, 0, 1, h, trim);
  // Upper floors.
  for (let wy = 14; wy < h - 3; wy += 5) {
    for (let wx = x + 4; wx < x + w - 4; wx += 6) canvas.fill(wx, wy, 4, 3, glass);
  }
  // The shop floor: stone, and big windows with rows of book spines inside.
  canvas.fill(x, 0, w, 12, stone);
  canvas.fill(x, 11, w, 1, new PixelColor(0xb82818));
  const spines = [
    new PixelColor(0xd82800), new PixelColor(0x0058f8), new PixelColor(0xf8b800), new PixelColor(0x00a844),
    new PixelColor(0xf0f0f0), new PixelColor(0x8c38c8), new PixelColor(0xf87800),
  ];
  for (const [left, right] of [
    [x + 3, x + 40],
    [x + 56, x + w - 3],
  ]) {
    canvas.fill(left!, 2, right! - left!, 8, glass);
    for (const shelfY of [3, 6]) {
      for (let bx = left! + 1; bx < right! - 1; bx++) {
        if (generator.intUntil(0, 5) === 0) continue;
        const tall = generator.int(2, 3);
        canvas.fill(bx, shelfY, 1, tall, generator.element(spines)!);
      }
    }
  }
  // The door, under the sign.
  canvas.fill(x + 43, 0, 10, 10, glass);
  canvas.fill(x + 47, 0, 2, 10, trim);
  // The sign: white with a red border and red letters, on the front of the building.
  const text = 'BOOKS';
  const signW = SignFont.width(text) + 8;
  const signH = 9;
  const signX = x + Math.trunc((w - signW) / 2);
  const signY = 16;
  canvas.fill(signX - 1, signY - 1, signW + 2, signH + 2, new PixelColor(0xb82818));
  canvas.fill(signX, signY, signW, signH, Palette.white);
  SignFont.draw(text, canvas, signX + Math.trunc(signW / 2), signY + 2, new PixelColor(0xc81810));
  return w;
}

/** Big Pink: the US Bancorp Tower, pink granite and rose glass in tall stripes,
 *  taller than the screen. Returns its width. */
function bigPink(canvas: PixelCanvas, x: number, height: number): number {
  const w = 44;
  const granite = new PixelColor(0xc8848c);
  const glass = new PixelColor(0x84444c);
  const light = new PixelColor(0xe0a4a8);
  canvas.fill(x, 0, w, height, granite);
  // Bevelled corners catch the light on one side and fall into shade on the other.
  canvas.fill(x, 0, 3, height, light);
  canvas.fill(x + w - 3, 0, 3, height, glass);
  for (let wx = x + 5; wx < x + w - 5; wx += 4) canvas.fill(wx, 10, 2, height - 10, glass);
  for (let wy = 13; wy < height; wy += 4) canvas.fill(x + 4, wy, w - 8, 1, granite);
  // A tall glass lobby at street level.
  canvas.fill(x + 8, 0, w - 16, 8, glass);
  canvas.fill(x + 8, 8, w - 16, 1, light);
  return w;
}

/** Montgomery Park: a long cream block with a tower in the middle, and the red
 *  MONTGOMERY PARK sign on a frame on the roof. Returns its width. */
function montgomeryPark(canvas: PixelCanvas, x: number): number {
  // Low and long, so the sign passes under the score along the top of the screen.
  const w = 140;
  const h = 18;
  const cream = new PixelColor(0xe8dcc0);
  const trim = new PixelColor(0xb0a48c);
  const window = new PixelColor(0x5c6c7c);
  canvas.fill(x, 0, w, h, cream);
  canvas.fill(x, h - 1, w, 1, trim);
  canvas.fill(x, 0, 1, h, trim);
  for (let wy = 4; wy < h - 3; wy += 3) {
    for (let wx = x + 3; wx < x + w - 3; wx += 3) canvas.fill(wx, wy, 2, 2, window);
  }
  // The tower.
  const towerW = 48;
  const towerH = 6;
  const towerX = x + Math.trunc((w - towerW) / 2);
  canvas.fill(towerX, h, towerW, towerH, cream);
  canvas.fill(towerX, h + towerH - 1, towerW, 1, trim);
  for (let wx = towerX + 3; wx < towerX + towerW - 3; wx += 3) canvas.fill(wx, h + 2, 2, 3, window);
  canvas.fill(x + Math.trunc(w / 2) - 4, 0, 8, 6, Palette.black);
  // The sign: red letters on a steel frame.
  const text = 'MONTGOMERY PARK';
  const signW = SignFont.width(text);
  const signX = x + Math.trunc((w - signW) / 2);
  const signY = h + towerH + 2;
  canvas.fill(signX, h + towerH, signW, 1, Palette.darkGrey);
  for (let px = signX + 2; px < signX + signW; px += 8) canvas.set(px, h + towerH + 1, Palette.darkGrey);
  SignFont.draw(text, canvas, x + Math.trunc(w / 2), signY, new PixelColor(0xe82818));
  return w;
}

/** Tiny 3 x 5 capitals for signs in the backdrops (M and N are wider so they read). */
const signGlyphs: ReadonlyMap<string, readonly string[]> = new Map([
  ['A', ['.#.', '#.#', '###', '#.#', '#.#']],
  ['B', ['##.', '#.#', '##.', '#.#', '##.']],
  ['C', ['###', '#..', '#..', '#..', '###']],
  ['H', ['#.#', '#.#', '###', '#.#', '#.#']],
  ['I', ['###', '.#.', '.#.', '.#.', '###']],
  ['U', ['#.#', '#.#', '#.#', '#.#', '###']],
  ['Z', ['###', '..#', '.#.', '#..', '###']],
  ['S', ['###', '#..', '###', '..#', '###']],
  ['D', ['##.', '#.#', '#.#', '#.#', '##.']],
  ['E', ['###', '#..', '##.', '#..', '###']],
  ['G', ['###', '#..', '#.#', '#.#', '###']],
  ['K', ['#.#', '#.#', '##.', '#.#', '#.#']],
  ['L', ['#..', '#..', '#..', '#..', '###']],
  ['M', ['#...#', '##.##', '#.#.#', '#...#', '#...#']],
  ['N', ['#..#', '##.#', '#.##', '#..#', '#..#']],
  ['O', ['###', '#.#', '#.#', '#.#', '###']],
  ['P', ['##.', '#.#', '##.', '#..', '#..']],
  ['R', ['##.', '#.#', '##.', '#.#', '#.#']],
  ['T', ['###', '.#.', '.#.', '.#.', '.#.']],
  ['Y', ['#.#', '#.#', '.#.', '.#.', '.#.']],
  [' ', ['..', '..', '..', '..', '..']],
]);

export const SignFont = {
  width(text: string): number {
    const widths = [...text].map((character) => signGlyphs.get(character)?.[0]?.length ?? 3);
    return widths.reduce((sum, width) => sum + width, 0) + Math.max(0, widths.length - 1);
  },

  /** Draws `text` centered on `centerX`, with its bottom at `y`. */
  draw(text: string, canvas: PixelCanvas, centerX: number, y: number, color: PixelColor): void {
    let x = centerX - Math.trunc(SignFont.width(text) / 2);
    for (const character of text) {
      const rows = signGlyphs.get(character);
      if (rows === undefined) {
        x += 4;
        continue;
      }
      canvas.draw(new PixelSprite(rows, new Map([['#', color]])), x, y);
      x += rows[0]!.length + 1;
    }
  },

  get allGlyphs(): ReadonlyMap<string, readonly string[]> {
    return signGlyphs;
  },
};

/** Spray paint for the skatepark walls. */
export const Graffiti = {
  /** Words in the big pixel font, outlined in black, with a few drips. */
  words(text: string, canvas: PixelCanvas, x: number, y: number, paint: PixelColor, generator: SeededGenerator): void {
    for (const [dx, dy] of [
      [-1, 0], [1, 0], [0, -1], [0, 1], [1, -1],
    ] as const) {
      PixelText.draw(text, canvas, x + dx, y + dy, Palette.black);
    }
    PixelText.draw(text, canvas, x, y, paint);
    // Drips run down from the bottom of a few letters.
    let cursor = x;
    for (const character of text.toUpperCase()) {
      const rows = PixelFont.glyph(character);
      const width = rows[0]?.length ?? 3;
      const bottom = rows[rows.length - 1]!;
      if (generator.intUntil(0, 2) === 0) {
        const columns = [...bottom].flatMap((value, index) => (value === '#' ? [index] : []));
        const column = generator.element(columns);
        if (column !== undefined) {
          const length = generator.int(1, 3);
          canvas.fill(cursor + column, y - length, 1, length, paint);
        }
      }
      cursor += width + PixelFont.gap;
    }
  },

  /** The circled A, with the A's legs breaking out of the bottom of the circle. */
  anarchy(canvas: PixelCanvas, x: number, y: number, paint: PixelColor): void {
    const centerX = x + 6;
    const centerY = y + 6;
    for (let step = 0; step < 64; step++) {
      const angle = (step / 64) * 2 * Math.PI;
      canvas.set(centerX + rounded(5 * Math.cos(angle)), centerY + rounded(5 * Math.sin(angle)), paint);
    }
    Landmarks.line(canvas, [x + 6, y + 12], [x + 1, y], paint);
    Landmarks.line(canvas, [x + 6, y + 12], [x + 11, y], paint);
    Landmarks.line(canvas, [x, y + 5], [x + 12, y + 5], paint);
  },

  /** A white skull with black eyes and teeth, outlined; crossbones behind if asked. */
  skull(canvas: PixelCanvas, x: number, y: number, crossbones: boolean): void {
    if (crossbones) {
      const bone = Palette.white;
      Landmarks.line(canvas, [x - 1, y], [x + 10, y + 9], bone);
      Landmarks.line(canvas, [x - 1, y + 9], [x + 10, y], bone);
      for (const [bx, by] of [
        [x - 2, y], [x - 2, y + 9], [x + 10, y], [x + 10, y + 9],
      ]) {
        canvas.fill(bx!, by! - 1, 2, 2, bone);
      }
    }
    const rows = [
      '..wwwww..',
      '.wwwwwww.',
      'wwwwwwwww',
      'wkkwwwkkw',
      'wkkwwwkkw',
      'wwwwkwwww',
      '.wwwwwww.',
      '..wkwkw..',
      '..wwwww..',
    ];
    const outline = new PixelSprite(
      rows,
      new Map([
        ['w', Palette.black],
        ['k', Palette.black],
      ]),
    );
    for (const [dx, dy] of [
      [-1, 0], [1, 0], [0, -1], [0, 1],
    ] as const) canvas.draw(outline, x + dx, y + dy);
    canvas.draw(
      new PixelSprite(
        rows,
        new Map([
          ['w', Palette.white],
          ['k', Palette.black],
        ]),
      ),
      x,
      y,
    );
  },

  /** A quick tag: a wiggly scrawl of paint. */
  scribble(canvas: PixelCanvas, x: number, paint: PixelColor, generator: SeededGenerator): void {
    const w = generator.int(14, 18);
    for (let column = 0; column < w; column++) {
      const h = generator.int(3, 8);
      const lift = generator.int(0, 2);
      canvas.fill(x + column, 4 + lift, 1, h, paint);
    }
    canvas.fill(x, 3, w, 1, paint.darker());
  },
};
