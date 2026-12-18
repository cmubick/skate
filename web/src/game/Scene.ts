//
//  Scene.ts
//
//  A small stand-in for the parts of SpriteKit the iOS game uses, so the
//  scenes can be ported line for line: nodes in a tree with a position, a
//  depth (z), a scale and an alpha; sprites with a picture or a plain color;
//  a camera; and the handful of actions the game runs (move, fade, wait,
//  run some code, remove, in sequence, together or repeated).
//  Ported from android/app/.../game/Scene.kt.
//
//  Coordinates are in game pixels with the origin at the bottom left and y
//  going up, as in SpriteKit. GameView.ts draws the tree onto the page.
//

import type { PixelCanvas, PixelColor } from '../art/PixelArt';

/** A picture the screen can draw: a canvas turned into a browser image, once, the first time it's drawn. */
export class Texture {
  readonly width: number;
  readonly height: number;
  private image?: HTMLCanvasElement | OffscreenCanvas;

  constructor(private readonly canvas: PixelCanvas) {
    this.width = canvas.width;
    this.height = canvas.height;
  }

  /** The picture as something `drawImage` takes. */
  get source(): HTMLCanvasElement | OffscreenCanvas {
    if (!this.image) {
      const image =
        typeof OffscreenCanvas !== 'undefined'
          ? new OffscreenCanvas(this.width, this.height)
          : Object.assign(document.createElement('canvas'), { width: this.width, height: this.height });
      const context = image.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
      context.putImageData(this.canvas.toImageData(), 0, 0);
      this.image = image;
    }
    return this.image;
  }
}

export function texture(canvas: PixelCanvas): Texture {
  return new Texture(canvas);
}

export class Node {
  x = 0;
  y = 0;
  z = 0;
  alpha = 1;
  xScale = 1;
  yScale = 1;
  isHidden = false;
  name?: string;

  private _parent?: Node;
  private readonly _children: Node[] = [];

  get parent(): Node | undefined {
    return this._parent;
  }

  get children(): readonly Node[] {
    return this._children;
  }

  position(x: number, y: number): void {
    this.x = x;
    this.y = y;
  }

  setScale(scale: number): void {
    this.xScale = scale;
    this.yScale = scale;
  }

  addChild(node: Node): void {
    node.removeFromParent();
    node._parent = this;
    this._children.push(node);
  }

  removeFromParent(): void {
    const parent = this._parent;
    if (parent) {
      const index = parent._children.indexOf(this);
      if (index >= 0) parent._children.splice(index, 1);
    }
    this._parent = undefined;
  }

  removeAllChildren(): void {
    for (const child of this._children) child._parent = undefined;
    this._children.length = 0;
  }

  /** Where a point in the scene is, in this node's own coordinates. */
  convertFromScene(sceneX: number, sceneY: number): [number, number] {
    const chain: Node[] = [];
    for (let node: Node | undefined = this; node; node = node._parent) chain.unshift(node);
    let px = sceneX;
    let py = sceneY;
    // The scene itself is the root: its position doesn't move what's in it.
    for (const node of chain.slice(1)) {
      px = (px - node.x) / node.xScale;
      py = (py - node.y) / node.yScale;
    }
    return [px, py];
  }

  /** Where a point in this node's own coordinates is in the scene (the reverse of `convertFromScene`). */
  convertToScene(localX: number, localY: number): [number, number] {
    let px = localX;
    let py = localY;
    // Up the tree, stopping below the root: the scene's own position doesn't move what's in it.
    for (let node: Node | undefined = this; node && node._parent; node = node._parent) {
      px = node.x + px * node.xScale;
      py = node.y + py * node.yScale;
    }
    return [px, py];
  }

  // Actions

  private running: ActionRunner[] = [];

  run(action: Action): void {
    this.running.push(action.runner(this));
  }

  removeAllActions(): void {
    this.running = [];
  }

  get hasActions(): boolean {
    return this.running.length > 0;
  }

  /** @internal Called by the game view each frame. */
  advanceActions(dt: number): void {
    if (this.running.length === 0) return;
    for (const runner of [...this.running]) {
      if (!this.running.includes(runner)) continue;
      if (runner.advance(dt) >= 0) {
        const index = this.running.indexOf(runner);
        if (index >= 0) this.running.splice(index, 1);
      }
    }
  }
}

/** A picture, or a rectangle of one color, with its anchor point at its position. */
export class SpriteNode extends Node {
  texture?: Texture;
  width: number;
  height: number;

  /** Drawn when there's no texture: a plain rectangle. */
  color?: PixelColor;
  anchorX = 0.5;
  anchorY = 0.5;

  constructor(texture?: Texture) {
    super();
    this.texture = texture;
    this.width = texture?.width ?? 0;
    this.height = texture?.height ?? 0;
  }

  anchor(x: number, y: number): void {
    this.anchorX = x;
    this.anchorY = y;
  }

  size(width: number, height: number): void {
    this.width = width;
    this.height = height;
  }

  /** Sets the picture and resizes to it, as the iOS code does after setting a texture. */
  show(texture: Texture | undefined): void {
    this.texture = texture;
    if (texture) this.size(texture.width, texture.height);
  }

  static rect(color: PixelColor, width: number, height: number): SpriteNode {
    const node = new SpriteNode();
    node.color = color;
    node.size(width, height);
    return node;
  }
}

/** SpriteKit's timing modes, for the two the game uses. */
export enum Timing {
  Linear,
  EaseOut,
}

