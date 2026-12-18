//
//  PixelScene.ts
//
//  The pieces every scene shares: a base scene that knows the safe area, pixel
//  buttons and labels, and the scrolling backdrop strips. Ported from
//  android/.../game/PixelScene.kt (itself from the top of skate/UI/Menus.swift
//  and the bottom of skate/GameScene.swift).
//
//  Web: the scenes can also be worked with the keyboard. In the menus and on the
//  pause and results screens the arrow keys move a yellow focus ring between the
//  buttons and Space or Enter presses the one it's on. GameScene turns keys into
//  gestures during a run.
//

import { Palette, PixelColor, PixelText, type TextRun } from '../art/PixelArt';
import { UIArt } from '../art/UIArt';
import { Haptics } from '../haptics/Haptics';
import type { City } from '../rules/Cities';
import type { GameKey } from '../rules/Keys';
import type { Level } from '../rules/Level';
import { PixelFont } from '../rules/PixelFont';
import { Rect, Size } from '../rules/PixelLayout';
import { idiv, rounded, toInt } from '../rules/SwiftMath';
import { Sound, Sounds } from '../sound/Sounds';
import type { Page } from './MenuScene';
import { Insets, Node, SpriteNode, texture, type Texture, type Touch } from './Scene';

/** Moves between the menus and the game. The game view does this. */
export interface SceneRouter {
  showMenu(page: Page): void;
  play(level: Level, city: City): void;
}

/** A scene sized in game pixels that keeps its controls inside the safe area. */
export abstract class PixelScene extends Node {
  private _size: Size;

  constructor(size: Size) {
    super();
    this._size = size;
  }

  get size(): Size {
    return this._size;
  }

  set size(value: Size) {
    if (this._size.width !== value.width || this._size.height !== value.height) {
      this._size = value;
      this.layoutScene();
    }
  }

  router?: SceneRouter;

  /** The color behind everything. */
  backgroundColor: PixelColor = Palette.black;

  /** What the screen is looking at, if not the scene's bottom-left corner. */
  camera?: Node;

  private _isShowing = false;

  /** True once the scene is on screen (SpriteKit's `view != nil`). */
  get isShowing(): boolean {
    return this._isShowing;
  }

  private _safeInsets: Insets = Insets.zero;

  /** The screen's safe area, in screen pixels. */
  get safeInsets(): Insets {
    return this._safeInsets;
  }

  set safeInsets(value: Insets) {
    if (!this._safeInsets.equals(value)) {
      this._safeInsets = value;
      this.layoutScene();
    }
  }

  private _pointsPerPixel = 1.0;

  /** How many screen pixels one game pixel takes up (iOS: points per pixel). */
  get pointsPerPixel(): number {
    return this._pointsPerPixel;
  }

  set pointsPerPixel(value: number) {
    if (this._pointsPerPixel !== value) {
      this._pointsPerPixel = value;
      this.layoutScene();
    }
  }

  private _screenPixelsPerPixel = 1;

  /** How many screen pixels one game pixel takes up (11 on a 2400 x 1080 phone). */
  get screenPixelsPerPixel(): number {
    return this._screenPixelsPerPixel;
  }

  set screenPixelsPerPixel(value: number) {
    if (this._screenPixelsPerPixel !== value) {
      this._screenPixelsPerPixel = value;
      this.layoutScene();
    }
  }

  /** The safe area in game pixels, with the origin at the bottom left of the screen. */
  get safeFrame(): Rect {
    const ppp = Math.max(this.pointsPerPixel, 0.01);
    const left = Math.max(4.0, rounded(this.safeInsets.left / ppp) + 2);
    const right = Math.max(4.0, rounded(this.safeInsets.right / ppp) + 2);
    const top = Math.max(3.0, rounded(this.safeInsets.top / ppp) + 2);
    const bottom = Math.max(2.0, rounded(this.safeInsets.bottom / ppp));
    return new Rect(left, bottom, this.size.width - left - right, this.size.height - top - bottom);
  }

  /** Called once, when the scene first goes on screen. */
  moveToView(): void {
    if (this._isShowing) return;
    this._isShowing = true;
    this.didMove();
  }

  protected didMove(): void {}

  /** Put things in place for the current size and safe area. */
  layoutScene(): void {}

