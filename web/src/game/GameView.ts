//
//  GameView.ts
//
//  Holds the scene on the page and keeps the game's pixels whole: the game is
//  drawn so each game pixel is a whole number of screen pixels (PixelLayout).
//  Switches between the menus and a run, runs the frame loop, and passes the
//  pointer (touch or mouse) and the keyboard on to the scene. The web
//  counterpart of android/.../game/GameView.kt and skate/GameViewController.swift.
//

import type { City } from '../rules/Cities';
import type { Level } from '../rules/Level';
import { PixelLayout, Size } from '../rules/PixelLayout';
import type { Progress } from '../rules/Progress';
import type { GameKey } from '../rules/Keys';
import { Music } from '../sound/Music';
import { Sounds } from '../sound/Sounds';
import type { Store } from '../store/Store';
import { GameScene } from './GameScene';
import { MenuScene, type Page } from './MenuScene';
import type { PixelScene, SceneRouter } from './PixelScene';
import { Insets, Node, SpriteNode, type Touch } from './Scene';

/** Which keys do what. Everything else is left to the browser. */
const keyMap: Record<string, GameKey | 'back'> = {
  Space: 'action',
  Enter: 'enter',
  NumpadEnter: 'enter',
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  Escape: 'back',
};

interface Item {
  sprite: SpriteNode;
  x: number;
  y: number;
  sx: number;
  sy: number;
  alpha: number;
  z: number;
  order: number;
}

export class GameView implements SceneRouter {
  private layout?: PixelLayout;
  private current?: PixelScene;

  /** The scene fading out, while one fades in. */
  private leaving?: PixelScene;
  private transitionStart = 0;

  private readonly context: CanvasRenderingContext2D;
  private safeInsets: Insets = Insets.zero;
  /** How far down the canvas the game's box starts, in device pixels (bars above and below). */
  private top = 0;
  private lastFrame?: number;

  // Frames per second, for development builds.
  private fpsFrames = 0;
  private fpsSince = 0;
  private fpsText = '';