/**
 * One go at an action, for one node. `advance` returns the time left over once
 * it's done, or -1 while it's still going, so sequences carry the spare time on
 * to the next step.
 */
export interface ActionRunner {
  advance(dt: number): number;
}

class Timed implements ActionRunner {
  elapsed = 0;
  started = false;
  onStart?: () => void;

  constructor(
    readonly duration: number,
    readonly timing: Timing,
    readonly step: (from: number, to: number) => void,
  ) {}

  ease(t: number): number {
    return this.timing === Timing.Linear ? t : 1 - (1 - t) * (1 - t);
  }

  advance(dt: number): number {
    if (!this.started) {
      this.started = true;
      this.onStart?.();
    }
    const before = this.duration <= 0 ? 0 : this.ease(Math.min(1, this.elapsed / this.duration));
    this.elapsed += dt;
    const after = this.duration <= 0 ? 1 : this.ease(Math.min(1, this.elapsed / this.duration));
    this.step(before, after);
    return this.elapsed >= this.duration ? this.elapsed - this.duration : -1;
  }
}

/** Something a node does over time. Each `runner` is one go at it, for one node. */
export class Action {
  private constructor(readonly runner: (node: Node) => ActionRunner) {}

  static wait(duration: number, range = 0): Action {
    return new Action(() => {
      const length = range > 0 ? duration + (Math.random() - 0.5) * range : duration;
      return new Timed(Math.max(0, length), Timing.Linear, () => {});
    });
  }

  static moveBy(dx: number, dy: number, duration: number, timing: Timing = Timing.Linear): Action {
    return new Action(
      (node) =>
        new Timed(duration, timing, (from, to) => {
          node.x += dx * (to - from);
          node.y += dy * (to - from);
        }),
    );
  }

  static moveTo(x: number, y: number, duration: number, timing: Timing = Timing.Linear): Action {
    return new Action((node) => {
      let startX = 0;
      let startY = 0;
      const timed = new Timed(duration, timing, (_, to) => {
        node.x = startX + (x - startX) * to;
        node.y = startY + (y - startY) * to;
      });
      timed.onStart = () => {
        startX = node.x;
        startY = node.y;
      };
      return timed;
    });
  }

  static fadeAlpha(to: number, duration: number): Action {
    return new Action((node) => {
      let start = 0;
      const timed = new Timed(duration, Timing.Linear, (_, t) => {
        node.alpha = start + (to - start) * t;
      });
      timed.onStart = () => {
        start = node.alpha;
      };
      return timed;
    });
  }

  static fadeIn(duration: number): Action {
    return Action.fadeAlpha(1, duration);
  }

  static fadeOut(duration: number): Action {
    return Action.fadeAlpha(0, duration);
  }

  static run(block: () => void): Action {
    return new Action(() => ({
      advance(dt: number): number {
        block();
        return dt;
      },
    }));
  }

  static removeFromParent(): Action {
    return new Action((node) => ({
      advance(dt: number): number {
        node.removeFromParent();
        return dt;
      },
    }));
  }

  static sequence(...actions: Action[]): Action {
    return Action.repeatEach(actions, 1);
  }

  static repeat(action: Action, count: number): Action {
    return Action.repeatEach([action], count);
  }

  static repeatForever(action: Action): Action {
    return Action.repeatEach([action], -1);
  }

  /** The actions one after another, `count` times through (forever if negative). */
  private static repeatEach(actions: Action[], count: number): Action {
    return new Action((node) => {
      let index = 0;
      let round = 0;
      let current: ActionRunner | undefined;
      return {
        advance(dt: number): number {
          let left = dt;
          // A guard against a loop of actions that take no time at all.
          let steps = 0;
          for (;;) {
            if ((count >= 0 && round >= count) || actions.length === 0) return left;
            const runner = current ?? (current = actions[index].runner(node));
            const spare = runner.advance(left);
            if (spare < 0) return -1;
            left = spare;
            current = undefined;
            index += 1;
            if (index === actions.length) {
              index = 0;
              round += 1;
            }
            steps += 1;
            if (count < 0 && steps > 1000) return -1;
          }
        },
      };
    });
  }

  static group(...actions: Action[]): Action {
    return new Action((node) => {
      const runners = actions.map((action) => action.runner(node));
      let spare = Number.MAX_VALUE;
      return {
        advance(dt: number): number {
          for (const runner of [...runners]) {
            const left = runner.advance(dt);
            if (left >= 0) {
              spare = Math.min(spare, left);
              runners.splice(runners.indexOf(runner), 1);
            }
          }
          if (runners.length > 0) return -1;
          return spare === Number.MAX_VALUE ? dt : spare;
        },
      };
    });
  }
}

/** Where the safe area is, in screen pixels from each edge. */
export class Insets {
  constructor(
    readonly left: number,
    readonly top: number,
    readonly right: number,
    readonly bottom: number,
  ) {}

  equals(other: Insets): boolean {
    return this.left === other.left && this.top === other.top && this.right === other.right && this.bottom === other.bottom;
  }

  static readonly zero = new Insets(0, 0, 0, 0);
}

/** A finger (or the mouse) on the screen, as a scene sees it. */
export interface Touch {
  /** The pointer's id: the same for one finger from down to up. */
  readonly id: number;
  /** In the scene, in game pixels, y up. */
  readonly sceneX: number;
  readonly sceneY: number;
  /** In CSS pixels on the page, y down: what the gesture reader measures swipes in. */
  readonly viewX: number;
  readonly viewY: number;
  /** Seconds, on the same clock as the scene's update time. */
  readonly time: number;
}
