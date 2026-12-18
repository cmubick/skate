//
//  UIArt.ts
//
//  The menus' little pictures: the tip jar, the music and sound icons, the
//  padlock, button boxes and panels. Ported from android/.../art/UIArt.kt
//  (itself from `UIArt` in skate/UI/Menus.swift).
//

import { Palette, PixelCanvas, PixelColor, PixelSprite } from './PixelArt';

function icon(rows: readonly string[], on: boolean): PixelCanvas {
  const canvas = new PixelCanvas(7, 7);
  canvas.draw(new PixelSprite(rows, new Map([['#', on ? Palette.white : new PixelColor(0x9c9c9c)]])), 0, 0);
  if (!on) {
    // A red slash from corner to corner.
    for (let i = 0; i < 7; i++) canvas.set(i, 6 - i, Palette.red);
  }
  return canvas;
}

export const UIArt = {
  /** A glass tip jar with coins in it. */
  tipJar(): PixelCanvas {
    return new PixelSprite(
      [
        '.lllllll.',
        '..lllll..',
        '.g.....g.',
        'g.......g',
        'g...o...g',
        'g..ooo..g',
        'g.ooooo.g',
        'gooooooog',
        '.ggggggg.',
      ],
      new Map([
        ['l', Palette.lightGrey],
        ['g', new PixelColor(0x9cd0f8)],
        ['o', Palette.yellow],
      ]),
    ).canvas();
  },

  /** A music note, crossed out in red when music is off. */
  musicIcon(on: boolean): PixelCanvas {
    return icon(
      [
        '....###',
        '....#.#',
        '....#.#',
        '....#..',
        '..###..',
        '.####..',
        '..##...',
      ],
      on,
    );
  },

  /** A speaker with sound coming out, crossed out in red when sound is off. */
  soundIcon(on: boolean): PixelCanvas {
    return icon(
      on
        ? [
            '...#...',
            '..##.#.',
            '####..#',
            '####.##',
            '####..#',
            '..##.#.',
            '...#...',
          ]
        : [
            '...#...',
            '..##...',
            '####...',
            '####...',
            '####...',
            '..##...',
            '...#...',
          ],
      on,
    );
  },

  /** A little padlock, for things in the full game. */
  padlock(): PixelCanvas {
    return new PixelSprite(
      [
        '..###..',
        '.#...#.',
        '.#...#.',
        '#######',
        '###.###',
        '###.###',
        '#######',
      ],
      new Map([['#', Palette.yellow]]),
    ).canvas();
  },

  /** A rounded box with a light rim. */
  box(width: number, height: number, fill: PixelColor): PixelCanvas {
    const canvas = new PixelCanvas(width, height);
    canvas.fill(1, 0, width - 2, height, Palette.black);
    canvas.fill(0, 1, width, height - 2, Palette.black);
    canvas.fill(1, 1, width - 2, height - 2, fill);
    canvas.fill(1, height - 2, width - 2, 1, new PixelColor(0xfcfcfc, 90));
    return canvas;
  },

  /** A see-through dark panel to sit text on. */
  panel(width: number, height: number): PixelCanvas {
    const canvas = new PixelCanvas(width, height);
    canvas.fill(1, 0, width - 2, height, new PixelColor(0x000000, 150));
    canvas.fill(0, 1, width, height - 2, new PixelColor(0x000000, 150));
    return canvas;
  },
};
