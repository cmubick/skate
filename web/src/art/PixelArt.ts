//
//  PixelArt.ts
//
//  The palette, and everything the game draws, made in code from little
//  strings of pixels. Ported from android/.../art/PixelArt.kt (itself from
//  skate/UI/PixelArt.swift).
//
//  Plain TypeScript with no browser in it, so the tests can check every picture
//  against the iOS one in Node. The renderer turns a canvas into something it can
//  draw with `toImageData()` / `rgba()`.
//

import { ColorChoice } from '../rules/Characters';
import { PixelFont } from '../rules/PixelFont';

// Colors

/**
 * A color, 0-255 per channel, not premultiplied. Kotlin's data class: compare with
 * `equals`, and use `key` (the color as one unsigned ARGB number, unique per color)
 * where the Kotlin uses a color as a map key.
 *
 * `new PixelColor(r, g, b, a = 255)`, `new PixelColor(hex, alpha = 255)` and
 * `new PixelColor(choice)` match the Kotlin's three constructors.
 */
export class PixelColor {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly a: number;

  constructor(r: number, g: number, b: number, a?: number);
  constructor(hex: number, alpha?: number);
  constructor(choice: ColorChoice);
  constructor(first: number | ColorChoice, second?: number, b?: number, a?: number) {
    if (typeof first !== 'number') {
      // From a ColorChoice.
      const hex = first.hex;
      this.r = (hex >> 16) & 0xff;
      this.g = (hex >> 8) & 0xff;
      this.b = hex & 0xff;
      this.a = 255;
    } else if (b === undefined) {
      // From a hex number, with an optional alpha.
      this.r = (first >> 16) & 0xff;
      this.g = (first >> 8) & 0xff;
      this.b = first & 0xff;
      this.a = second ?? 255;
    } else {
      this.r = first;
      this.g = second ?? 0;
      this.b = b;
      this.a = a ?? 255;
    }
  }

  /** The same color in shadow. */
  darker(amount = 0.65): PixelColor {
    return new PixelColor(Math.trunc(this.r * amount), Math.trunc(this.g * amount), Math.trunc(this.b * amount), this.a);
  }

  /** As Android stores it: alpha, red, green, blue in one (signed, 32-bit) Int. */
  get argb(): number {
    return (this.a << 24) | (this.r << 16) | (this.g << 8) | this.b;
  }

  /** A stable key for maps and sets: the ARGB as an unsigned number. Equal colors have equal keys. */
  get key(): number {
    return this.argb >>> 0;
  }

  /** Kotlin's data-class `==`. */
  equals(other: PixelColor | undefined | null): boolean {
    return !!other && this.r === other.r && this.g === other.g && this.b === other.b && this.a === other.a;
  }

  static readonly clear = new PixelColor(0, 0);
}

/** One fixed palette for the whole game, NES style. Shared with the Angie game later. */
export const Palette = {
  black: new PixelColor(0x101010),
  white: new PixelColor(0xfcfcfc),
  lightGrey: new PixelColor(0xbcbcbc),
  grey: new PixelColor(0x7c7c7c),
  darkGrey: new PixelColor(0x545454),
  asphalt: new PixelColor(0x3c3c3c),

  sky: new PixelColor(0x6888fc),
  farCity: new PixelColor(0x4c5cb8),
  farCityLight: new PixelColor(0x8ca4fc),
  window: new PixelColor(0xf8d878),
  brick: new PixelColor(0x883c24),
  brickDark: new PixelColor(0x5c2414),

  yellow: new PixelColor(0xf8b800),
  gold: new PixelColor(0xac7c00),
  orange: new PixelColor(0xf83800),
  red: new PixelColor(0xd82800),
  blue: new PixelColor(0x0058f8),
  denim: new PixelColor(0x24489c),
  green: new PixelColor(0x00a844),
  darkGreen: new PixelColor(0x005800),
  brown: new PixelColor(0x7c3c00),
  hair: new PixelColor(0x503000),
  skin: new PixelColor(0xe4a06c),

  /** A dark brown line around faces, so heads read as heads. */
  outline: new PixelColor(0x6c2c10),
  shirt: new PixelColor(0x1c1c1c),
  khaki: new PixelColor(0xc8a870),
  khakiDark: new PixelColor(0x907444),
  steel: new PixelColor(0xa4e4fc),

  /** A see-through dark for shadows on the ground. */
  shadow: new PixelColor(0x000000, 90),
} as const;

// Canvas

/**
 * A small picture. `y` counts up from the bottom, as in SpriteKit. Pixels are
 * kept top row first as ARGB Ints (not premultiplied), exactly as the Android port
 * keeps them; `rgba()` / `toImageData()` turn them into what a browser canvas wants.
 */
export class PixelCanvas {
  readonly width: number;
  readonly height: number;
  readonly pixels: Int32Array;

