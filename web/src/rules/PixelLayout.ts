//
//  PixelLayout.ts
//
//  Works out how big the game is in its own pixels, and how big a frame to show
//  it in. Ported from android/rules/.../PixelLayout.kt (itself from the bottom of
//  skate/GameViewController.swift).
//
//  The game is at least 180 x 96 pixels: big, chunky pixels so the skater and the
//  street fill the screen. Each game pixel is drawn as the largest whole number of
//  screen pixels that still fits that (11 on a 2400 x 1080 phone, giving 218 x 98),
//  and any room left over shows more of the street to the right and more sky above.
//

import { idiv, rounded, toInt } from './SwiftMath';

export class Size {
  constructor(readonly width: number, readonly height: number) {}
  equals(other: Size): boolean { return this.width === other.width && this.height === other.height; }
}

export class Rect {
  constructor(readonly x: number, readonly y: number, readonly width: number, readonly height: number) {}
  get minX(): number { return this.x; }
  get minY(): number { return this.y; }
  get maxX(): number { return this.x + this.width; }
  get maxY(): number { return this.y + this.height; }
  get midX(): number { return this.x + this.width / 2; }
  get midY(): number { return this.y + this.height / 2; }

  offsetBy(dx: number, dy: number): Rect { return new Rect(this.x + dx, this.y + dy, this.width, this.height); }
  insetBy(dx: number, dy: number): Rect {
    return new Rect(this.x + dx, this.y + dy, this.width - 2 * dx, this.height - 2 * dy);
  }
  contains(px: number, py: number): boolean {
    return px >= this.minX && px < this.maxX && py >= this.minY && py < this.maxY;
  }
  equals(other: Rect): boolean {
    return this.x === other.x && this.y === other.y && this.width === other.width && this.height === other.height;
  }
}

/**
 * `viewSize` is in points and `screenScale` is screen pixels per point. In the
 * browser that's CSS pixels and `devicePixelRatio`.
 */
export class PixelLayout {
  static readonly minimumSize = new Size(180.0, 96.0);

  /** Screen pixels per game pixel. */
  readonly scale: number;

  /** The game's size in game pixels. */
  readonly gameSize: Size;

  /** Where the game view goes, in points, centered in the screen. */
  readonly frame: Rect;

  get pointsPerPixel(): number { return this.frame.width / this.gameSize.width; }

  constructor(readonly viewSize: Size, readonly screenScale: number) {
    const pixelWidth = toInt(rounded(viewSize.width * screenScale));
    const pixelHeight = toInt(rounded(viewSize.height * screenScale));
    const fitWidth = idiv(pixelWidth, toInt(PixelLayout.minimumSize.width));
    const fitHeight = idiv(pixelHeight, toInt(PixelLayout.minimumSize.height));
    this.scale = Math.max(1, Math.min(fitWidth, fitHeight));
    const width = Math.max(1, idiv(pixelWidth, this.scale));
    const height = Math.max(1, idiv(pixelHeight, this.scale));
    this.gameSize = new Size(width, height);
    const size = new Size((width * this.scale) / screenScale, (height * this.scale) / screenScale);
    this.frame = new Rect(
      rounded((viewSize.width - size.width) / 2 * screenScale) / screenScale,
      rounded((viewSize.height - size.height) / 2 * screenScale) / screenScale,
      size.width, size.height,
    );
  }
}