  /** Called every frame, before actions run. `currentTime` is in seconds. */
  update(_currentTime: number): void {}

  touchBegan(_touch: Touch): void {}
  touchMoved(_touch: Touch): void {}
  touchEnded(_touch: Touch): void {}
  touchCancelled(_touch: Touch): void {}

  /** The back button (Escape on the web). False when there's nowhere to go back to. */
  back(): boolean {
    return false;
  }

  /** The app is going into the background. */
  willResignActive(): void {}

  // Web: the keyboard. Repeats from a key held down are dropped before here.

  private focusedButton?: PixelButton;

  /** The buttons the arrow keys move between, the one Space or Enter presses
   *  first (with nothing focused) first. None by default. */
  protected focusables(): PixelButton[] {
    return [];
  }

  /** The button with the focus ring, if it's still one of the focusables. */
  protected get focused(): PixelButton | undefined {
    const button = this.focusedButton;
    if (button && this.focusables().includes(button)) return button;
    return undefined;
  }

  protected setFocus(button: PixelButton | undefined): void {
    if (this.focusedButton === button) return;
    if (this.focusedButton) this.focusedButton.isFocused = false;
    this.focusedButton = button;
    if (button) button.isFocused = true;
  }

  /** A key went down. By default, menu focus: arrows move it, Space and Enter press. */
  keyDown(key: GameKey, _time: number): void {
    this.focusKey(key);
  }

  keyUp(_key: GameKey, _time: number): void {}

  /** Moves the focus or presses the focused button. True if the key did something. */
  protected focusKey(key: GameKey): boolean {
    const options = this.focusables();
    const current = this.focused;
    if (!current && this.focusedButton) this.setFocus(undefined);
    if (key === 'action' || key === 'enter') {
      const button = current ?? options[0];
      if (!button) return false;
      this.pressButton(button);
      return true;
    }
    if (options.length === 0) return false;
    if (!current) {
      this.setFocus(options[0]);
      return true;
    }
    const next = PixelScene.nearestInDirection(current, options, key);
    if (next) this.setFocus(next);
    return true;
  }

  /** What a tap on the button does: the pop, the tap, then its action. */
  protected pressButton(button: PixelButton): void {
    Sounds.play(Sound.Pop);
    Haptics.pop(false);
    button.action();
  }

  /** Where the focused button's center is in the scene, if the focus is in use. */
  protected focusCenter(): [number, number] | undefined {
    const button = this.focusedButton;
    return button ? button.centerInScene() : undefined;
  }

  /** After the buttons are rebuilt: the focus goes to `preferred`, or the button
   *  nearest where it was; or nowhere if the focus wasn't in use. */
  protected restoreFocus(center: [number, number] | undefined, preferred?: PixelButton): void {
    const old = this.focusedButton;
    this.focusedButton = undefined;
    if (old) old.isFocused = false;
    if (!center) return;
    const options = this.focusables();
    if (preferred && options.includes(preferred)) {
      this.setFocus(preferred);
      return;
    }
    let best: PixelButton | undefined;
    let bestDistance = Number.MAX_VALUE;
    for (const button of options) {
      const [x, y] = button.centerInScene();
      const distance = Math.hypot(x - center[0], y - center[1]);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = button;
      }
    }
    this.setFocus(best);
  }

  /** The nearest button whose center lies that way from `from`'s: ones within 45
   *  degrees of straight ahead first, then any further round. */
  private static nearestInDirection(from: PixelButton, options: PixelButton[], key: GameKey): PixelButton | undefined {
    const [fx, fy] = from.centerInScene();
    let best: PixelButton | undefined;
    let bestScore = Number.MAX_VALUE;
    for (const button of options) {
      if (button === from) continue;
      const [x, y] = button.centerInScene();
      const dx = x - fx;
      const dy = y - fy;
      let ahead: number;
      let aside: number;
      switch (key) {
        case 'left':
          ahead = -dx;
          aside = Math.abs(dy);
          break;
        case 'right':
          ahead = dx;
          aside = Math.abs(dy);
          break;
        case 'up':
          ahead = dy;
          aside = Math.abs(dx);
          break;
        case 'down':
          ahead = -dy;
          aside = Math.abs(dx);
          break;
        default:
          return undefined;
      }
      if (ahead < 0.5) continue;
      // Anything within 45 degrees of straight ahead comes before anything further round.
      const score = ahead + aside * 2 + (aside > ahead ? 10_000 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = button;
      }
    }
    return best;
  }
}