  constructor(width: number, height: number, fill: PixelColor = PixelColor.clear) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.pixels = new Int32Array(this.width * this.height);
    if (!fill.equals(PixelColor.clear)) this.fill(0, 0, this.width, this.height, fill);
  }

  set(x: number, y: number, color: PixelColor): void {
    if (x < 0 || x >= this.width || y < 0 || y >= this.height || color.a <= 0) return;
    this.pixels[(this.height - 1 - y) * this.width + x] = color.argb;
  }

  /** The pixel at (x, y), counting up from the bottom, as a signed ARGB Int. */
  get(x: number, y: number): number {
    return this.pixels[(this.height - 1 - y) * this.width + x]!;
  }

  fill(x: number, y: number, width: number, height: number, color: PixelColor): void {
    for (let row = y; row < y + Math.max(0, height); row++) {
      for (let column = x; column < x + Math.max(0, width); column++) this.set(column, row, color);
    }
  }

  /** Makes pixels see-through again. */
  erase(x: number, y: number, width: number, height: number): void {
    for (let row = Math.max(0, y); row < Math.min(this.height, y + Math.max(0, height)); row++) {
      for (let column = Math.max(0, x); column < Math.min(this.width, x + Math.max(0, width)); column++) {
        this.pixels[(this.height - 1 - row) * this.width + column] = 0;
      }
    }
  }

  /**
   * Draws another canvas with its bottom-left corner at (x, y); see-through pixels are
   * skipped. Or draws a sprite with its bottom-left corner at (x, y), mirrored if asked.
   * (The Kotlin has these as two overloads.)
   */
  draw(other: PixelCanvas | PixelSprite, x: number, y: number, mirrored = false): void {
    if (other instanceof PixelSprite) {
      this.drawSprite(other, x, y, mirrored);
      return;
    }
    for (let row = 0; row < other.height; row++) {
      for (let column = 0; column < other.width; column++) {
        const px = x + column;
        const py = y + row;
        if (px < 0 || px >= this.width || py < 0 || py >= this.height) continue;
        const color = other.pixels[(other.height - 1 - row) * other.width + column]!;
        if (color >>> 24 === 0) continue;
        this.pixels[(this.height - 1 - py) * this.width + px] = color;
      }
    }
  }

  private drawSprite(sprite: PixelSprite, x: number, y: number, mirrored: boolean): void {
    sprite.rows.forEach((row, rowIndex) => {
      const py = y + sprite.height - 1 - rowIndex;
      for (let columnIndex = 0; columnIndex < row.length; columnIndex++) {
        const color = sprite.colors.get(row[columnIndex]!);
        if (color === undefined) continue;
        const px = mirrored ? x + sprite.width - 1 - columnIndex : x + columnIndex;
        this.set(px, py, color);
      }
    });
  }

  /** For the browser: RGBA bytes, not premultiplied, top row first (what `ImageData` holds). */
  rgba(): Uint8ClampedArray<ArrayBuffer> {
    const bytes = new Uint8ClampedArray(this.pixels.length * 4);
    for (let index = 0; index < this.pixels.length; index++) {
      const argb = this.pixels[index]!;
      bytes[index * 4] = (argb >> 16) & 0xff;
      bytes[index * 4 + 1] = (argb >> 8) & 0xff;
      bytes[index * 4 + 2] = argb & 0xff;
      bytes[index * 4 + 3] = argb >>> 24;
    }
    return bytes;
  }

  /** For the browser: the picture as an `ImageData`, ready for `putImageData` or `createImageBitmap`. */
  toImageData(): ImageData {
    return new ImageData(this.rgba(), this.width, this.height);
  }
}

/** A sprite drawn as rows of characters, top row first. Each character is looked up
 *  in `colors`; anything not in it (like ".") is see-through. Short rows are padded. */
export class PixelSprite {
  readonly width: number;
  readonly rows: readonly string[];

  constructor(
    rows: readonly string[],
    readonly colors: ReadonlyMap<string, PixelColor>,
  ) {
    this.width = rows.reduce((widest, row) => Math.max(widest, row.length), 0);
    this.rows = rows.map((row) => row.padEnd(this.width, '.'));
  }

  get height(): number {
    return this.rows.length;
  }

  canvas(mirrored = false): PixelCanvas {
    const canvas = new PixelCanvas(this.width, this.height);
    canvas.draw(this, 0, 0, mirrored);
    return canvas;
  }
}

// Text

function glyphSprite(character: string, ink: PixelColor): PixelSprite {
  return new PixelSprite(
    PixelFont.glyph(character).map((row) => row.replaceAll('#', 'x')),
    new Map([['x', ink]]),
  );
}

/** Text in several colors side by side: (text, color) pairs. */
export type TextRun = readonly [string, PixelColor];

export const PixelText = {
  /**
   * The text drawn in `color` with a dark drop shadow, so it reads over anything.
   * Or, given runs, text in several colors side by side, each with the drop shadow:
   * say, found letters in gold and missing ones in grey. (Two overloads in the Kotlin.)
   */
  canvas(text: string | readonly TextRun[], color: PixelColor = Palette.white): PixelCanvas {
    if (typeof text !== 'string') return runsCanvas(text);
    const upper = text.toUpperCase();
    // The shadow sits straight below each letter, so it never fills the gap between them.
    const canvas = new PixelCanvas(PixelFont.width(upper), PixelFont.glyphHeight + 1);
    for (const [pass, ink] of [
      [1, Palette.black],
      [0, color],
    ] as const) {
      let x = 0;
      for (const character of upper) {
        canvas.draw(glyphSprite(character, ink), x, 1 - pass);
        x += PixelFont.glyph(character)[0]!.length + PixelFont.gap;
      }
    }
    return canvas;
  },

  /** Draws text into a canvas, with no shadow. */
  draw(text: string, canvas: PixelCanvas, x: number, y: number, color: PixelColor): void {
    let cursor = x;
    for (const character of text.toUpperCase()) {
      canvas.draw(glyphSprite(character, color), cursor, y);
      cursor += PixelFont.glyph(character)[0]!.length + PixelFont.gap;
    }
  },
};

function runsCanvas(runs: readonly TextRun[]): PixelCanvas {
  const text = runs.map((run) => run[0]).join('');
  const canvas = new PixelCanvas(PixelFont.width(text), PixelFont.glyphHeight + 1);
  for (const pass of [1, 0]) {
    let x = 0;
    for (const [part, color] of runs) {
      PixelText.draw(part, canvas, x, 1 - pass, pass === 1 ? Palette.black : color);
      x += PixelFont.width(part) + PixelFont.gap;
    }
  }
  return canvas;
}