  /** Called on every touch, click and key: browsers only allow sound after one, and
   *  iOS Safari can stop it again (after a phone call, say), so it's asked for each time. */
  onInput?: () => void;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly progress: Progress,
    private readonly store: Store,
    /** The menu page to open on (development builds can ask for another). */
    private readonly startPage: Page,
    /** Development builds show frames per second in the corner, as SpriteKit does. */
    private readonly showsFPS: boolean,
    /** Reads the page's safe area (the notch and home bar on phones), in CSS pixels. */
    private readonly readSafeArea: () => Insets,
  ) {
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('This browser cannot draw on a canvas.');
    this.context = context;
    // Tips can't be bought on the web, but the store still says when it has loaded.
    store.onChange = () => {
      if (this.current instanceof MenuScene) this.current.layoutScene();
    };
    this.listen();
    this.resize();
    requestAnimationFrame(this.frame);
  }

  get scene(): PixelScene | undefined {
    return this.current;
  }

  // Size

  /** Fits the canvas to the window, in whole device pixels, and lays the game out in it. */
  resize = (): void => {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.round(this.canvas.clientWidth * ratio));
    const height = Math.max(1, Math.round(this.canvas.clientHeight * ratio));
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    // Web: a window can be any shape, and a desktop one is often taller than it is wide.
    // The game is never shown taller than an iPad's 4:3, the tallest shape the apps
    // run in, so an upright window gets black bars above and below, not a sky of
    // empty pixels. Phones held upright are asked to turn instead (index.html).
    const shown = Math.min(height, Math.round((width * 3) / 4));
    this.top = Math.floor((height - shown) / 2);
    const safe = this.readSafeArea();
    // As on Android, everything is in screen (device) pixels.
    this.safeInsets = new Insets(
      safe.left * ratio,
      Math.max(0, safe.top * ratio - this.top),
      safe.right * ratio,
      Math.max(0, safe.bottom * ratio - (height - shown - this.top)),
    );
    const layout = new PixelLayout(new Size(width, shown), 1);
    this.layout = layout;
    const scene = this.current;
    if (scene) {
      scene.size = layout.gameSize;
      this.configure(scene);
    } else {
      this.showMenu(this.startPage);
    }
  };

  private configure(scene: PixelScene): void {
    const layout = this.layout;
    if (!layout) return;
    scene.router = this;
    scene.pointsPerPixel = layout.pointsPerPixel;
    scene.screenPixelsPerPixel = layout.scale;
    scene.safeInsets = this.safeInsets;
  }

  private present(scene: PixelScene): void {
    this.configure(scene);
    scene.moveToView();
    if (this.current) {
      // A quick fade through black, as SpriteKit's fade transition does.
      this.leaving = this.current;
      this.transitionStart = now();
    }
    this.current = scene;
  }

  // SceneRouter

  showMenu(page: Page): void {
    const layout = this.layout;
    if (!layout) return;
    Music.stop();
    Sounds.stopAllLoops();
    const menu = this.current;
    if (menu instanceof MenuScene) {
      menu.show(page);
    } else {
      this.present(new MenuScene(layout.gameSize, page, this.progress, this.store));
    }
  }

  play(level: Level, city: City): void {
    const layout = this.layout;
    if (!layout) return;
    this.present(new GameScene(layout.gameSize, level, city, this.progress.outfit, this.progress));
  }

  /** Escape: pauses a run, or goes back a menu page. */
  back(): boolean {
    return this.current?.back() ?? false;
  }

  /** The page is going into the background, or lost focus. */
  willResignActive(): void {
    this.current?.willResignActive();
  }

  // The loop

  private frame = (): void => {
    requestAnimationFrame(this.frame);
    const scene = this.current;
    const layout = this.layout;
    if (!scene || !layout) return;
    const time = now();
    const dt = Math.min(0.1, Math.max(0, time - (this.lastFrame ?? time)));
    this.lastFrame = time;

    // As SpriteKit does: the scene's update, then its actions, then drawing.
    scene.update(time);
    advanceActions(scene, dt);

    // The fade: the old scene goes to black over 0.1 s, then the new one comes up from black.
    const fadeSeconds = 0.1;
    const elapsed = time - this.transitionStart;
    const leaving = this.leaving;
    const shown = leaving && elapsed < fadeSeconds ? leaving : scene;
    if (leaving && elapsed >= 2 * fadeSeconds) this.leaving = undefined;
    this.draw(shown, layout);
    const context = this.context;
    if (this.leaving) {
      const black = elapsed < fadeSeconds ? elapsed / fadeSeconds : 2 - elapsed / fadeSeconds;
      context.globalAlpha = Math.min(1, Math.max(0, black));
      context.fillStyle = '#000';
      context.fillRect(0, 0, this.canvas.width, this.canvas.height);
      context.globalAlpha = 1;
    }
    if (this.showsFPS) this.drawFPS(time);
  };

  private readonly items: Item[] = [];

  private draw(scene: PixelScene, layout: PixelLayout): void {
    const context = this.context;
    const scale = layout.scale;
    const frame = layout.frame.offsetBy(0, this.top);
    const sceneWidth = scene.size.width;
    const sceneHeight = scene.size.height;
    const camera = scene.camera;
    const viewLeft = camera ? camera.x - sceneWidth / 2 : 0;
    const viewBottom = camera ? camera.y - sceneHeight / 2 : 0;

    context.imageSmoothingEnabled = false;
    context.fillStyle = '#000';
    context.fillRect(0, 0, this.canvas.width, this.canvas.height);
    context.save();
    context.beginPath();
    context.rect(frame.minX, frame.minY, frame.width, frame.height);
    context.clip();
    context.fillStyle = css(scene.backgroundColor);
    context.fillRect(frame.minX, frame.minY, frame.width, frame.height);

    // Everything visible, then drawn deepest first, as SpriteKit does with `ignoresSiblingOrder`.
    const items = this.items;
    items.length = 0;
    let order = 0;
    const collect = (node: Node, px: number, py: number, sx: number, sy: number, alpha: number, z: number): void => {
      if (node.isHidden) return;
      const wx = px + node.x * sx;
      const wy = py + node.y * sy;
      const nsx = sx * node.xScale;
      const nsy = sy * node.yScale;
      const a = alpha * node.alpha;
      const nz = z + node.z;
      if (node instanceof SpriteNode && a > 0.004 && node.width > 0 && node.height > 0) {
        items.push({ sprite: node, x: wx, y: wy, sx: nsx, sy: nsy, alpha: a, z: nz, order: order++ });
      }
      for (const child of node.children) collect(child, wx, wy, nsx, nsy, a, nz);
    };
    for (const child of scene.children) collect(child, 0, 0, 1, 1, 1, 0);
    items.sort((a, b) => a.z - b.z || a.order - b.order);

    for (const item of items) {
      const sprite = item.sprite;
      const w = sprite.width * item.sx;
      const h = sprite.height * item.sy;
      const left = item.x - sprite.anchorX * w - viewLeft;
      const bottom = item.y - sprite.anchorY * h - viewBottom;
      // Off screen: skip it. (Flipped sprites have a negative width or height.)
      const minX = Math.min(left, left + w);
      const minY = Math.min(bottom, bottom + h);
      if (minX > sceneWidth || minX + Math.abs(w) < 0 || minY > sceneHeight || minY + Math.abs(h) < 0) continue;
      const alpha = Math.min(1, Math.max(0, item.alpha));
      const screenLeft = frame.minX + left * scale;
      const screenTop = frame.minY + (sceneHeight - bottom - h) * scale;
      const texture = sprite.texture;
      if (texture) {
        context.globalAlpha = alpha;
        if (w < 0 || h < 0) {
          // A mirrored sprite (a negative scale): flip the drawing about its own box.
          context.save();
          context.translate(screenLeft + (w < 0 ? w * scale : 0), screenTop + (h < 0 ? h * scale : 0));
          context.scale(w < 0 ? -1 : 1, h < 0 ? -1 : 1);
          context.drawImage(texture.source, w < 0 ? w * scale : 0, h < 0 ? h * scale : 0, Math.abs(w) * scale, Math.abs(h) * scale);
          context.restore();
        } else {
          context.drawImage(texture.source, screenLeft, screenTop, w * scale, h * scale);
        }
      } else {
        const color = sprite.color;
        if (!color) continue;
        context.globalAlpha = (alpha * color.a) / 255;
        context.fillStyle = css(color);
        context.fillRect(Math.min(screenLeft, screenLeft + w * scale), Math.min(screenTop, screenTop + h * scale), Math.abs(w) * scale, Math.abs(h) * scale);
      }
    }
    context.globalAlpha = 1;
    context.restore();
  }

  private drawFPS(time: number): void {
    this.fpsFrames += 1;
    if (time - this.fpsSince >= 0.5) {
      this.fpsText = `${(this.fpsFrames / (time - this.fpsSince)).toFixed(1)} fps`;
      this.fpsSince = time;
      this.fpsFrames = 0;
    }
    const context = this.context;
    const ratio = window.devicePixelRatio || 1;
    context.font = `${12 * ratio}px -apple-system, system-ui, sans-serif`;
    const textWidth = context.measureText(this.fpsText).width;
    const size = 12 * ratio;
    context.fillStyle = 'rgba(0, 0, 0, 0.55)';
    context.fillRect(this.canvas.width - textWidth - 12 * ratio, this.canvas.height - size - 10 * ratio, textWidth + 12 * ratio, size + 10 * ratio);
    context.fillStyle = '#fff';
    context.fillText(this.fpsText, this.canvas.width - textWidth - 6 * ratio, this.canvas.height - 6 * ratio);
  }

  // Input

  private noteInput(): void {
    this.onInput?.();
  }

  /** A pointer event as the scene sees it: in game pixels with y up, and in CSS pixels for swipes. */
  private touch(event: PointerEvent): Touch | undefined {
    const scene = this.current;
    const layout = this.layout;
    if (!scene || !layout) return undefined;
    const bounds = this.canvas.getBoundingClientRect();
    const ratio = this.canvas.width / Math.max(1, bounds.width);
    const px = (event.clientX - bounds.left) * ratio;
    const py = (event.clientY - bounds.top) * ratio;
    const scale = layout.scale;
    const camera = scene.camera;
    const viewLeft = camera ? camera.x - scene.size.width / 2 : 0;
    const viewBottom = camera ? camera.y - scene.size.height / 2 : 0;
    return {
      id: event.pointerId,
      sceneX: viewLeft + (px - layout.frame.minX) / scale,
      sceneY: viewBottom + scene.size.height - (py - this.top - layout.frame.minY) / scale,
      viewX: event.clientX,
      viewY: event.clientY,
      time: now(),
    };
  }

  private listen(): void {
    const canvas = this.canvas;
    canvas.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      event.preventDefault();
      this.noteInput();
      canvas.setPointerCapture?.(event.pointerId);
      const touch = this.touch(event);
      if (touch) this.current?.touchBegan(touch);
    });
    canvas.addEventListener('pointermove', (event) => {
      // A mouse moving with no button down isn't a finger on the glass.
      if (event.pointerType === 'mouse' && event.buttons === 0) return;
      const touch = this.touch(event);
      if (touch) this.current?.touchMoved(touch);
    });
    canvas.addEventListener('pointerup', (event) => {
      const touch = this.touch(event);
      if (touch) this.current?.touchEnded(touch);
    });
    canvas.addEventListener('pointercancel', (event) => {
      const touch = this.touch(event);
      if (touch) this.current?.touchCancelled(touch);
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());

    window.addEventListener('keydown', (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const key = keyMap[event.code];
      if (!key) return;
      event.preventDefault();
      this.noteInput();
      if (event.repeat) return;
      if (key === 'back') {
        this.back();
        return;
      }
      this.current?.keyDown(key, now());
    });
    window.addEventListener('keyup', (event) => {
      const key = keyMap[event.code];
      if (!key || key === 'back') return;
      event.preventDefault();
      this.current?.keyUp(key, now());
    });

    window.addEventListener('resize', this.resize);
    window.visualViewport?.addEventListener('resize', this.resize);
    // Switching tabs or apps pauses a run, as going to the home screen does on a phone.
    window.addEventListener('blur', () => this.willResignActive());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.willResignActive();
        Sounds.pause();
        Music.pause();
      } else {
        Sounds.resume();
        Music.resume();
        this.lastFrame = undefined;
      }
    });
  }
}

/** The frame clock, in seconds. Input is stamped on the same clock. */
function now(): number {
  return performance.now() / 1000;
}

function css(color: { r: number; g: number; b: number }): string {
  return `rgb(${color.r}, ${color.g}, ${color.b})`;
}

function advanceActions(root: Node, dt: number): void {
  // A snapshot first: actions can add and remove nodes as they go.
  const all: Node[] = [];
  const collect = (node: Node): void => {
    all.push(node);
    for (const child of node.children) collect(child);
  };
  collect(root);
  for (const node of all) node.advanceActions(dt);
}