/** A line of pixel-font text. Hidden while it has no text. */
export class PixelLabel extends SpriteNode {
  constructor(anchorX: number, anchorY: number) {
    super();
    this.anchor(anchorX, anchorY);
    this.isHidden = true;
  }

  private _text = '';

  get text(): string {
    return this._text;
  }

  set text(value: string) {
    if (value !== this._text) {
      this._text = value;
      this.redraw();
    }
  }

  private _ink: PixelColor = Palette.white;

  get ink(): PixelColor {
    return this._ink;
  }

  set ink(value: PixelColor) {
    if (!value.equals(this._ink)) {
      this._ink = value;
      this.redraw();
    }
  }

  private redraw(): void {
    if (this._text.length === 0) {
      this.isHidden = true;
      return;
    }
    this.show(TextTextures.texture(this._text, this._ink));
    this.isHidden = false;
  }
}

/** Text pictures, kept so the same text isn't drawn again every frame. */
export const TextTextures = {
  cache: new Map<string, Texture>(),

  /**
   * The text drawn in `color` with a dark drop shadow, so it reads over anything.
   * Or, given runs, text in several colors side by side (not kept). Two overloads in the Kotlin.
   */
  texture(text: string | readonly TextRun[], color: PixelColor = Palette.white): Texture {
    if (typeof text !== 'string') return texture(PixelText.canvas(text));
    const key = `${text.toUpperCase()}|${color.r},${color.g},${color.b}`;
    const cached = this.cache.get(key);
    if (cached) return cached;
    const made = texture(PixelText.canvas(text, color));
    if (this.cache.size > 200) this.cache.clear();
    this.cache.set(key, made);
    return made;
  },
};

/** Button boxes, kept: the menus rebuild their buttons whenever anything changes. */
const boxes = new Map<string, Texture>();

/** A tappable box with a pixel-font label. */
export class PixelButton extends Node {
  private _isEnabled = true;

  get isEnabled(): boolean {
    return this._isEnabled;
  }

  set isEnabled(value: boolean) {
    this._isEnabled = value;
    this.alpha = value ? 1.0 : 0.4;
  }

  private readonly box = new SpriteNode();
  private readonly label = new PixelLabel(0.0, 0.0);

  /** A picture instead of text, for the music and sound buttons. */
  private readonly iconNode = new SpriteNode();
  private readonly minWidth: number;
  private readonly color: PixelColor;

  // Web: the keyboard focus ring, a yellow line just outside the box.
  private readonly ring: SpriteNode[] = [];
  private _isFocused = false;

  constructor(
    text: string,
    minWidth = 0.0,
    color: PixelColor = new PixelColor(0x24308c),
    public action: () => void,
  ) {
    super();
    this.box.anchor(0.0, 0.0);
    this.iconNode.anchor(0.0, 0.0);
    this.minWidth = toInt(minWidth);
    this.color = color;
    this.addChild(this.box);
    this.label.z = 1.0;
    this.addChild(this.label);
    this.iconNode.z = 1.0;
    this.addChild(this.iconNode);
    this.label.text = text;
    this.redraw();
  }

  get text(): string {
    return this.label.text;
  }

  set text(value: string) {
    this.label.text = value;
    this.redraw();
  }

  /** Web: whether the keyboard focus is on this button (drawn as a yellow ring). */
  get isFocused(): boolean {
    return this._isFocused;
  }

  set isFocused(value: boolean) {
    if (value === this._isFocused) return;
    this._isFocused = value;
    this.placeRing();
  }

  setIcon(icon: Texture): void {
    this.iconNode.show(icon);
    this.redraw();
  }

  private redraw(): void {
    // Everything on whole pixels, so the text stays sharp.
    const iconWidth = this.iconNode.texture === undefined ? 0 : toInt(this.iconNode.width);
    const textWidth = iconWidth > 0 ? iconWidth : PixelFont.width(this.label.text);
    const width = Math.max(this.minWidth, textWidth + (iconWidth > 0 ? 6 : 8));
    const height = PixelFont.glyphHeight + 6;
    const key = `${width},${height},${this.color.key}`;
    let boxTexture = boxes.get(key);
    if (!boxTexture) {
      boxTexture = texture(UIArt.box(width, height, this.color));
      boxes.set(key, boxTexture);
    }
    this.box.show(boxTexture);
    this.box.position(-idiv(width, 2), -idiv(height, 2));
    this.label.position(-idiv(width, 2) + idiv(width - textWidth, 2), -idiv(height, 2) + 2);
    this.label.isHidden = iconWidth > 0 || this.label.text.length === 0;
    this.iconNode.position(
      -idiv(width, 2) + idiv(width - iconWidth, 2),
      -idiv(height, 2) + idiv(height - toInt(this.iconNode.height), 2),
    );
    this.placeRing();
  }

  /** Web: the focus ring, around the box as it is now. */
  private placeRing(): void {
    if (!this._isFocused) {
      for (const side of this.ring) side.removeFromParent();
      this.ring.length = 0;
      return;
    }
    if (this.ring.length === 0) {
      for (let index = 0; index < 4; index++) {
        const side = SpriteNode.rect(Palette.yellow, 1, 1);
        side.anchor(0.0, 0.0);
        side.z = 2.0;
        this.addChild(side);
        this.ring.push(side);
      }
    }
    const left = this.box.x - 1;
    const bottom = this.box.y - 1;
    const width = this.box.width + 2;
    const height = this.box.height + 2;
    const [below, above, leftSide, rightSide] = this.ring;
    below!.size(width, 1);
    below!.position(left, bottom);
    above!.size(width, 1);
    above!.position(left, bottom + height - 1);
    leftSide!.size(1, height);
    leftSide!.position(left, bottom);
    rightSide!.size(1, height);
    rightSide!.position(left + width - 1, bottom);
  }

  /** The box, in the button's parent's coordinates. */
  get frame(): Rect {
    return new Rect(this.x + this.box.x, this.y + this.box.y, this.box.width, this.box.height);
  }

  /** Web: the middle of the box, in the scene (for moving the keyboard focus). */
  centerInScene(): [number, number] {
    const frame = this.frame;
    const parent = this.parent;
    return parent ? parent.convertToScene(frame.midX, frame.midY) : [frame.midX, frame.midY];
  }

  /** True if the point is on the button, with a little extra room for fingers.
   *  The point is in the button's parent's coordinates. */
  hit(px: number, py: number): boolean {
    if (!this.isEnabled || this.isHidden || this.parent === undefined) return false;
    return this.frame.insetBy(-3.0, -3.0).contains(px, py);
  }

  /** The same, for a point in the scene (for buttons inside a scaled-down group). */
  hitInScene(sceneX: number, sceneY: number): boolean {
    const parent = this.parent;
    if (!parent) return false;
    const [px, py] = parent.convertFromScene(sceneX, sceneY);
    return this.hit(px, py);
  }

  /** A square button with a picture on it. */
  static icon(icon: Texture, color: PixelColor = new PixelColor(0x24308c), action: () => void): PixelButton {
    const button = new PixelButton('', 0.0, color, action);
    button.setIcon(icon);
    return button;
  }
}

/** A row of one texture, repeated across the screen and scrolled at a fraction of
 *  the camera's speed so far-off things move slower. */
export class ParallaxStrip {
  readonly node = new Node();
  private readonly tiles: SpriteNode[] = [];

  constructor(
    private readonly texture: Texture,
    private readonly factor: number,
    private readonly y: number,
    z: number,
  ) {
    this.node.z = z;
  }

  private get tileWidth(): number {
    return this.texture.width;
  }

  layout(viewWidth: number): void {
    const needed = toInt(Math.ceil(viewWidth / this.tileWidth)) + 1;
    while (this.tiles.length < needed) {
      const tile = new SpriteNode(this.texture);
      tile.anchor(0.0, 0.0);
      this.node.addChild(tile);
      this.tiles.push(tile);
    }
  }

  update(cameraLeft: number): void {
    const width = this.tileWidth;
    const scrolled = cameraLeft * this.factor;
    const offset = ((scrolled % width) + width) % width;
    this.tiles.forEach((tile, index) => {
      tile.position(rounded(cameraLeft - offset + index * width), this.y);
    });
  }
}
